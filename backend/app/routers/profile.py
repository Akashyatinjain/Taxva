from datetime import datetime, timezone
import re
from typing import Annotated, Literal, Optional
from fastapi import APIRouter, Depends, HTTPException, Query, Response
from pydantic import BaseModel, ConfigDict, Field, field_validator
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.core.assessment_year import current_assessment_year, validate_assessment_year
from app.core.brand import BRAND_NAME
from app.database import get_db
from app.main_limiter import rate_limit_dep
from app.models.ais_record import AisRecord
from app.models.bank_account import BankAccount
from app.models.document import Document
from app.models.filing import Filing, FilingStatus
from app.models.form16_import import Form16Import
from app.models.tax_computation import TaxComputation
from app.models.tax_profile import TaxProfile
from app.models.user import User
from app.routers.auth import get_current_user
from app.services import eri_service
from app.services.filing_payment import require_filing_payment
from app.services.pdf_generator import generate_tax_summary_pdf
from app.services.workflow_service import compute_workflow_state, recommend_itr_form

router = APIRouter()

NonNegAmount = Annotated[float, Field(ge=0, le=1_000_000_000_000, allow_inf_nan=False)]
SignedAmount = Annotated[float, Field(ge=-1_000_000_000_000, le=1_000_000_000_000, allow_inf_nan=False)]

PAN_RE = re.compile(r"^[A-Z]{5}[0-9]{4}[A-Z]$")
IFSC_RE = re.compile(r"^[A-Z]{4}0[A-Z0-9]{6}$")
DOB_RE = re.compile(r"^(0[1-9]|[12][0-9]|3[01])/(0[1-9]|1[0-2])/\d{4}$")


class TaxProfileUpdateRequest(BaseModel):
    model_config = ConfigDict(extra="ignore")

    assessment_year: Optional[str] = None
    gross_salary: Optional[NonNegAmount] = None
    deductions_80c: Optional[NonNegAmount] = None
    tds_deducted: Optional[NonNegAmount] = None
    home_loan_interest: Optional[NonNegAmount] = None
    capital_gains: Optional[SignedAmount] = None
    other_income: Optional[NonNegAmount] = None

    interest_income: Optional[NonNegAmount] = None
    dividend_income: Optional[NonNegAmount] = None
    house_property_income: Optional[SignedAmount] = None
    business_income: Optional[NonNegAmount] = None
    short_term_capital_gains: Optional[SignedAmount] = None
    long_term_capital_gains: Optional[SignedAmount] = None

    salary_exemptions: Optional[NonNegAmount] = None
    professional_tax: Optional[NonNegAmount] = None
    deductions_80d: Optional[NonNegAmount] = None
    nps_80ccd1b: Optional[NonNegAmount] = None
    employer_nps_80ccd2: Optional[NonNegAmount] = None
    donations_80g: Optional[NonNegAmount] = None
    interest_80tta: Optional[NonNegAmount] = None

    tcs_paid: Optional[NonNegAmount] = None
    advance_tax_paid: Optional[NonNegAmount] = None
    self_assessment_tax: Optional[NonNegAmount] = None

    employer_name: Optional[str] = Field(None, max_length=200)
    pan: Optional[str] = Field(None, max_length=15)
    dob: Optional[str] = Field(None, max_length=20)
    age_group: Optional[Literal["below60", "senior", "super"]] = None
    taxpayer_category: Optional[Literal["individual", "senior", "super_senior", "huf"]] = None
    residential_status: Optional[Literal["resident", "rnor", "nri"]] = None
    phone: Optional[str] = Field(None, max_length=20)
    address: Optional[str] = Field(None, max_length=500)
    city: Optional[str] = Field(None, max_length=100)
    state_code: Optional[str] = Field(None, max_length=10)
    pincode: Optional[str] = Field(None, max_length=10)
    selected_regime: Optional[Literal["old", "new"]] = None
    itr_type: Optional[Literal["ITR-1", "ITR-2", "ITR-3", "ITR-4"]] = None

    @field_validator("assessment_year")
    @classmethod
    def check_ay(cls, v: Optional[str]) -> Optional[str]:
        if v is None or not v.strip():
            return None
        return validate_assessment_year(v.strip())

    @field_validator("pan")
    @classmethod
    def check_pan(cls, v: Optional[str]) -> Optional[str]:
        if v is None:
            return None
        cleaned = v.strip().upper()
        if not cleaned:
            return ""
        if not PAN_RE.match(cleaned):
            raise ValueError("Invalid PAN format. Expected 10 alphanumeric characters like ABCDE1234F.")
        return cleaned

    @field_validator("dob")
    @classmethod
    def check_dob(cls, v: Optional[str]) -> Optional[str]:
        if v is None or not v.strip():
            return None
        cleaned = v.strip()
        if not DOB_RE.match(cleaned):
            raise ValueError("Date of birth must be in DD/MM/YYYY format.")
        return cleaned


