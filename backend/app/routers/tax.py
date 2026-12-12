from fastapi import APIRouter, Depends, HTTPException, Query, Body
from sqlalchemy.orm import Session
from typing import Literal, Optional, Annotated
from pydantic import BaseModel, Field

from app.database import get_db
from app.models.user import User
from app.models.form16_import import Form16Import
from app.models.tax_profile import TaxProfile
from app.models.tax_computation import TaxComputation
from app.models.filing import Filing
from app.routers.auth import get_current_user
from app.core.assessment_year import validate_assessment_year
from app.main_limiter import rate_limit_dep
from app.tax_engine.calculator import compute_regimes
from app.tax_engine.slabs import (
    UnsupportedAssessmentYear,
    get_supported_assessment_years,
    get_tax_rules,
)

router = APIRouter(prefix="/api/tax", tags=["Tax Computation"])

NonNegAmount = Annotated[float, Field(ge=0, le=1_000_000_000_000, allow_inf_nan=False)]


@router.get("/supported-years")
def get_supported_years():
    """Returns statutory assessment years supported by the tax engine with FY mapping."""
    years = get_supported_assessment_years()
    details = []
    for ay in years:
        rules = get_tax_rules(ay)
        details.append({
            "assessment_year": ay,
            "financial_year": rules["financial_year"],
            "rule_source": rules["rule_source"],
            "effective_date": rules["effective_date"],
        })
    return {"supported_assessment_years": years, "details": details}


class TaxComputeRequest(BaseModel):
    assessment_year: str = Field(..., description="Assessment year in YYYY-YY format, e.g. '2026-27'")


class RegimeSelectionRequest(BaseModel):
    assessment_year: str = Field(..., description="Assessment year in YYYY-YY format")
    regime: Literal["old", "new"]


class TaxOptimizeSimulateRequest(BaseModel):
    assessment_year: str = Field(..., description="Assessment year in YYYY-YY format")
    additional_80c: NonNegAmount = 0.0
    additional_80d: NonNegAmount = 0.0
    additional_nps_80ccd1b: NonNegAmount = 0.0
    additional_employer_nps_80ccd2: NonNegAmount = 0.0
    additional_80g: NonNegAmount = 0.0
    additional_hra_exemption: NonNegAmount = 0.0
    additional_home_loan_interest: NonNegAmount = 0.0


def _profile_tax_inputs(profile: TaxProfile) -> dict:
    age_group = profile.age_group if profile.age_group in ("below60", "senior", "super") else "below60"
    res_status = profile.residential_status if profile.residential_status in ("resident", "rnor", "nri") else "resident"
    gross_salary = float(profile.gross_salary or 0.0)
    other_income = (
        float(profile.other_income or 0.0)
        + float(getattr(profile, "interest_income", 0.0) or 0.0)
        + float(getattr(profile, "dividend_income", 0.0) or 0.0)
        + float(getattr(profile, "house_property_income", 0.0) or 0.0)
    )
    taxes_paid = (
        float(profile.tds_deducted or 0.0)
        + float(getattr(profile, "tcs_paid", 0.0) or 0.0)
        + float(getattr(profile, "advance_tax_paid", 0.0) or 0.0)
        + float(getattr(profile, "self_assessment_tax", 0.0) or 0.0)
    )
    return {
        "gross_salary": gross_salary,
        "other_income": other_income,
        "deductions_80c": float(profile.deductions_80c or 0.0),
        "home_loan_interest": float(profile.home_loan_interest or 0.0),
        "tds_deducted": taxes_paid,
        "age_group": age_group,
        "salary_exemptions": float(getattr(profile, "salary_exemptions", 0.0) or 0.0),
        "professional_tax": float(getattr(profile, "professional_tax", 0.0) or 0.0),
        "deductions_80d": float(getattr(profile, "deductions_80d", 0.0) or 0.0),
        "nps_80ccd1b": float(getattr(profile, "nps_80ccd1b", 0.0) or 0.0),
        "employer_nps_80ccd2": float(getattr(profile, "employer_nps_80ccd2", 0.0) or 0.0),
        "donations_80g": float(getattr(profile, "donations_80g", 0.0) or 0.0),
        "interest_80tta": float(getattr(profile, "interest_80tta", 0.0) or 0.0),
        "interest_income": float(getattr(profile, "interest_income", 0.0) or 0.0),
        "residential_status": res_status,
    }


