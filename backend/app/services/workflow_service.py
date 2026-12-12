"""
Centralized ITR Filing Workflow State Machine & Dependency Resolver.
Evaluates the single database source of truth for a taxpayer's draft without
ever modifying verified payment records when financial figures are edited.
"""

import re
from typing import Any
from sqlalchemy.orm import Session

from app.core.assessment_year import current_assessment_year
from app.models.bank_account import BankAccount
from app.models.document import Document
from app.models.filing import Filing, FilingStatus
from app.models.form16_import import Form16Import
from app.models.payment import Payment, PaymentOrder
from app.models.tax_computation import TaxComputation
from app.models.tax_profile import TaxProfile
from app.services.filing_payment import find_filing_payment
from app.tax_engine.slabs import get_tax_rules

PAN_REGEX = re.compile(r"^[A-Z]{5}[0-9]{4}[A-Z]$")


def recommend_itr_form(profile: TaxProfile | None) -> tuple[str, str]:
    if not profile:
        return "ITR-1", "Default salaried resident return form."
    if (profile.capital_gains or 0.0) != 0 or (getattr(profile, "short_term_capital_gains", 0.0) or 0.0) != 0 or (getattr(profile, "long_term_capital_gains", 0.0) or 0.0) != 0:
        return "ITR-2", "Capital gains or losses present; ITR-1 is not permitted."
    if (getattr(profile, "business_income", 0.0) or 0.0) > 0:
        return "ITR-3", "Business or professional income present; ITR-3 or ITR-4 required."
    if (getattr(profile, "residential_status", "resident") or "resident") != "resident":
        return "ITR-2", "Non-resident / RNOR status requires ITR-2 rather than ITR-1."
    gross_income = (
        float(profile.gross_salary or 0.0)
        + float(profile.other_income or 0.0)
        + float(getattr(profile, "interest_income", 0.0) or 0.0)
        + float(getattr(profile, "dividend_income", 0.0) or 0.0)
        + float(getattr(profile, "house_property_income", 0.0) or 0.0)
    )
    if gross_income > 5_000_000:
        return "ITR-2", "Total income exceeds ₹50 Lakh limit for ITR-1 (Sahaj)."
    return "ITR-1", "Eligible for ITR-1 (Sahaj) for salaried/interest income up to ₹50 Lakh."