class BankAccountCreateRequest(BaseModel):
    bank_name: str = Field(..., min_length=2, max_length=120)
    ifsc_code: str = Field(..., min_length=11, max_length=11)
    account_number: str = Field(..., min_length=6, max_length=30)
    account_type: Literal["savings", "current"] = "savings"
    account_holder_name: Optional[str] = Field(None, max_length=150)
    is_primary: bool = True

    @field_validator("ifsc_code")
    @classmethod
    def check_ifsc(cls, v: str) -> str:
        cleaned = v.strip().upper()
        if not IFSC_RE.match(cleaned):
            raise ValueError("Invalid IFSC code format (expected e.g. SBIN0001234).")
        return cleaned

    @field_validator("account_number")
    @classmethod
    def check_acct(cls, v: str) -> str:
        digits = re.sub(r"\s+", "", v)
        if not re.match(r"^\d{6,20}$", digits):
            raise ValueError("Account number must contain 6 to 20 digits.")
        return digits


def _serialize_bank_account(b: BankAccount) -> dict:
    return {
        "id": b.id,
        "bank_name": b.bank_name,
        "ifsc_code": b.ifsc_code,
        "account_last4": b.account_last4,
        "masked_number": f"•••• {b.account_last4}",
        "account_type": b.account_type,
        "account_holder_name": b.account_holder_name,
        "is_primary": b.is_primary,
    }


def _serialize_profile(profile: TaxProfile, db: Session, user_id: int) -> dict:
    form16_import = db.get(Form16Import, user_id)
    bank_accounts = (
        db.query(BankAccount)
        .filter(BankAccount.user_id == user_id)
        .order_by(BankAccount.is_primary.desc(), BankAccount.id.asc())
        .all()
    )
    active_ay = getattr(profile, "assessment_year", None) or current_assessment_year()
    itr_rec, itr_reason = recommend_itr_form(profile)
    return {
        "assessment_year": active_ay,
        "gross_salary": float(profile.gross_salary or 0.0),
        "deductions_80c": float(profile.deductions_80c or 0.0),
        "tds_deducted": float(profile.tds_deducted or 0.0),
        "home_loan_interest": float(profile.home_loan_interest or 0.0),
        "capital_gains": float(profile.capital_gains or 0.0),
        "other_income": float(profile.other_income or 0.0),
        "interest_income": float(getattr(profile, "interest_income", 0.0) or 0.0),
        "dividend_income": float(getattr(profile, "dividend_income", 0.0) or 0.0),
        "house_property_income": float(getattr(profile, "house_property_income", 0.0) or 0.0),
        "business_income": float(getattr(profile, "business_income", 0.0) or 0.0),
        "short_term_capital_gains": float(getattr(profile, "short_term_capital_gains", 0.0) or 0.0),
        "long_term_capital_gains": float(getattr(profile, "long_term_capital_gains", 0.0) or 0.0),
        "salary_exemptions": float(getattr(profile, "salary_exemptions", 0.0) or 0.0),
        "professional_tax": float(getattr(profile, "professional_tax", 0.0) or 0.0),
        "deductions_80d": float(getattr(profile, "deductions_80d", 0.0) or 0.0),
        "nps_80ccd1b": float(getattr(profile, "nps_80ccd1b", 0.0) or 0.0),
        "employer_nps_80ccd2": float(getattr(profile, "employer_nps_80ccd2", 0.0) or 0.0),
        "donations_80g": float(getattr(profile, "donations_80g", 0.0) or 0.0),
        "interest_80tta": float(getattr(profile, "interest_80tta", 0.0) or 0.0),
        "tcs_paid": float(getattr(profile, "tcs_paid", 0.0) or 0.0),
        "advance_tax_paid": float(getattr(profile, "advance_tax_paid", 0.0) or 0.0),
        "self_assessment_tax": float(getattr(profile, "self_assessment_tax", 0.0) or 0.0),
        "employer_name": profile.employer_name,
        "pan": profile.pan,
        "pan_verified": bool(getattr(profile, "pan_verified", False)),
        "pan_verification_status": getattr(profile, "pan_verification_status", "not_verified"),
        "pan_verification_source": getattr(profile, "pan_verification_source", None),
        "dob": getattr(profile, "dob", None),
        "age_group": getattr(profile, "age_group", "below60"),
        "taxpayer_category": getattr(profile, "taxpayer_category", "individual"),
        "residential_status": getattr(profile, "residential_status", "resident"),
        "phone": getattr(profile, "phone", None),
        "address": getattr(profile, "address", None),
        "city": getattr(profile, "city", None),
        "state_code": getattr(profile, "state_code", None),
        "pincode": getattr(profile, "pincode", None),
        "selected_regime": getattr(profile, "selected_regime", None),
        "itr_type": getattr(profile, "itr_type", itr_rec) or itr_rec,
        "recommended_itr_form": itr_rec,
        "itr_form_reason": itr_reason,
        "review_confirmed": bool(getattr(profile, "review_confirmed", False)),
        "data_version": int(getattr(profile, "data_version", 1) or 1),
        "bank_accounts": [_serialize_bank_account(b) for b in bank_accounts],
        "form16_employers": form16_import.employers
        if form16_import and form16_import.assessment_year == active_ay
        else [],
    }