def _compute_and_upsert_for_profile(db: Session, user_id: int, profile: TaxProfile, validated_ay: str) -> dict:
    inputs = _profile_tax_inputs(profile)
    result = compute_regimes(assessment_year=validated_ay, **inputs)

    old_res = result["old_regime"]
    new_res = result["new_regime"]
    recommendation = result["recommendation"]

    computation = (
        db.query(TaxComputation)
        .filter(
            TaxComputation.user_id == user_id,
            TaxComputation.assessment_year == validated_ay,
        )
        .order_by(TaxComputation.id.desc())
        .first()
    )
    if not computation:
        computation = TaxComputation(user_id=user_id, assessment_year=validated_ay)
        db.add(computation)

    computation.assessment_year = validated_ay
    computation.old_taxable_income = old_res["taxable_income"]
    computation.old_tax_liability = old_res["tax_liability"]
    computation.old_cess = old_res["cess"]
    computation.old_total_tax = old_res["total_tax"]
    computation.set_old_details(old_res)

    computation.new_taxable_income = new_res["taxable_income"]
    computation.new_tax_liability = new_res["tax_liability"]
    computation.new_cess = new_res["cess"]
    computation.new_total_tax = new_res["total_tax"]
    computation.set_new_details(new_res)

    computation.recommended_regime = recommendation["regime"]
    if profile.selected_regime in ("old", "new"):
        computation.selected_regime = profile.selected_regime
    computation.tax_savings = recommendation["savings"]
    computation.refund_due = recommendation["refund"]
    computation.profile_version = getattr(profile, "data_version", 1) or 1
    computation.is_stale = False

    db.flush()

    filing = (
        db.query(Filing)
        .filter(Filing.user_id == user_id, Filing.assessment_year == validated_ay)
        .first()
    )
    if filing:
        filing.tax_computation_id = computation.id

    db.commit()

    result["selected_regime"] = computation.selected_regime
    result["computation_id"] = computation.id
    result["is_stale"] = False
    return result