def compute_workflow_state(db: Session, user_id: int, assessment_year: str | None = None) -> dict[str, Any]:
    ay = assessment_year or current_assessment_year()
    profile = db.query(TaxProfile).filter(TaxProfile.user_id == user_id).first()
    documents = (
        db.query(Document)
        .filter(Document.user_id == user_id)
        .order_by(Document.id.desc())
        .all()
    )
    form16_import = db.get(Form16Import, user_id)
    computation = (
        db.query(TaxComputation)
        .filter(TaxComputation.user_id == user_id, TaxComputation.assessment_year == ay)
        .order_by(TaxComputation.id.desc())
        .first()
    )
    filing = (
        db.query(Filing)
        .filter(Filing.user_id == user_id, Filing.assessment_year == ay)
        .first()
    )
    bank_accounts = db.query(BankAccount).filter(BankAccount.user_id == user_id).all()
    live_payment = find_filing_payment(db, user_id, ay)

    # Check any non-live / simulated payment in test mode so UI can inform clearly
    test_payment = (
        db.query(Payment)
        .join(PaymentOrder)
        .filter(
            Payment.user_id == user_id,
            Payment.status.in_(["success", "simulated"]),
            PaymentOrder.assessment_year == ay,
        )
        .order_by(Payment.id.desc())
        .first()
    )

    try:
        fy = get_tax_rules(ay)["financial_year"]
    except Exception:
        fy = f"{int(ay[:4]) - 1}-{int(ay[:4]) % 100:02d}"

    pan_str = (profile.pan or "").strip().upper() if profile and profile.pan else ""
    pan_valid = bool(PAN_REGEX.match(pan_str))
    pan_status = getattr(profile, "pan_verification_status", "not_verified") if profile else "not_verified"
    has_pan_step = bool(profile and pan_valid)

    has_financial_data = bool(
        profile
        and (
            float(profile.gross_salary or 0.0) > 0
            or float(profile.other_income or 0.0) > 0
            or float(getattr(profile, "interest_income", 0.0) or 0.0) > 0
            or float(getattr(profile, "dividend_income", 0.0) or 0.0) > 0
            or float(profile.tds_deducted or 0.0) > 0
            or len(documents) > 0
        )
    )
    has_upload_step = len(documents) > 0 or bool(form16_import) or has_financial_data

    itr_type, itr_reason = recommend_itr_form(profile)
    review_confirmed = bool(profile and getattr(profile, "review_confirmed", False))
    has_review_step = bool(has_pan_step and has_financial_data and review_confirmed)

    data_version = int(getattr(profile, "data_version", 1) or 1) if profile else 1
    comp_stale = bool(
        computation
        and (
            getattr(computation, "is_stale", False)
            or getattr(computation, "profile_version", 1) != data_version
        )
    )
    selected_regime = (
        (profile.selected_regime if profile else None)
        or (computation.selected_regime if computation else None)
    )
    has_compare_step = bool(computation and not comp_stale and selected_regime in ("old", "new"))

    has_checkout_step = live_payment is not None
    filing_status = filing.status if filing else FilingStatus.DRAFT.value
    has_export_step = filing_status in {
        FilingStatus.EXPORTED.value,
        FilingStatus.SUBMITTED.value,
        FilingStatus.EVERIFY_PENDING.value,
        FilingStatus.VERIFIED.value,
        FilingStatus.PROCESSING.value,
        FilingStatus.PROCESSED.value,
    } or bool(filing and filing.user_reported_ack)

    blockers: list[str] = []
    if not pan_valid:
        blockers.append("Valid 10-character PAN is required in Step 1 (Verify PAN) or Step 3 (Review).")
    if not has_financial_data:
        blockers.append("Upload Form 16 or enter income figures in Review Return.")
    if itr_type != "ITR-1":
        blockers.append(itr_reason)
    if profile and not review_confirmed:
        blockers.append("Confirm your figures on Review Return before final filing.")
    if computation and comp_stale:
        blockers.append("Financial details changed after your last computation; recalculate on Compare Regimes.")
    if not selected_regime:
        blockers.append("Select Old or New tax regime on Compare Regimes.")
    if not live_payment:
        blockers.append(f"Live filing-plan payment is required before ITR-1 JSON export or submission for AY {ay}.")

    steps = [
        {
            "key": "verify_pan",
            "label": "Verify PAN",
            "href": "/verify-pan",
            "status": "completed" if has_pan_step else "pending",
            "completed": has_pan_step,
            "needs_attention": False,
            "summary": f"PAN {pan_str}" if has_pan_step else "Enter PAN & DOB",
            "verification_status": pan_status,
            "requires_review": False,
        },
        {
            "key": "upload",
            "label": "Upload Form 16",
            "href": "/upload",
            "status": "completed" if has_upload_step else "pending",
            "completed": has_upload_step,
            "needs_attention": False,
            "summary": f"{len(documents)} file(s)" if documents else ("Manual figures" if has_financial_data else "Pending PDF"),
            "documents_count": len(documents),
            "requires_review": False,
        },
        {
            "key": "review",
            "label": "Review Return",
            "href": "/review",
            "status": "completed" if has_review_step else ("needs_review" if has_financial_data else "pending"),
            "completed": has_review_step,
            "needs_attention": bool(has_financial_data and not review_confirmed),
            "summary": "Confirmed" if review_confirmed else ("Verify figures" if has_financial_data else "Awaiting income"),
            "confirmed": review_confirmed,
            "requires_review": bool(has_financial_data and not review_confirmed),
        },
        {
            "key": "compare",
            "label": "Compare Regimes",
            "href": "/compare",
            "status": "needs_review" if comp_stale else ("completed" if has_compare_step else "pending"),
            "completed": has_compare_step,
            "needs_attention": comp_stale,
            "summary": "Stale — recalc" if comp_stale else (f"{selected_regime.upper()} selected" if selected_regime else "Pick Old/New"),
            "selected_regime": selected_regime,
            "is_stale": comp_stale,
            "requires_review": comp_stale,
        },
        {
            "key": "checkout",
            "label": "Checkout & Plan",
            "href": "/select-plan",
            "status": "completed" if has_checkout_step else "pending",
            "completed": has_checkout_step,
            "needs_attention": False,
            "summary": "Paid & unlocked" if has_checkout_step else ("Test payment only" if test_payment else "Select plan"),
            "payment_txnid": live_payment.txnid if live_payment else None,
            "test_payment_txnid": test_payment.txnid if test_payment else None,
            "requires_review": False,
        },
        {
            "key": "export",
            "label": "File & Export",
            "href": "/export",
            "status": "completed" if has_export_step else ("pending" if blockers else "completed"),
            "completed": has_export_step,
            "needs_attention": bool(comp_stale and not has_export_step),
            "summary": filing_status.replace("_", " ").title(),
            "filing_status": filing_status,
            "ack_number": filing.ack_number if filing else None,
            "user_reported_ack": filing.user_reported_ack if filing else None,
            "requires_review": bool(comp_stale and not has_export_step),
        },
    ]

    checks = [
        {
            "label": "PAN & Taxpayer Identity",
            "passed": has_pan_step,
            "detail": f"PAN {pan_str} ({pan_status.replace('_', ' ')})" if has_pan_step else "PAN required in Step 1 or Review.",
        },
        {
            "label": "Income & Return Eligibility",
            "passed": has_financial_data and itr_type == "ITR-1",
            "detail": f"{itr_type}: {itr_reason}",
        },
        {
            "label": "Return Review Confirmation",
            "passed": review_confirmed,
            "detail": "Figures confirmed by taxpayer." if review_confirmed else "Click Confirm Return Details on Review.",
        },
        {
            "label": "Regime Computation Fresh",
            "passed": has_compare_step,
            "detail": f"{selected_regime.upper()} regime computed." if has_compare_step else "Select & confirm regime on Compare.",
        },
        {
            "label": "Live Filing Plan Entitlement",
            "passed": has_checkout_step,
            "detail": f"Verified PayU Txn {live_payment.txnid}" if live_payment else "Requires live verified filing payment.",
        },
        {
            "label": "Refund Bank Account Linked",
            "passed": len(bank_accounts) > 0,
            "detail": f"{len(bank_accounts)} account(s) linked." if bank_accounts else "Recommended before final ITD submission.",
        },
    ]

    return {
        "assessment_year": ay,
        "financial_year": fy,
        "recommended_itr_form": itr_type,
        "itr_form_reason": itr_reason,
        "pan": pan_str or None,
        "pan_verified": bool(profile and getattr(profile, "pan_verified", False)),
        "pan_verification_status": pan_status,
        "documents_count": len(documents),
        "has_financial_data": has_financial_data,
        "review_confirmed": review_confirmed,
        "computation_stale": comp_stale,
        "selected_regime": selected_regime,
        "recommended_regime": computation.recommended_regime if computation else None,
        "payment_verified": has_checkout_step,
        "payment_txnid": live_payment.txnid if live_payment else None,
        "test_payment_txnid": test_payment.txnid if test_payment and not live_payment else None,
        "selected_plan_id": live_payment.order.plan_id if live_payment and live_payment.order else None,
        "filing_status": filing_status,
        "ack_number": filing.ack_number if filing else None,
        "user_reported_ack": filing.user_reported_ack if filing else None,
        "bank_accounts_count": len(bank_accounts),
        "ready": len(blockers) == 0,
        "ready_for_export_and_filing": len(blockers) == 0,
        "checks": checks,
        "blockers": blockers,
        "steps": steps,
    }