@router.get("")
def get_profile(db: Session = Depends(get_db), current_user: User = Depends(get_current_user)):
    profile = db.query(TaxProfile).filter(TaxProfile.user_id == current_user.id).first()
    if not profile:
        return {}
    return _serialize_profile(profile, db, current_user.id)


@router.post("", dependencies=[Depends(rate_limit_dep(60, 60))])
def save_profile(
    data: TaxProfileUpdateRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    profile = db.query(TaxProfile).filter(TaxProfile.user_id == current_user.id).first()
    if not profile:
        profile = TaxProfile(user_id=current_user.id)
        db.add(profile)

    payload = data.model_dump(exclude_unset=True)
    financial_or_ay_changed = False

    if "pan" in payload:
        updated_pan = payload["pan"]
        if updated_pan != (profile.pan or ""):
            form16_import = db.get(Form16Import, current_user.id)
            if form16_import:
                db.delete(form16_import)
            profile.pan_verified = False
            profile.pan_verification_status = "format_validated" if updated_pan else "not_verified"
            financial_or_ay_changed = True

    numeric_keys = {
        "assessment_year", "gross_salary", "deductions_80c", "tds_deducted", "home_loan_interest",
        "capital_gains", "other_income", "interest_income", "dividend_income", "house_property_income",
        "business_income", "short_term_capital_gains", "long_term_capital_gains", "salary_exemptions",
        "professional_tax", "deductions_80d", "nps_80ccd1b", "employer_nps_80ccd2", "donations_80g",
        "interest_80tta", "tcs_paid", "advance_tax_paid", "self_assessment_tax", "age_group",
        "residential_status",
    }

    for field_name, field_value in payload.items():
        if field_name in numeric_keys and getattr(profile, field_name, None) != field_value:
            financial_or_ay_changed = True
        setattr(profile, field_name, field_value)

    if financial_or_ay_changed:
        profile.review_confirmed = False
        profile.data_version = (getattr(profile, "data_version", 1) or 1) + 1
        db.query(TaxComputation).filter(TaxComputation.user_id == current_user.id).update(
            {"is_stale": True}, synchronize_session=False
        )

    rec_itr, _ = recommend_itr_form(profile)
    if "itr_type" not in payload:
        profile.itr_type = rec_itr

    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        raise HTTPException(status_code=409, detail="Concurrent profile update detected; retry saving.")

    db.refresh(profile)
    return {
        "message": "Profile saved successfully",
        "data_version": profile.data_version,
        "pan_verification_status": profile.pan_verification_status,
        "recommended_itr_form": rec_itr,
    }


@router.post("/confirm", dependencies=[Depends(rate_limit_dep(30, 60))])
def confirm_review_return(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Validates mandatory taxpayer details and marks Review Return as confirmed before Compare Regimes."""
    profile = db.query(TaxProfile).filter(TaxProfile.user_id == current_user.id).first()
    if not profile:
        raise HTTPException(status_code=404, detail="Tax profile not found. Enter your income details first.")

    pan_str = (profile.pan or "").strip().upper()
    if not PAN_RE.match(pan_str):
        raise HTTPException(status_code=422, detail="A valid 10-character PAN is required before confirming your return.")

    total_income = (
        float(profile.gross_salary or 0.0)
        + float(profile.other_income or 0.0)
        + float(getattr(profile, "interest_income", 0.0) or 0.0)
        + float(getattr(profile, "dividend_income", 0.0) or 0.0)
        + float(getattr(profile, "house_property_income", 0.0) or 0.0)
        + float(profile.capital_gains or 0.0)
        + float(getattr(profile, "business_income", 0.0) or 0.0)
    )
    if total_income <= 0 and float(profile.tds_deducted or 0.0) <= 0:
        raise HTTPException(
            status_code=422,
            detail="Add at least one income source or TDS figure before confirming your tax return.",
        )

    rec_itr, _ = recommend_itr_form(profile)
    profile.itr_type = rec_itr
    profile.review_confirmed = True
    profile.review_confirmed_at = datetime.now(timezone.utc)
    db.commit()

    ay = getattr(profile, "assessment_year", None) or current_assessment_year()
    return {
        "message": "Tax return figures confirmed.",
        "recommended_itr_form": rec_itr,
        "workflow": compute_workflow_state(db, current_user.id, ay),
    }


@router.post("/reset-draft", dependencies=[Depends(rate_limit_dep(10, 60))])
def reset_unsubmitted_draft(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """
    Clears unsubmitted draft profile, documents, computations, and AIS records so the user
    can start preparing a return for another taxpayer/draft cleanly. Refuses if a return
    has already been submitted/verified for the active AY.
    """
    profile = db.query(TaxProfile).filter(TaxProfile.user_id == current_user.id).first()
    ay = getattr(profile, "assessment_year", None) if profile else current_assessment_year()
    filing = db.query(Filing).filter(Filing.user_id == current_user.id, Filing.assessment_year == ay).first()
    if filing and filing.status in {
        FilingStatus.SUBMITTED.value,
        FilingStatus.EVERIFY_PENDING.value,
        FilingStatus.VERIFIED.value,
    }:
        raise HTTPException(
            status_code=409,
            detail=f"Your AY {ay} return is already {filing.status}. Create a dedicated account per taxpayer for separate submitted filings.",
        )

    db.query(TaxProfile).filter(TaxProfile.user_id == current_user.id).delete(synchronize_session=False)
    db.query(Form16Import).filter(Form16Import.user_id == current_user.id).delete(synchronize_session=False)
    db.query(Document).filter(Document.user_id == current_user.id).delete(synchronize_session=False)
    db.query(TaxComputation).filter(TaxComputation.user_id == current_user.id, TaxComputation.assessment_year == ay).delete(synchronize_session=False)
    db.query(AisRecord).filter(AisRecord.user_id == current_user.id, AisRecord.assessment_year == ay).delete(synchronize_session=False)
    if filing and filing.status == FilingStatus.DRAFT.value:
        db.delete(filing)

    db.commit()
    return {"message": "Unsubmitted tax draft cleared."}


@router.get("/bank-accounts")
def list_bank_accounts(db: Session = Depends(get_db), current_user: User = Depends(get_current_user)):
    accounts = (
        db.query(BankAccount)
        .filter(BankAccount.user_id == current_user.id)
        .order_by(BankAccount.is_primary.desc(), BankAccount.id.asc())
        .all()
    )
    return {"bank_accounts": [_serialize_bank_account(b) for b in accounts]}


@router.post("/bank-accounts", dependencies=[Depends(rate_limit_dep(20, 60))])
def add_bank_account(
    payload: BankAccountCreateRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    last4 = payload.account_number[-4:]
    if payload.is_primary:
        db.query(BankAccount).filter(BankAccount.user_id == current_user.id).update(
            {"is_primary": False}, synchronize_session=False
        )
    account = BankAccount(
        user_id=current_user.id,
        bank_name=payload.bank_name.strip(),
        ifsc_code=payload.ifsc_code,
        account_last4=last4,
        account_type=payload.account_type,
        account_holder_name=(payload.account_holder_name or current_user.full_name or "Taxpayer").strip(),
        is_primary=payload.is_primary,
    )
    db.add(account)
    db.commit()
    db.refresh(account)
    return {"message": "Bank account saved (masked).", "bank_account": _serialize_bank_account(account)}


@router.delete("/bank-accounts/{account_id}")
def delete_bank_account(
    account_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    acct = (
        db.query(BankAccount)
        .filter(BankAccount.id == account_id, BankAccount.user_id == current_user.id)
        .first()
    )
    if not acct:
        raise HTTPException(status_code=404, detail="Bank account not found.")
    db.delete(acct)
    db.commit()
    return {"message": "Bank account removed."}


@router.get("/export-json")
def export_itr_json(
    assessment_year: str = Query(..., description="Assessment year in YYYY-YY format (e.g. '2026-27')"),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    try:
        assessment_year = validate_assessment_year(assessment_year)
    except ValueError as e:
        raise HTTPException(status_code=422, detail=str(e))

    require_filing_payment(db, current_user.id, assessment_year)
    payload = build_itr_json(assessment_year, db, current_user)
    validation_errors = eri_service.validate_itr1_schema(payload, expected_ay=assessment_year)
    if validation_errors:
        raise HTTPException(
            status_code=422,
            detail=f"ITR-1 schema validation failed: {'; '.join(validation_errors)}",
        )

    # Mark unsubmitted draft as exported if currently in draft/ready_to_export
    filing = (
        db.query(Filing)
        .filter(Filing.user_id == current_user.id, Filing.assessment_year == assessment_year)
        .first()
    )
    if filing and filing.status in {FilingStatus.DRAFT.value, FilingStatus.READY_TO_EXPORT.value, FilingStatus.PAID.value}:
        filing.status = FilingStatus.EXPORTED.value
        filing.set_itr_data(payload)
        db.commit()

    return payload


@router.get("/export-pdf")
def export_tax_pdf(
    assessment_year: str = Query(..., description="Assessment year in YYYY-YY format"),
    report_type: Literal["computation", "summary", "preparation"] = Query("computation"),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    try:
        ay = validate_assessment_year(assessment_year)
    except ValueError as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc

    profile = db.query(TaxProfile).filter(TaxProfile.user_id == current_user.id).first()
    if not profile:
        raise HTTPException(status_code=404, detail="Tax profile not found. Complete Review first.")

    computation = (
        db.query(TaxComputation)
        .filter(TaxComputation.user_id == current_user.id, TaxComputation.assessment_year == ay)
        .order_by(TaxComputation.id.desc())
        .first()
    )
    if not computation:
        raise HTTPException(
            status_code=400,
            detail=f"Please visit Compare Regimes to compute your tax for AY {ay} before exporting PDF.",
        )

    filing = db.query(Filing).filter(Filing.user_id == current_user.id, Filing.assessment_year == ay).first()
    selected_regime = (
        getattr(profile, "selected_regime", None)
        or getattr(computation, "selected_regime", None)
        or computation.recommended_regime
        or "new"
    )
    titles = {
        "computation": f"TAX COMPUTATION STATEMENT (AY {ay})",
        "summary": f"INCOME & DEDUCTION SUMMARY (AY {ay})",
        "preparation": f"RETURN PREPARATION REPORT (AY {ay})",
    }
    pdf_bytes = generate_tax_summary_pdf(
        report_title=titles[report_type],
        taxpayer_name=current_user.full_name or "Taxpayer",
        pan=profile.pan or "",
        assessment_year=ay,
        itr_type=getattr(profile, "itr_type", "ITR-1") or "ITR-1",
        selected_regime=selected_regime,
        profile_data=_serialize_profile(profile, db, current_user.id),
        old_regime=computation.get_old_details() or {"taxable_income": computation.old_taxable_income, "total_tax": computation.old_total_tax},
        new_regime=computation.get_new_details() or {"taxable_income": computation.new_taxable_income, "total_tax": computation.new_total_tax},
        filing_status=filing.status if filing else "draft",
        ack_number=filing.ack_number or filing.user_reported_ack if filing else None,
        is_simulated=bool(filing and filing.simulated),
    )

    filename = f"TAXVA_{report_type}_AY_{ay}.pdf"
    return Response(
        content=pdf_bytes,
        media_type="application/pdf",
        headers={"Content-Disposition": f'attachment; filename="{filename}"'},
    )


def build_itr_json(assessment_year: str, db: Session, current_user: User) -> dict:
    profile = db.query(TaxProfile).filter(TaxProfile.user_id == current_user.id).first()
    if not profile:
        raise HTTPException(status_code=404, detail="Tax profile not found. Please review data first.")

    form16_import = db.get(Form16Import, current_user.id)
    if form16_import and form16_import.assessment_year != assessment_year:
        raise HTTPException(
            status_code=422,
            detail=f"Your imported Form 16s are for AY {form16_import.assessment_year}. Use the matching assessment year for export.",
        )

    if profile.capital_gains:
        raise HTTPException(status_code=422, detail="This draft export does not cover capital gains or losses.")

    total_declared_gross = (
        float(profile.gross_salary or 0.0)
        + float(profile.other_income or 0.0)
        + float(getattr(profile, "interest_income", 0.0) or 0.0)
        + float(getattr(profile, "dividend_income", 0.0) or 0.0)
    )
    if total_declared_gross > 5_000_000:
        raise HTTPException(status_code=422, detail="This draft export only supports ITR-1 income up to ₹50 lakh.")

    if not profile.pan:
        raise HTTPException(status_code=400, detail="PAN is required in tax profile to generate ITR JSON.")
    cleaned_pan = profile.pan.strip().upper()
    if not PAN_RE.match(cleaned_pan):
        raise HTTPException(status_code=400, detail=f"Invalid PAN format '{profile.pan}' in tax profile.")

    computation = (
        db.query(TaxComputation)
        .filter(TaxComputation.user_id == current_user.id, TaxComputation.assessment_year == assessment_year)
        .order_by(TaxComputation.id.desc())
        .first()
    )
    if not computation:
        raise HTTPException(
            status_code=400,
            detail=f"Please visit the Compare Regimes page to compute your tax for AY {assessment_year} before downloading.",
        )

    regime = (
        getattr(profile, "selected_regime", None)
        or getattr(computation, "selected_regime", None)
        or computation.recommended_regime
        or "new"
    )
    is_new = regime == "new"

    ay_start_year = assessment_year.split("-")[0] if "-" in assessment_year else assessment_year
    creation_date = datetime.now().strftime("%Y-%m-%d")

    name_tokens = (current_user.full_name or "").strip().split()
    first_name = name_tokens[0] if name_tokens else "Taxpayer"
    surname = name_tokens[-1] if len(name_tokens) > 1 else first_name

    gross_salary = float(profile.gross_salary or 0.0)
    other_income_total = (
        float(profile.other_income or 0.0)
        + float(getattr(profile, "interest_income", 0.0) or 0.0)
        + float(getattr(profile, "dividend_income", 0.0) or 0.0)
    )
    home_loan_int = min(float(profile.home_loan_interest or 0.0), 200000.0)
    house_prop_net = float(getattr(profile, "house_property_income", 0.0) or 0.0) - (home_loan_int if not is_new else 0.0)

    ded_80c = min(float(profile.deductions_80c or 0.0), 150000.0) if not is_new else 0.0
    ded_80d = float(getattr(profile, "deductions_80d", 0.0) or 0.0) if not is_new else 0.0
    ded_80ccd1b = min(float(getattr(profile, "nps_80ccd1b", 0.0) or 0.0), 50000.0) if not is_new else 0.0
    ded_80ccd2 = float(getattr(profile, "employer_nps_80ccd2", 0.0) or 0.0)
    ded_80g = float(getattr(profile, "donations_80g", 0.0) or 0.0) if not is_new else 0.0
    ded_80tta = float(getattr(profile, "interest_80tta", 0.0) or 0.0) if not is_new else 0.0
    total_chap_via = ded_80c + ded_80d + ded_80ccd1b + ded_80ccd2 + ded_80g + ded_80tta

    taxable_income = float(
        (computation.new_taxable_income if is_new else computation.old_taxable_income) or 0.0
    )
    total_tax = float(
        (computation.new_total_tax if is_new else computation.old_total_tax)
        or (computation.new_tax_liability if is_new else computation.old_tax_liability)
        or 0.0
    )
    tds_claimed = float(profile.tds_deducted or 0.0)
    tcs_claimed = float(getattr(profile, "tcs_paid", 0.0) or 0.0)
    adv_tax = float(getattr(profile, "advance_tax_paid", 0.0) or 0.0)
    self_tax = float(getattr(profile, "self_assessment_tax", 0.0) or 0.0)
    total_taxes_paid = tds_claimed + tcs_claimed + adv_tax + self_tax

    primary_bank = (
        db.query(BankAccount)
        .filter(BankAccount.user_id == current_user.id)
        .order_by(BankAccount.is_primary.desc(), BankAccount.id.asc())
        .first()
    )

    res_status_map = {"resident": "RES", "rnor": "NOR", "nri": "NRI"}
    res_code = res_status_map.get(getattr(profile, "residential_status", "resident") or "resident", "RES")

    itr_json = {
        "ITR": {
            "ITR1": {
                "CreationInfo": {
                    "SWVersionNo": "1.0",
                    "SWCreatedBy": BRAND_NAME,
                    "XMLCreatedBy": BRAND_NAME,
                    "JSONCreatedBy": BRAND_NAME,
                    "XMLCreationDate": creation_date,
                    "JSONCreationDate": creation_date,
                    "IntermediaryCity": "Mumbai",
                },
                "Form_ITR1": {
                    "FormName": "ITR-1",
                    "Description": "For individuals being a resident having total income upto Rs.50 lakh.",
                    "AssessmentYear": ay_start_year,
                    "SchemaVer": "1.0",
                },
                "PersonalInfo": {
                    "AssesseeName": {
                        "FirstName": first_name,
                        "SurName": surname,
                        "SurNameOrOrgName": surname,
                    },
                    "PAN": cleaned_pan,
                    "DOB": getattr(profile, "dob", None) or "",
                    "Address": {
                        "ResidenceName": getattr(profile, "address", None) or "",
                        "CityOrTownOrDistrict": getattr(profile, "city", None) or "",
                        "StateCode": getattr(profile, "state_code", None) or "",
                        "PinCode": getattr(profile, "pincode", None) or "",
                        "MobileNo": getattr(profile, "phone", None) or "",
                    },
                    "OptingNewTaxRegime": "Y" if is_new else "N",
                },
                "FilingStatus": {
                    "ReturnFileSec": 11,
                    "ResidentialStatus": res_code,
                    "OptOutNewTaxRegime": "N" if is_new else "Y",
                },
                "ITR1_IncomeDeductions": {
                    "GrossSalary": gross_salary,
                    "SalaryExemptions": float(getattr(profile, "salary_exemptions", 0.0) or 0.0) if not is_new else 0.0,
                    "IncomeFromHouseProperty": house_prop_net,
                    "IncomeFromOtherSources": other_income_total,
                    "UsrDeductUndChapVIA": {
                        "Section80C": ded_80c,
                        "Section80D": ded_80d,
                        "Section80CCD1B": ded_80ccd1b,
                        "Section80CCD2": ded_80ccd2,
                        "Section80G": ded_80g,
                        "Section80TTA": ded_80tta,
                        "TotalChapVIADeductions": total_chap_via,
                    },
                    "TotalIncome": taxable_income,
                },
                "ITR1_TaxComputation": {
                    "TotalTaxPayable": total_tax,
                    "TDSClaimed": tds_claimed,
                    "TotalTaxesPaid": total_taxes_paid,
                    "RefundDue": max(0.0, round(total_taxes_paid - total_tax, 2)),
                    "TaxPayable": max(0.0, round(total_tax - total_taxes_paid, 2)),
                },
                "TaxPaid": {
                    "TaxesPaid": {
                        "TDS": tds_claimed,
                        "TCS": tcs_claimed,
                        "AdvanceTax": adv_tax,
                        "SelfAssessmentTax": self_tax,
                        "TotalTaxesPaid": total_taxes_paid,
                    }
                },
                "Refund": {
                    "RefundDue": max(0.0, round(total_taxes_paid - total_tax, 2)),
                    "BankAccountDtls": {
                        "AddtnlBankDetails": [
                            {
                                "IFSCCode": primary_bank.ifsc_code,
                                "BankName": primary_bank.bank_name,
                                "AccountLast4": primary_bank.account_last4,
                                "AccountType": primary_bank.account_type,
                            }
                        ]
                        if primary_bank
                        else []
                    },
                },
            }
        }
    }
    return itr_json
