import asyncio
import re
import threading
from datetime import date, datetime, timezone, timedelta
from typing import Dict, Optional
from fastapi import APIRouter, Depends, HTTPException, Request, Query
from sqlalchemy import func
from sqlalchemy.orm import Session
from sqlalchemy.exc import IntegrityError

from app.schemas.itr import (
    OTPRequest,
    OTPVerify,
    FilingRequest,
    ManualAckRequest,
    ManualRefundUpdateRequest,
    PrefillDataResponse,
    ITRStatusResponse,
    EVerifyRequest,
    UsageStatsResponse,
)
from app.models.api_usage import ApiUsageLog
from app.models.pan_verification import PanVerification
from app.models.refund_record import RefundRecord
from app.models.tax_computation import TaxComputation
from app.models.tax_profile import TaxProfile
from app.services import eri_service
from app.services.workflow_service import compute_workflow_state
from app.routers.auth import get_current_user
from app.models.user import User
from app.models.filing import Filing, FilingStatus
from app.models.form16_import import Form16Import
from app.config import settings
from app.core.security import mask_pan
from app.database import get_db
from app.main_limiter import limiter, rate_limit_dep
from app.core.assessment_year import validate_assessment_year, current_assessment_year

router = APIRouter(prefix="/api/itr", tags=["ITR E-Filing"])

PAN_RE = re.compile(r"^[A-Z]{5}[0-9]{4}[A-Z]$")
DOB_RE = re.compile(r"^(0[1-9]|[12][0-9]|3[01])/(0[1-9]|1[0-2])/\d{4}$")

_otp_lock = threading.Lock()
_filing_locks_mutex = threading.Lock()
_filing_locks: Dict[str, threading.Lock] = {}
_user_daily_otp_count: Dict[str, int] = {}
MAX_DAILY_OTP_PER_USER = 5


def get_filing_lock(user_id: int, assessment_year: str) -> threading.Lock:
    key = f"{user_id}:{assessment_year}"
    with _filing_locks_mutex:
        if key not in _filing_locks:
            _filing_locks[key] = threading.Lock()
        return _filing_locks[key]


def check_and_increment_user_otp(user_id: int):
    today_str = date.today().isoformat()
    today_key = f"{user_id}:{today_str}"
    with _otp_lock:
        # Evict stale dates so map stays bounded
        stale_keys = [k for k in _user_daily_otp_count if not k.endswith(today_str)]
        for sk in stale_keys:
            _user_daily_otp_count.pop(sk, None)

        count = _user_daily_otp_count.get(today_key, 0)
        if count >= MAX_DAILY_OTP_PER_USER:
            raise HTTPException(
                status_code=429,
                detail=f"Daily OTP request limit reached ({MAX_DAILY_OTP_PER_USER} per day). Please try again tomorrow.",
            )
        _user_daily_otp_count[today_key] = count + 1


def reset_user_otp_count_for_testing():
    with _otp_lock:
        _user_daily_otp_count.clear()


def log_sandbox_usage(
    db: Session,
    endpoint: str,
    status_code: int,
    simulated: bool,
    user_id: Optional[int] = None,
    unit_cost: float = 0.90,
) -> None:
    try:
        cost = 0.0 if simulated else unit_cost
        entry = ApiUsageLog(
            user_id=user_id,
            endpoint=endpoint,
            status_code=status_code,
            simulated=simulated,
            estimated_cost_inr=cost,
        )
        db.add(entry)
        db.commit()
    except Exception:
        try:
            db.rollback()
        except Exception:
            pass


def _upsert_pan_profile(
    db: Session,
    user: User,
    pan: str,
    name: Optional[str],
    dob: Optional[str],
    ay: str,
    taxpayer_category: str,
    residential_status: str,
    verification_status: str,
    verified: bool,
    source: str,
) -> TaxProfile:
    profile = db.query(TaxProfile).filter(TaxProfile.user_id == user.id).first()
    if not profile:
        profile = TaxProfile(user_id=user.id, assessment_year=ay)
        db.add(profile)

    if profile.pan and profile.pan.strip().upper() != pan:
        old_imp = db.get(Form16Import, user.id)
        if old_imp:
            db.delete(old_imp)
        profile.data_version = (getattr(profile, "data_version", 1) or 1) + 1
        db.query(TaxComputation).filter(TaxComputation.user_id == user.id).update(
            {"is_stale": True}, synchronize_session=False
        )

    profile.pan = pan
    profile.assessment_year = ay
    if dob:
        profile.dob = dob
    if taxpayer_category:
        profile.taxpayer_category = taxpayer_category
        if taxpayer_category == "senior":
            profile.age_group = "senior"
        elif taxpayer_category == "super_senior":
            profile.age_group = "super"
        else:
            profile.age_group = "below60"
    if residential_status:
        profile.residential_status = residential_status

    profile.pan_verified = verified
    profile.pan_verification_status = verification_status
    profile.pan_verification_source = source
    if verified:
        profile.pan_verified_at = datetime.now(timezone.utc)
    if name and name.strip() and not (user.full_name and user.full_name.strip()):
        user.full_name = name.strip()

    db.add(
        PanVerification(
            user_id=user.id,
            pan=pan,
            full_name=name,
            dob=dob,
            assessment_year=ay,
            status=verification_status,
            provider_used=source,
        )
    )
    db.commit()
    db.refresh(profile)
    return profile