@router.post("/compute", dependencies=[Depends(rate_limit_dep(60, 60))])
def compute_taxes(
    request_data: Optional[TaxComputeRequest] = Body(None),
    assessment_year: Optional[str] = Query(None),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """
    Computes tax liabilities under both Old and New Tax Regimes for the current user's profile.
    Requires assessment_year explicitly in the body (JSON) or query string.
    """
    raw_ay = None
    if request_data and request_data.assessment_year:
        raw_ay = request_data.assessment_year.strip()
    elif assessment_year:
        raw_ay = assessment_year.strip()

    if not raw_ay:
        raise HTTPException(
            status_code=422,
            detail="Field 'assessment_year' is required in request body or query parameter (e.g. '2026-27').",
        )

    try:
        validated_ay = validate_assessment_year(raw_ay)
    except ValueError as e:
        raise HTTPException(status_code=422, detail=str(e))

    profile = db.query(TaxProfile).filter(TaxProfile.user_id == current_user.id).first()
    if not profile:
        raise HTTPException(status_code=404, detail="Tax profile not found. Please review data first.")

    form16_import = db.get(Form16Import, current_user.id)
    if form16_import and form16_import.assessment_year != validated_ay:
        raise HTTPException(
            status_code=422,
            detail=f"Your imported Form 16s are for AY {form16_import.assessment_year}. Choose the matching assessment year.",
        )
    if profile.capital_gains:
        raise HTTPException(
            status_code=422,
            detail="This estimate does not cover capital gains or losses. Review investment filing options.",
        )
    if (getattr(profile, "business_income", 0.0) or 0.0) > 0:
        raise HTTPException(
            status_code=422,
            detail="Business/professional income requires Form ITR-3 or ITR-4 and is outside ITR-1 estimation.",
        )

    try:
        return _compute_and_upsert_for_profile(db, current_user.id, profile, validated_ay)
    except UnsupportedAssessmentYear as e:
        raise HTTPException(status_code=422, detail=str(e))


@router.post("/select-regime", dependencies=[Depends(rate_limit_dep(30, 60))])
def select_tax_regime(
    payload: RegimeSelectionRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Persists the taxpayer's selected regime ('old' or 'new') onto profile, computation, and draft filing."""
    try:
        validated_ay = validate_assessment_year(payload.assessment_year)
    except ValueError as e:
        raise HTTPException(status_code=422, detail=str(e))

    profile = db.query(TaxProfile).filter(TaxProfile.user_id == current_user.id).first()
    if not profile:
        raise HTTPException(status_code=404, detail="Tax profile not found.")

    profile.selected_regime = payload.regime
    computation = (
        db.query(TaxComputation)
        .filter(TaxComputation.user_id == current_user.id, TaxComputation.assessment_year == validated_ay)
        .order_by(TaxComputation.id.desc())
        .first()
    )
    if not computation or computation.is_stale or computation.profile_version != getattr(profile, "data_version", 1):
        try:
            _compute_and_upsert_for_profile(db, current_user.id, profile, validated_ay)
        except UnsupportedAssessmentYear as e:
            raise HTTPException(status_code=422, detail=str(e))
        computation = (
            db.query(TaxComputation)
            .filter(TaxComputation.user_id == current_user.id, TaxComputation.assessment_year == validated_ay)
            .order_by(TaxComputation.id.desc())
            .first()
        )
    if computation:
        computation.selected_regime = payload.regime
        # Keep refund_due synced with selected regime
        chosen_tax = computation.new_total_tax if payload.regime == "new" else computation.old_total_tax
        inputs = _profile_tax_inputs(profile)
        computation.refund_due = round(inputs["tds_deducted"] - float(chosen_tax or 0.0), 2)

    filing = db.query(Filing).filter(Filing.user_id == current_user.id, Filing.assessment_year == validated_ay).first()
    if filing:
        filing.selected_regime = payload.regime
        if computation:
            filing.tax_computation_id = computation.id

    db.commit()
    return {
        "message": f"Selected {payload.regime} tax regime saved for AY {validated_ay}.",
        "selected_regime": payload.regime,
        "assessment_year": validated_ay,
    }


@router.post("/simulate", dependencies=[Depends(rate_limit_dep(60, 60))])
def simulate_tax_optimization(
    payload: TaxOptimizeSimulateRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """
    Runs a stateless what-if tax optimization simulation on top of the taxpayer's actual DB profile
    using the deterministic Decimal tax engine without modifying saved profile figures.
    """
    try:
        validated_ay = validate_assessment_year(payload.assessment_year)
        rules = get_tax_rules(validated_ay)
    except ValueError as e:
        raise HTTPException(status_code=422, detail=str(e))

    profile = db.query(TaxProfile).filter(TaxProfile.user_id == current_user.id).first()
    if not profile:
        raise HTTPException(status_code=404, detail="Tax profile not found. Complete Step 1 or Review first.")
    if profile.capital_gains:
        raise HTTPException(status_code=422, detail="Tax Optimizer simulation covers salary & ordinary income only.")

    base_inputs = _profile_tax_inputs(profile)
    baseline = compute_regimes(assessment_year=validated_ay, **base_inputs)

    sim_inputs = dict(base_inputs)
    sim_inputs["deductions_80c"] += payload.additional_80c
    sim_inputs["deductions_80d"] += payload.additional_80d
    sim_inputs["nps_80ccd1b"] += payload.additional_nps_80ccd1b
    sim_inputs["employer_nps_80ccd2"] += payload.additional_employer_nps_80ccd2
    sim_inputs["donations_80g"] += payload.additional_80g
    sim_inputs["salary_exemptions"] += payload.additional_hra_exemption
    sim_inputs["home_loan_interest"] += payload.additional_home_loan_interest

    simulated = compute_regimes(assessment_year=validated_ay, **sim_inputs)

    active_regime = profile.selected_regime or baseline["recommendation"]["regime"]
    base_tax_active = baseline["old_regime"]["total_tax"] if active_regime == "old" else baseline["new_regime"]["total_tax"]
    sim_tax_active = simulated["old_regime"]["total_tax"] if active_regime == "old" else simulated["new_regime"]["total_tax"]
    sim_tax_best = simulated["recommendation"]["best_tax"]

    old_rules = rules["old_regime"]
    max_80d = 100_000.0 if base_inputs["age_group"] in ("senior", "super") else 50_000.0
    max_80ccd2 = round(base_inputs["gross_salary"] * 0.14, 2)

    provisions = [
        {
            "key": "additional_80c",
            "section": "Section 80C",
            "title": "PPF, ELSS, EPF, Life Insurance",
            "regime_eligibility": "Old Regime only",
            "limit": old_rules["max_80c"],
            "claimed": min(base_inputs["deductions_80c"], old_rules["max_80c"]),
            "unused": max(0.0, old_rules["max_80c"] - base_inputs["deductions_80c"]),
            "documents_required": "Investment receipts, ELSS statement, PPF passbook, LIC premium receipts",
        },
        {
            "key": "additional_80d",
            "section": "Section 80D",
            "title": "Health Insurance & Preventive Checkup",
            "regime_eligibility": "Old Regime only",
            "limit": max_80d,
            "claimed": min(base_inputs["deductions_80d"], max_80d),
            "unused": max(0.0, max_80d - base_inputs["deductions_80d"]),
            "documents_required": "Health policy schedule and non-cash payment receipts",
        },
        {
            "key": "additional_nps_80ccd1b",
            "section": "Section 80CCD(1B)",
            "title": "Voluntary NPS Tier-I Contribution",
            "regime_eligibility": "Old Regime only",
            "limit": old_rules["max_80ccd1b"],
            "claimed": min(base_inputs["nps_80ccd1b"], old_rules["max_80ccd1b"]),
            "unused": max(0.0, old_rules["max_80ccd1b"] - base_inputs["nps_80ccd1b"]),
            "documents_required": "PRAN statement & Tier-I contribution receipt",
        },
        {
            "key": "additional_employer_nps_80ccd2",
            "section": "Section 80CCD(2)",
            "title": "Employer NPS Contribution",
            "regime_eligibility": "Both Old & New Regimes",
            "limit": max_80ccd2,
            "claimed": min(base_inputs["employer_nps_80ccd2"], max_80ccd2),
            "unused": max(0.0, max_80ccd2 - base_inputs["employer_nps_80ccd2"]),
            "documents_required": "Employer salary structure / Form 16 Part B corporate NPS reflection",
        },
        {
            "key": "additional_home_loan_interest",
            "section": "Section 24(b)",
            "title": "Self-Occupied Home Loan Interest",
            "regime_eligibility": "Old Regime only",
            "limit": old_rules["max_home_loan"],
            "claimed": min(base_inputs["home_loan_interest"], old_rules["max_home_loan"]),
            "unused": max(0.0, old_rules["max_home_loan"] - base_inputs["home_loan_interest"]),
            "documents_required": "Lender provisional/final interest certificate & possession proof",
        },
    ]

    return {
        "assessment_year": validated_ay,
        "active_regime": active_regime,
        "baseline": baseline,
        "simulated": simulated,
        "savings_under_active_regime": round(max(0.0, base_tax_active - sim_tax_active), 2),
        "savings_under_best_regime": round(max(0.0, baseline["recommendation"]["best_tax"] - sim_tax_best), 2),
        "recommended_regime_after_simulation": simulated["recommendation"]["regime"],
        "provisions": provisions,
        "hypothetical_only": True,
    }