@router.get("/workflow")
def get_workflow_overview(
    assessment_year: Optional[str] = Query(None),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    profile = db.query(TaxProfile).filter(TaxProfile.user_id == current_user.id).first()
    target_ay = assessment_year or (getattr(profile, "assessment_year", None) if profile else None) or current_assessment_year()
    try:
        validated_ay = validate_assessment_year(target_ay)
    except ValueError as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc
    return compute_workflow_state(db, current_user.id, validated_ay)


@router.get("/pan-status")
def get_pan_status(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    profile = db.query(TaxProfile).filter(TaxProfile.user_id == current_user.id).first()
    latest = (
        db.query(PanVerification)
        .filter(PanVerification.user_id == current_user.id)
        .order_by(PanVerification.id.desc())
        .first()
    )
    if not profile:
        return {"pan": None, "status": "not_verified", "verified": False}
    return {
        "pan": profile.pan,
        "dob": getattr(profile, "dob", None),
        "assessment_year": getattr(profile, "assessment_year", current_assessment_year()),
        "taxpayer_category": getattr(profile, "taxpayer_category", "individual"),
        "residential_status": getattr(profile, "residential_status", "resident"),
        "status": getattr(profile, "pan_verification_status", "not_verified"),
        "verified": bool(getattr(profile, "pan_verified", False)),
        "source": getattr(profile, "pan_verification_source", None),
        "last_checked_at": latest.created_at.isoformat() if latest and latest.created_at else None,
    }


@router.post("/verify-pan", dependencies=[Depends(rate_limit_dep(10, 60))])
async def verify_pan(
    request: OTPRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """
    Validates PAN format, stores identity/AY/category/status in DB, and invokes
    configured PAN KYC provider when credentials exist. Distinguishes format validation,
    provider verification, unavailability, and failure explicitly.
    """
    pan = request.pan_number.strip().upper()
    if not PAN_RE.match(pan):
        raise HTTPException(
            status_code=422,
            detail="Invalid PAN format. Expected 10 alphanumeric characters (e.g. ABCDE1234F).",
        )

    ay = current_assessment_year()
    if request.assessment_year:
        try:
            ay = validate_assessment_year(request.assessment_year)
        except ValueError as exc:
            raise HTTPException(status_code=422, detail=str(exc)) from exc

    cleaned_dob = request.dob.strip() if request.dob else None
    if cleaned_dob and not DOB_RE.match(cleaned_dob):
        raise HTTPException(status_code=422, detail="Date of birth must be in DD/MM/YYYY format.")

    cleaned_name = (request.name or current_user.full_name or "").strip()
    taxpayer_category = request.taxpayer_category or "individual"
    residential_status = request.residential_status or "resident"

    # Check if already submitted/verified for same user & AY
    existing_filing = (
        db.query(Filing)
        .filter(Filing.user_id == current_user.id, Filing.assessment_year == ay)
        .first()
    )
    if existing_filing and existing_filing.status in {
        FilingStatus.SUBMITTED.value,
        FilingStatus.EVERIFY_PENDING.value,
        FilingStatus.VERIFIED.value,
    }:
        existing_profile = db.query(TaxProfile).filter(TaxProfile.user_id == current_user.id).first()
        if existing_profile and existing_profile.pan and existing_profile.pan.strip().upper() != pan:
            raise HTTPException(
                status_code=409,
                detail=f"A return for AY {ay} is already {existing_filing.status} under another PAN.",
            )

    # Do not fabricate government verification when provider credentials are unconfigured.
    has_provider_creds = bool(settings.EXTERNAL_API_KEY.strip() and settings.EXTERNAL_API_SECRET.strip())
    if not has_provider_creds and not settings.DEMO_MODE:
        _upsert_pan_profile(
            db,
            current_user,
            pan,
            cleaned_name or None,
            cleaned_dob,
            ay,
            taxpayer_category,
            residential_status,
            verification_status="provider_unavailable",
            verified=False,
            source="manual_format_only",
        )
        from app.core.audit import record_audit
        from app.core.security import mask_pan
        record_audit(
            db,
            user_id=current_user.id,
            action="pan.verify",
            resource="tax_profile",
            detail=f"pan={mask_pan(pan)} ay={ay} status=provider_unavailable source=manual_format_only",
            commit=True,
        )
        return {
            "status": "provider_unavailable",
            "verification_state": "provider_unavailable",
            "verified": False,
            "pan": pan,
            "name": cleaned_name,
            "assessment_year": ay,
            "simulated": False,
            "message": (
                "PAN format is valid and saved to your draft, but external PAN KYC verification credentials "
                "are not configured. Continue with manual entry or Form 16 PDF upload."
            ),
        }

    # If external call requires name/dob and caller omitted them, use explicit placeholder only if caller passed data
    try:
        result = await eri_service.verify_pan_number(
            pan_number=pan,
            name=cleaned_name or "Taxpayer",
            dob=cleaned_dob or "01/01/1990",
        )
        is_sim = bool(result.get("simulated", False))
        is_verified = bool(result.get("verified", False))
        state = "provider_verified" if (is_verified and not is_sim) else ("format_validated" if is_sim else "verification_failed")

        _upsert_pan_profile(
            db,
            current_user,
            pan,
            result.get("name") or cleaned_name or None,
            cleaned_dob,
            ay,
            taxpayer_category,
            residential_status,
            verification_status=state,
            verified=is_verified and not is_sim,
            source="sandbox_demo" if is_sim else "sandbox_kyc",
        )
        from app.core.audit import record_audit
        from app.core.security import mask_pan
        record_audit(
            db,
            user_id=current_user.id,
            action="pan.verify",
            resource="tax_profile",
            detail=f"pan={mask_pan(pan)} ay={ay} status={state} source={'sandbox_demo' if is_sim else 'sandbox_kyc'}",
            commit=True,
        )
        log_sandbox_usage(db, "/kyc/pan", 200, is_sim, current_user.id)

        out = dict(result)
        out["verification_state"] = state
        out["assessment_year"] = ay
        return out
    except HTTPException as exc:
        if request.allow_manual_fallback and exc.status_code in (501, 502, 503):
            _upsert_pan_profile(
                db,
                current_user,
                pan,
                cleaned_name or None,
                cleaned_dob,
                ay,
                taxpayer_category,
                residential_status,
                verification_status="provider_unavailable",
                verified=False,
                source="manual_fallback",
            )
            from app.core.audit import record_audit
            from app.core.security import mask_pan
            record_audit(
                db,
                user_id=current_user.id,
                action="pan.verify",
                resource="tax_profile",
                detail=f"pan={mask_pan(pan)} ay={ay} status=provider_unavailable source=manual_fallback",
                commit=True,
            )
            log_sandbox_usage(db, "/kyc/pan", exc.status_code, False, current_user.id)
            return {
                "status": "provider_unavailable",
                "verification_state": "provider_unavailable",
                "verified": False,
                "pan": pan,
                "name": cleaned_name,
                "assessment_year": ay,
                "simulated": False,
                "message": "External PAN verification service is currently unavailable. Your PAN format has been validated and saved to continue with Form 16 or manual entry.",
            }
        log_sandbox_usage(db, "/kyc/pan", exc.status_code, False, current_user.id)
        raise exc


@router.post("/generate-otp")
@limiter.limit("3/minute")
async def generate_otp(
    request: Request,
    otp_request: OTPRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """
    Trigger Aadhaar/ITD OTP to fetch prefill data.
    Validates PAN format and endpoint availability before consuming daily OTP quota.
    """
    pan = otp_request.pan_number.strip().upper()
    if not PAN_RE.match(pan):
        raise HTTPException(status_code=422, detail="Invalid PAN format. Expected 10 alphanumeric characters like ABCDE1234F.")

    profile = db.query(TaxProfile).filter(TaxProfile.user_id == current_user.id).first()
    if profile and profile.pan and profile.pan.strip().upper() != pan:
        raise HTTPException(status_code=403, detail="PAN does not match your active taxpayer profile.")

    if not settings.SANDBOX_GENERATE_OTP_ENDPOINT and not settings.DEMO_MODE:
        raise HTTPException(
            status_code=501,
            detail="ITR filing endpoint not configured. See docs/SANDBOX_ENDPOINTS.md.",
        )

    check_and_increment_user_otp(current_user.id)
    try:
        result = await eri_service.request_aadhaar_otp(pan)
        if profile:
            profile.pan_verification_status = "verification_pending"
            db.commit()
        log_sandbox_usage(db, "/tax/itr/generate-otp", 200, result.get("simulated", False), current_user.id)
        return result
    except HTTPException as exc:
        log_sandbox_usage(db, "/tax/itr/generate-otp", exc.status_code, exc.status_code == 501, current_user.id)
        raise exc


@router.post("/prefill", response_model=PrefillDataResponse, dependencies=[Depends(rate_limit_dep(10, 60))])
async def fetch_prefill(
    request: OTPVerify,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Verify OTP and fetch AIS, 26AS, and Prefill Data via ERI if configured."""
    pan = request.pan_number.strip().upper()
    if not PAN_RE.match(pan):
        raise HTTPException(status_code=422, detail="Invalid PAN format.")
    otp = request.otp.strip()
    if not re.match(r"^\d{4,8}$", otp):
        raise HTTPException(status_code=422, detail="Enter a valid numeric OTP (4–8 digits).")

    profile = db.query(TaxProfile).filter(TaxProfile.user_id == current_user.id).first()
    if profile and profile.pan and profile.pan.strip().upper() != pan:
        raise HTTPException(status_code=403, detail="PAN does not match your saved taxpayer profile.")

    data = await eri_service.fetch_prefill_data(pan, otp)

    if not profile:
        profile = TaxProfile(user_id=current_user.id)
        db.add(profile)

    profile.gross_salary = float(data.get("gross_salary", 0) or 0)
    profile.deductions_80c = float(data.get("deductions_80c", 0) or 0)
    profile.deductions_80d = float(data.get("section_80d", 0) or 0)
    profile.tds_deducted = float(data.get("tds_deducted", 0) or 0)
    profile.capital_gains = float(data.get("capital_gains", 0) or 0)
    profile.business_income = float(data.get("business_income", 0) or 0)
    profile.interest_income = float(data.get("interest_income", 0) or 0)
    profile.dividend_income = float(data.get("dividend_income", 0) or 0)
    profile.other_income = profile.interest_income + profile.dividend_income
    profile.pan = data.get("pan", pan)
    profile.employer_name = data.get("employer_name", "")
    profile.pan_verified = not bool(data.get("simulated", False))
    profile.pan_verification_status = "format_validated" if data.get("simulated") else "provider_verified"
    profile.review_confirmed = False
    profile.data_version = (getattr(profile, "data_version", 1) or 1) + 1

    form16_import = db.get(Form16Import, current_user.id)
    if form16_import:
        db.delete(form16_import)
    db.query(TaxComputation).filter(TaxComputation.user_id == current_user.id).update(
        {"is_stale": True}, synchronize_session=False
    )

    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        raise HTTPException(status_code=409, detail="Concurrent draft update; retry prefill.")

    log_sandbox_usage(db, "/tax/itr/prefill", 200, data.get("simulated", False), current_user.id)
    return data


@router.get("/current-ay")
def get_current_ay():
    return {"assessment_year": current_assessment_year()}


@router.get("/preflight")
def get_filing_preflight(
    assessment_year: str = Query(...),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    try:
        ay = validate_assessment_year(assessment_year)
    except ValueError as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc
    return compute_workflow_state(db, current_user.id, ay)


@router.get("/status", response_model=ITRStatusResponse)
async def get_filing_status(
    assessment_year: str = Query(..., description="Assessment Year in YYYY-YY format, e.g. '2026-27'"),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    try:
        assessment_year = validate_assessment_year(assessment_year)
    except ValueError as e:
        raise HTTPException(status_code=422, detail=str(e))

    profile = db.query(TaxProfile).filter(TaxProfile.user_id == current_user.id).first()
    pan = profile.pan if profile else None

    filing = (
        db.query(Filing)
        .filter(Filing.user_id == current_user.id, Filing.assessment_year == assessment_year)
        .first()
    )

    if not filing:
        return ITRStatusResponse(
            pan_number=pan,
            assessment_year=assessment_year,
            status=FilingStatus.DRAFT.value,
        )

    deadline_str = None
    if filing.submitted_at:
        deadline = filing.submitted_at + timedelta(days=30)
        deadline_str = deadline.strftime("%Y-%m-%d %H:%M:%S")

    return ITRStatusResponse(
        pan_number=pan,
        assessment_year=filing.assessment_year,
        status=filing.status,
        acknowledgement_number=filing.ack_number,
        user_reported_ack=getattr(filing, "user_reported_ack", None),
        date_of_filing=filing.submitted_at.strftime("%Y-%m-%d %H:%M:%S") if filing.submitted_at else None,
        submitted_at=filing.submitted_at.isoformat() if filing.submitted_at else None,
        verification_deadline=deadline_str,
        failure_reason=filing.failure_reason,
        simulated=bool(getattr(filing, "simulated", False)) or (filing.ack_number or "").startswith("ACK_DEMO_"),
    )


@router.post("/manual-ack", dependencies=[Depends(rate_limit_dep(20, 60))])
def record_manual_portal_acknowledgement(
    payload: ManualAckRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """
    Allows taxpayers who exported JSON and uploaded directly on incometax.gov.in
    to record their user-reported Acknowledgement Number without fabricating portal verification.
    """
    ack = payload.acknowledgement_number.strip().upper()
    if ack.startswith("ACK_DEMO_"):
        raise HTTPException(status_code=422, detail="Enter your actual Income Tax Department acknowledgement number.")

    filing = (
        db.query(Filing)
        .filter(Filing.user_id == current_user.id, Filing.assessment_year == payload.assessment_year)
        .first()
    )
    if not filing:
        filing = Filing(
            user_id=current_user.id,
            assessment_year=payload.assessment_year,
            status=FilingStatus.EXPORTED.value,
        )
        db.add(filing)

    filing.user_reported_ack = ack
    filing.user_reported_date = (payload.filed_date or date.today().isoformat()).strip()
    if filing.status in {FilingStatus.DRAFT.value, FilingStatus.READY_TO_EXPORT.value, FilingStatus.EXPORTED.value}:
        filing.status = FilingStatus.SUBMITTED.value
    from app.core.audit import record_audit
    record_audit(
        db,
        user_id=current_user.id,
        action="itr.manual_ack",
        resource="filing",
        detail=f"ay={payload.assessment_year} status={filing.status}",
    )
    db.commit()

    return {
        "message": "User-reported acknowledgement recorded (pending independent portal verification).",
        "user_reported_ack": filing.user_reported_ack,
        "status": filing.status,
    }


@router.post("/submit", dependencies=[Depends(rate_limit_dep(10, 60))])
async def submit_tax_return(
    request: FilingRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """
    Idempotent submit: Constructs official ITR schema JSON and submits via ERI.
    Uses non-blocking mutex across await boundaries so concurrent threads and coroutines serialize cleanly.
    """
    import httpx
    from app.routers.profile import build_itr_json
    from app.services.filing_payment import require_filing_payment, find_filing_payment

    user_lock = get_filing_lock(current_user.id, request.assessment_year)
    while not user_lock.acquire(blocking=False):
        await asyncio.sleep(0.01)

    try:
        profile = db.query(TaxProfile).filter(TaxProfile.user_id == current_user.id).first()
        if not profile or not profile.pan:
            raise HTTPException(status_code=400, detail="PAN is required to submit a tax return.")

        filing = (
            db.query(Filing)
            .filter(Filing.user_id == current_user.id, Filing.assessment_year == request.assessment_year)
            .first()
        )
        new_filing = filing is None
        if new_filing:
            live_pay = find_filing_payment(db, current_user.id, request.assessment_year)
            require_filing_payment(db, current_user.id, request.assessment_year)
            try:
                filing = Filing(
                    user_id=current_user.id,
                    assessment_year=request.assessment_year,
                    payment_id=live_pay.id if live_pay else None,
                    status=FilingStatus.DRAFT.value,
                )
                db.add(filing)
                db.commit()
                db.refresh(filing)
            except IntegrityError:
                db.rollback()
                filing = (
                    db.query(Filing)
                    .filter(Filing.user_id == current_user.id, Filing.assessment_year == request.assessment_year)
                    .first()
                )
            except Exception:
                db.rollback()
                filing = (
                    db.query(Filing)
                    .filter(Filing.user_id == current_user.id, Filing.assessment_year == request.assessment_year)
                    .first()
                )

        if db.bind and db.bind.dialect.name == "postgresql" and filing:
            filing = (
                db.query(Filing)
                .filter(Filing.id == filing.id)
                .with_for_update()
                .first()
            )

        if filing.status in [FilingStatus.SUBMITTED.value, FilingStatus.EVERIFY_PENDING.value, FilingStatus.VERIFIED.value]:
            return {
                "status": "SUCCESS",
                "message": f"ITR already submitted. Current status: {filing.status}",
                "ack_number": filing.ack_number,
                "filing_status": filing.status,
                "simulated": bool(getattr(filing, "simulated", False)) or (filing.ack_number or "").startswith("ACK_DEMO_"),
            }

        if filing.status == FilingStatus.SUBMITTING.value:
            upstream = await eri_service.check_upstream_filing_status(profile.pan, request.assessment_year)
            if upstream.get("exists") and upstream.get("ack_number"):
                filing.status = FilingStatus.EVERIFY_PENDING.value
                filing.ack_number = upstream["ack_number"]
                filing.submitted_at = datetime.now(timezone.utc)
                filing.failure_reason = None
                db.commit()
                db.refresh(filing)
                return {
                    "status": "SUCCESS",
                    "message": "ITR submission was already received and acknowledged by Government portal.",
                    "ack_number": filing.ack_number,
                    "filing_status": filing.status,
                    "simulated": False,
                }
            elif upstream.get("status") == "NETWORK_ERROR":
                raise HTTPException(
                    status_code=504,
                    detail="Cannot verify status with Income Tax Department due to network timeout. Retry prevented to avoid duplicate submission. Please check status shortly.",
                )
            else:
                filing.status = FilingStatus.DRAFT.value
                db.commit()

        allowed_states = [
            FilingStatus.DRAFT.value,
            FilingStatus.PAID.value,
            FilingStatus.READY_TO_EXPORT.value,
            FilingStatus.EXPORTED.value,
            FilingStatus.FAILED.value,
        ]
        if filing.status not in allowed_states:
            raise HTTPException(
                status_code=400,
                detail=f"Filing cannot be submitted in '{filing.status}' status.",
            )

        if not new_filing:
            live_pay = find_filing_payment(db, current_user.id, request.assessment_year)
            require_filing_payment(db, current_user.id, request.assessment_year)
            if live_pay and not filing.payment_id:
                filing.payment_id = live_pay.id

        total_income = (
            float(profile.gross_salary or 0)
            + float(profile.other_income or 0)
            + float(getattr(profile, "interest_income", 0.0) or 0)
            + float(getattr(profile, "dividend_income", 0.0) or 0)
            + float(profile.capital_gains or 0)
        )
        if profile.capital_gains:
            raise HTTPException(
                status_code=422,
                detail="This filing flow does not cover capital gains or losses.",
            )
        if total_income > 5000000:
            raise HTTPException(
                status_code=422,
                detail=f"ITR-1 is not applicable: Total income (₹{total_income:,.0f}) exceeds the ₹50 Lakh threshold. Assessee must file using ITR-2.",
            )

        itr_json_payload = build_itr_json(request.assessment_year, db, current_user)
        try:
            validation_errors = eri_service.validate_itr1_schema(itr_json_payload, expected_ay=request.assessment_year)
        except FileNotFoundError as e:
            raise HTTPException(status_code=500, detail=str(e))
        if validation_errors:
            raise HTTPException(
                status_code=422,
                detail=f"ITR JSON schema validation failed: {'; '.join(validation_errors)}",
            )

        filing.set_itr_data(itr_json_payload)
        filing.selected_regime = getattr(profile, "selected_regime", None) or (
            "new" if itr_json_payload["ITR"]["ITR1"]["PersonalInfo"]["OptingNewTaxRegime"] == "Y" else "old"
        )
        if request.bank_account_id and request.bank_account_id.isdigit():
            filing.bank_account_id = int(request.bank_account_id)

        filing.status = FilingStatus.SUBMITTING.value
        filing.failure_reason = None
        db.commit()
        db.refresh(filing)

        called_upstream = False
        try:
            called_upstream = True
            result = await eri_service.submit_itr(profile.pan, itr_json_payload)
            ack_number = result.get("ack_number")
            if not ack_number or ack_number == "PENDING":
                raise HTTPException(status_code=502, detail="Upstream did not return a valid acknowledgement number (PENDING).")

            is_sim = bool(result.get("simulated", False))
            filing.status = FilingStatus.EVERIFY_PENDING.value
            filing.ack_number = ack_number
            filing.simulated = is_sim
            filing.submitted_at = datetime.now(timezone.utc)
            filing.failure_reason = None
            from app.core.audit import record_audit
            record_audit(
                db,
                user_id=current_user.id,
                action="itr.submit",
                resource="filing",
                detail=f"ay={filing.assessment_year} simulated={is_sim}",
            )
            db.commit()
            db.refresh(filing)

            log_sandbox_usage(db, "/tax/itr/submit", 200, is_sim, current_user.id)

            return {
                "status": "SUCCESS",
                "message": result.get("message", "ITR Submitted Successfully"),
                "ack_number": ack_number,
                "filing_status": filing.status,
                "simulated": is_sim,
                "raw": result.get("raw"),
            }
        except (httpx.TimeoutException, httpx.RequestError):
            filing.status = FilingStatus.SUBMITTING.value
            filing.failure_reason = (
                "Submission timed out while awaiting acknowledgement from Government portal. "
                "Verification with upstream will be performed prior to any retry."
            )
            db.commit()
            log_sandbox_usage(db, "/tax/itr/submit", 504, False, current_user.id)
            raise HTTPException(
                status_code=504,
                detail=(
                    "Submission timed out while awaiting response from Income Tax Department. "
                    "Your filing is currently marked 'submitting'. System will verify upstream status before allowing a retry "
                    "to prevent duplicate filing."
                ),
            )
        except HTTPException as exc:
            # Keep SUBMITTING status if network/timeout uncertainty (503/504 or ambiguous PENDING 502)
            if exc.status_code in (503, 504) or (exc.status_code == 502 and "PENDING" in str(exc.detail)):
                filing.status = FilingStatus.SUBMITTING.value
            else:
                filing.status = FilingStatus.FAILED.value
            filing.failure_reason = exc.detail
            db.commit()
            if called_upstream:
                log_sandbox_usage(db, "/tax/itr/submit", exc.status_code, exc.status_code == 501, current_user.id)
            raise exc
        except Exception as exc:
            filing.status = FilingStatus.FAILED.value
            filing.failure_reason = f"Submission failed ({type(exc).__name__})."
            db.commit()
            if called_upstream:
                log_sandbox_usage(db, "/tax/itr/submit", 500, False, current_user.id)
            raise HTTPException(status_code=500, detail="ITR submission failed due to an unexpected upstream error.")
    finally:
        user_lock.release()


@router.post("/everify", dependencies=[Depends(rate_limit_dep(10, 60))])
async def everify_tax_return(
    request: EVerifyRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    profile = db.query(TaxProfile).filter(TaxProfile.user_id == current_user.id).first()
    profile_pan = (profile.pan or "").strip().upper() if profile and profile.pan else None
    req_pan = request.pan_number.strip().upper() if request.pan_number else None
    if profile_pan and req_pan and req_pan != profile_pan:
        raise HTTPException(status_code=403, detail="PAN does not match this filing profile.")

    pan = profile_pan or req_pan
    if not pan or not PAN_RE.match(pan):
        raise HTTPException(status_code=400, detail="Valid PAN is required to e-verify a return.")

    if not re.match(r"^\d{6}$", request.otp.strip()):
        raise HTTPException(status_code=422, detail="Enter a 6-digit Aadhaar OTP for e-verification.")

    filing = (
        db.query(Filing)
        .filter(Filing.user_id == current_user.id, Filing.assessment_year == request.assessment_year)
        .first()
    )
    if not filing:
        raise HTTPException(status_code=404, detail="No filing record found for this assessment year.")

    if filing.status == FilingStatus.VERIFIED.value:
        return {
            "status": "SUCCESS",
            "message": "ITR is already e-verified.",
            "ack_number": filing.ack_number,
            "filing_status": filing.status,
            "simulated": bool(getattr(filing, "simulated", False)) or (filing.ack_number or "").startswith("ACK_DEMO_"),
        }

    if filing.status not in [FilingStatus.EVERIFY_PENDING.value, FilingStatus.SUBMITTED.value]:
        raise HTTPException(
            status_code=400,
            detail=f"Filing in '{filing.status}' status cannot be e-verified. Submit return first.",
        )

    ack_num = filing.ack_number
    if not ack_num:
        raise HTTPException(status_code=400, detail="Acknowledgement number is missing from filing record.")
    if request.acknowledgement_number and request.acknowledgement_number != ack_num:
        raise HTTPException(status_code=400, detail="Acknowledgement number does not match this return.")

    try:
        result = await eri_service.everify_itr(pan, ack_num, request.otp.strip())
        if result.get("simulated") and not ack_num.startswith("ACK_DEMO_"):
            raise HTTPException(status_code=503, detail="Live e-verification is unavailable. Your return is still pending verification.")
        filing.status = FilingStatus.VERIFIED.value
        filing.everified_at = datetime.now(timezone.utc)
        filing.everify_mode = "aadhaar_otp"
        filing.failure_reason = None
        from app.core.audit import record_audit
        record_audit(
            db,
            user_id=current_user.id,
            action="itr.everify",
            resource="filing",
            detail=f"ay={filing.assessment_year} mode=aadhaar_otp simulated={bool(result.get('simulated', False))}",
        )
        db.commit()
        db.refresh(filing)

        log_sandbox_usage(db, "/tax/itr/e-verify", 200, result.get("simulated", False), current_user.id)
        return {
            "status": "SUCCESS",
            "message": result.get("message", "ITR e-verified successfully."),
            "ack_number": filing.ack_number,
            "filing_status": filing.status,
            "simulated": result.get("simulated", False),
            "raw": result.get("raw"),
        }
    except Exception as exc:
        detail_msg = exc.detail if isinstance(exc, HTTPException) else "Upstream e-verification error."
        filing.failure_reason = f"e-Verification failed: {detail_msg}"
        db.commit()
        status_code = exc.status_code if isinstance(exc, HTTPException) else 400
        log_sandbox_usage(db, "/tax/itr/e-verify", status_code, status_code in (501, 503), current_user.id)
        if isinstance(exc, HTTPException):
            raise exc
        raise HTTPException(status_code=400, detail=f"e-Verification failed: {detail_msg}")


@router.get("/refund-status")
def get_refund_status_overview(
    assessment_year: Optional[str] = Query(None),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    ay = validate_assessment_year(assessment_year) if assessment_year else current_assessment_year()
    profile = db.query(TaxProfile).filter(TaxProfile.user_id == current_user.id).first()
    comp = (
        db.query(TaxComputation)
        .filter(TaxComputation.user_id == current_user.id, TaxComputation.assessment_year == ay)
        .order_by(TaxComputation.id.desc())
        .first()
    )
    filing = db.query(Filing).filter(Filing.user_id == current_user.id, Filing.assessment_year == ay).first()
    history = (
        db.query(RefundRecord)
        .filter(RefundRecord.user_id == current_user.id, RefundRecord.assessment_year == ay)
        .order_by(RefundRecord.id.desc())
        .all()
    )

    estimated_refund = max(0.0, float(comp.refund_due or 0.0)) if comp else 0.0
    provider_configured = bool(settings.SANDBOX_STATUS_ENDPOINT)
    latest_manual = next((r for r in history if r.source == "manual_user_entry"), history[0] if history else None)
    confirmed_amt = getattr(filing, "refund_amount", None) if filing else None
    if confirmed_amt is None and latest_manual and latest_manual.determined_amount is not None:
        confirmed_amt = float(latest_manual.determined_amount)
    confirmed_stat = getattr(filing, "refund_status", None) if filing else None
    if not confirmed_stat and latest_manual:
        confirmed_stat = latest_manual.status

    return {
        "assessment_year": ay,
        "pan_masked": mask_pan(profile.pan) if profile and profile.pan else None,
        "filing_status": filing.status if filing else FilingStatus.DRAFT.value,
        "ack_number": (filing.ack_number or getattr(filing, "user_reported_ack", None)) if filing else None,
        "ack_source": (
            "simulated"
            if filing and getattr(filing, "simulated", False)
            else "user_reported"
            if filing and getattr(filing, "user_reported_ack", None)
            else "eri"
            if filing and filing.ack_number
            else None
        ),
        "estimated_refund": estimated_refund,
        "confirmed_refund_amount": confirmed_amt,
        "confirmed_refund_status": confirmed_stat,
        "refund_updated_at": filing.refund_updated_at.isoformat() if filing and getattr(filing, "refund_updated_at", None) else None,
        "provider_configured": provider_configured,
        "history": [
            {
                "id": r.id,
                "status": r.status,
                "determined_amount": r.determined_amount,
                "ack_number": r.ack_number,
                "source": r.source,
                "notes": r.notes,
                "checked_at": r.checked_at.isoformat() if r.checked_at else None,
            }
            for r in history
        ],
    }


@router.post("/refund-refresh", dependencies=[Depends(rate_limit_dep(10, 60))])
async def refresh_refund_status(
    assessment_year: Optional[str] = Query(None),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    ay = validate_assessment_year(assessment_year) if assessment_year else current_assessment_year()
    profile = db.query(TaxProfile).filter(TaxProfile.user_id == current_user.id).first()
    if not profile or not profile.pan:
        raise HTTPException(status_code=400, detail="PAN is required to query refund status.")

    filing = db.query(Filing).filter(Filing.user_id == current_user.id, Filing.assessment_year == ay).first()
    ack = (filing.ack_number or getattr(filing, "user_reported_ack", None)) if filing else None
    result = await eri_service.fetch_refund_status(profile.pan, ay, ack)

    record = RefundRecord(
        user_id=current_user.id,
        assessment_year=ay,
        ack_number=result.get("ack_number") or ack,
        status=result["status"],
        determined_amount=result.get("determined_amount"),
        source=result["source"],
        notes=result.get("message"),
    )
    db.add(record)
    if result.get("provider_available") and filing:
        filing.refund_status = result["status"]
        if result.get("determined_amount") is not None:
            filing.refund_amount = float(result["determined_amount"])
        filing.refund_updated_at = datetime.now(timezone.utc)
    db.commit()
    return result


@router.post("/refund-manual", dependencies=[Depends(rate_limit_dep(20, 60))])
def save_manual_refund_status(
    payload: ManualRefundUpdateRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Stores taxpayer-entered refund/143(1) status labeled explicitly as manual_user_entry."""
    filing = (
        db.query(Filing)
        .filter(Filing.user_id == current_user.id, Filing.assessment_year == payload.assessment_year)
        .first()
    )
    if filing:
        filing.refund_status = payload.status.strip()
        if payload.determined_amount is not None:
            filing.refund_amount = payload.determined_amount
        filing.refund_updated_at = datetime.now(timezone.utc)

    record = RefundRecord(
        user_id=current_user.id,
        assessment_year=payload.assessment_year,
        ack_number=payload.ack_number.strip() if payload.ack_number else (filing.ack_number if filing else None),
        status=payload.status.strip(),
        determined_amount=payload.determined_amount,
        source="manual_user_entry",
        notes=payload.notes.strip() if payload.notes else "Recorded manually by taxpayer from incometax.gov.in",
    )
    db.add(record)
    db.commit()
    return {"message": "Manual refund status saved.", "source": "manual_user_entry", "status": record.status}


@router.get("/usage-stats", response_model=UsageStatsResponse, dependencies=[Depends(rate_limit_dep(30, 60))])
async def get_usage_stats(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """
    Returns non-PII Sandbox API usage & cost estimates (global aggregates + strictly scoped user_calls).
    """
    base_query = db.query(ApiUsageLog)
    total_calls = base_query.count()
    live_calls = base_query.filter(ApiUsageLog.simulated.is_(False)).count()
    simulated_calls = total_calls - live_calls
    total_cost = float(base_query.with_entities(func.coalesce(func.sum(ApiUsageLog.estimated_cost_inr), 0.0)).scalar() or 0.0)

    endpoint_rows = (
        base_query.with_entities(ApiUsageLog.endpoint, func.count(ApiUsageLog.id))
        .group_by(ApiUsageLog.endpoint)
        .all()
    )
    calls_by_endpoint = {ep: int(cnt) for ep, cnt in endpoint_rows}

    user_q = base_query.filter(ApiUsageLog.user_id == current_user.id)
    user_calls = user_q.count()
    user_cost = float(
        user_q.with_entities(func.coalesce(func.sum(ApiUsageLog.estimated_cost_inr), 0.0)).scalar() or 0.0
    )

    return UsageStatsResponse(
        total_calls=total_calls,
        live_calls=live_calls,
        simulated_calls=simulated_calls,
        total_estimated_cost_inr=round(total_cost, 2),
        unit_cost_estimate_inr=0.90,
        calls_by_endpoint=calls_by_endpoint,
        user_calls=user_calls,
        user_estimated_cost_inr=round(user_cost, 2),
    )
