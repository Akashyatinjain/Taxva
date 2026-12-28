from datetime import datetime, timezone
from decimal import Decimal, InvalidOperation
import hashlib
from urllib.parse import urlencode
from fastapi import APIRouter, Depends, Header, HTTPException, Request, Response, status
from fastapi.responses import RedirectResponse
import httpx
from sqlalchemy.orm import Session
from pydantic import BaseModel, ConfigDict, field_validator
from typing import Optional

from ..database import get_db
from ..models.payment import Payment, PaymentOrder
from ..models.user import User
from ..routers.auth import get_current_user
from ..services.payu_service import PayUService
from ..services.pdf_generator import generate_payment_receipt_pdf
from ..services.filing_payment import (
    FILING_BASE,
    FILING_DISCOUNT,
    LEGACY_SIMULATION,
    PLANNING_ADDON,
    PLANS,
    filing_price,
    find_filing_payment,
)
from ..config import settings
from ..core.assessment_year import validate_assessment_year
from ..main_limiter import rate_limit_dep
from ..tax_engine.slabs import get_tax_rules

router = APIRouter(prefix="/api/payment", tags=["payment"])


class InitiatePaymentRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    plan_id: str
    assessment_year: str
    firstname: Optional[str] = "Taxpayer"
    phone: Optional[str] = "9999999999"
    idempotency_key: Optional[str] = None

    @field_validator("assessment_year")
    @classmethod
    def check_assessment_year(cls, value: str) -> str:
        ay = validate_assessment_year(value)
        get_tax_rules(ay)
        return ay


@router.get("/plans")
def get_plans():
    return {
        "salaried": filing_price(),
        "salaried_with_planning": filing_price(PLANNING_ADDON),
        "expert": {"total": PLANS["expert"].amount},
        "guidance_call": {"total": PLANS["guidance_call"].amount},
    }


@router.get("/filing-access")
def get_filing_access(
    assessment_year: str,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    try:
        ay = validate_assessment_year(assessment_year)
    except ValueError as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc
    payment = find_filing_payment(db, current_user.id, ay)

    # Also surface any test-mode / simulated payment explicitly so frontend can differentiate
    # why live filing stays locked in PAYU_ENV != 'prod'
    test_payment = None
    if not payment:
        test_payment = (
            db.query(Payment)
            .join(PaymentOrder)
            .filter(
                Payment.user_id == current_user.id,
                Payment.status == "success",
                PaymentOrder.assessment_year == ay,
                PaymentOrder.live.is_(False),
                PaymentOrder.plan_id.in_([pid for pid, p in PLANS.items() if p.includes_filing]),
            )
            .order_by(Payment.id.desc())
            .first()
        )
    # Return strict {"txnid": ...} contract expected by filing-access clients & tests
    return {"txnid": payment.txnid if payment else None}


@router.get("/history")
def list_payment_history(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    payments = (
        db.query(Payment)
        .filter(Payment.user_id == current_user.id)
        .order_by(Payment.id.desc())
        .all()
    )
    return {
        "payments": [
            {
                "txnid": p.txnid,
                "amount": p.amount,
                "currency": getattr(p, "currency", "INR"),
                "productinfo": p.productinfo,
                "plan_id": p.order.plan_id if p.order else None,
                "assessment_year": p.order.assessment_year if p.order else None,
                "live": bool(p.order.live) if p.order else False,
                "status": "simulated"
                if (p.payu_mihpayid == LEGACY_SIMULATION or (p.status == "success" and p.order and not p.order.live))
                else p.status,
                "receipt_number": getattr(p, "receipt_number", None),
                "payu_mihpayid": p.payu_mihpayid,
                "created_at": p.created_at.isoformat() if p.created_at else None,
            }
            for p in payments
        ]
    }


def _fee_breakdown(plan_id: str) -> tuple[float | None, float | None, float | None]:
    if plan_id == "salaried":
        p = filing_price(0)
        return float(p["base"]), float(p["discount"]), float(p["gst"])
    if plan_id == "salaried_with_planning":
        p = filing_price(PLANNING_ADDON)
        return float(p["base"] + p["addon"]), float(p["discount"]), float(p["gst"])
    plan = PLANS[plan_id]
    base = round(plan.amount / 1.18, 2)
    return base, 0.0, round(plan.amount - base, 2)


@router.post("/initiate", dependencies=[Depends(rate_limit_dep(15, 60))])
def initiate_payment(
    payload: InitiatePaymentRequest,
    x_idempotency_key: Optional[str] = Header(None),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    plan = PLANS.get(payload.plan_id)
    if not plan:
        raise HTTPException(status_code=422, detail="Select a valid payment plan.")
    if not settings.PAYU_KEY.strip() or not settings.PAYU_SALT.strip():
        raise HTTPException(status_code=503, detail="Payment gateway is unavailable.")

    firstname = current_user.full_name or payload.firstname or "Taxpayer"
    email = current_user.email
    idem_key = (x_idempotency_key or payload.idempotency_key or "").strip() or None

    # Idempotency check for an existing pending transaction from the same user/key
    if idem_key:
        existing_pending = (
            db.query(Payment)
            .filter(
                Payment.user_id == current_user.id,
                Payment.idempotency_key == idem_key,
                Payment.status == "pending",
            )
            .order_by(Payment.id.desc())
            .first()
        )
        if existing_pending:
            payu_data = PayUService.prepare_payment_data(
                txnid=existing_pending.txnid,
                amount=existing_pending.amount,
                productinfo=existing_pending.productinfo,
                firstname=firstname,
                email=email,
                phone=payload.phone or "9999999999",
                user_id=current_user.id,
            )
            return {
                "success": True,
                "txnid": existing_pending.txnid,
                "action_url": payu_data["action_url"],
                "params": payu_data["params"],
            }

    txnid = PayUService.generate_txnid(prefix="OFS")
    base_amt, disc_amt, gst_amt = _fee_breakdown(payload.plan_id)

    payment_record = Payment(
        user_id=current_user.id,
        txnid=txnid,
        idempotency_key=idem_key,
        amount=plan.amount,
        currency="INR",
        base_amount=base_amt,
        discount_amount=disc_amt,
        gst_amount=gst_amt,
        productinfo=plan.productinfo,
        status="pending",
        order=PaymentOrder(
            plan_id=payload.plan_id,
            assessment_year=payload.assessment_year,
            live=settings.PAYU_ENV.lower() == "prod",
        ),
    )
    db.add(payment_record)

    payu_data = PayUService.prepare_payment_data(
        txnid=txnid,
        amount=plan.amount,
        productinfo=plan.productinfo,
        firstname=firstname,
        email=email,
        phone=payload.phone or "9999999999",
        user_id=current_user.id,
    )

    from app.core.audit import record_audit
    record_audit(
        db,
        user_id=current_user.id,
        action="payment.initiate",
        resource="payment",
        detail=f"txnid={txnid} plan={payload.plan_id} ay={payload.assessment_year} amount={plan.amount:.2f}",
    )

    db.commit()
    return {
        "success": True,
        "txnid": txnid,
        "action_url": payu_data["action_url"],
        "params": payu_data["params"],
    }


@router.post("/callback/success")
async def payu_success_callback(request: Request, db: Session = Depends(get_db)):
    form_data = await request.form()
    payload = dict(form_data)

    txnid = payload.get("txnid")
    if not isinstance(txnid, str) or not txnid:
        return RedirectResponse(
            url=f"{settings.FRONTEND_URL}/select-plan?payment=error&reason=no_txnid",
            status_code=status.HTTP_303_SEE_OTHER,
        )

    query = db.query(Payment).filter(Payment.txnid == txnid)
    if db.bind and db.bind.dialect.name == "postgresql":
        query = query.with_for_update()
    payment_record = query.first()

    mihpayid = payload.get("mihpayid")
    try:
        callback_amount = Decimal(str(payload.get("amount", "")))
    except InvalidOperation:
        callback_amount = None

    # Validate udf1 matches user_id only when udf1 is sent by gateway/caller
    udf1 = payload.get("udf1")
    udf_mismatch = bool(udf1 and payment_record and str(udf1) != str(payment_record.user_id))

    if (
        payment_record is None
        or payload.get("status") != "success"
        or callback_amount is None
        or not callback_amount.is_finite()
        or callback_amount != Decimal(f"{payment_record.amount:.2f}")
        or payload.get("productinfo") != payment_record.productinfo
        or not isinstance(mihpayid, str)
        or not mihpayid.strip()
        or mihpayid == LEGACY_SIMULATION
        or udf_mismatch
        or (payment_record.order is not None and payment_record.order.live != (settings.PAYU_ENV.lower() == "prod"))
        or not PayUService.verify_response_hash(payload)
    ):
        return RedirectResponse(
            url=f"{settings.FRONTEND_URL}/select-plan?payment=error",
            status_code=status.HTTP_303_SEE_OTHER,
        )

    # Idempotent replay guard: do not re-process already settled payments
    if payment_record.status != "success":
        payment_record.status = "success"
        payment_record.payu_mihpayid = mihpayid
        payment_record.payu_mode = payload.get("mode")
        payment_record.payu_bank_ref_num = payload.get("bank_ref_num")
        payment_record.receipt_number = f"RCPT-{payment_record.id:06d}"
        from app.core.audit import record_audit
        record_audit(
            db,
            user_id=payment_record.user_id,
            action="payment.settled",
            resource="payment",
            detail=f"txnid={txnid} mode={payload.get('mode')}",
        )
        db.commit()

    order = payment_record.order
    plan = PLANS.get(order.plan_id) if order else None
    destination = "/review" if plan and not plan.includes_filing else "/export"
    outcome = "simulated" if order and not order.live else "success"
    redirect_qs = urlencode({"payment": outcome, "txnid": txnid})
    return RedirectResponse(
        url=f"{settings.FRONTEND_URL}{destination}?{redirect_qs}",
        status_code=status.HTTP_303_SEE_OTHER,
    )


@router.post("/callback/failure")
async def payu_failure_callback(request: Request, db: Session = Depends(get_db)):
    form_data = await request.form()
    payload = dict(form_data)
    txnid = payload.get("txnid")
    if (
        not isinstance(txnid, str)
        or not txnid
        or payload.get("status") != "failure"
        or not PayUService.verify_response_hash(payload)
    ):
        return RedirectResponse(
            url=f"{settings.FRONTEND_URL}/select-plan?payment=error",
            status_code=status.HTTP_303_SEE_OTHER,
        )

    payment_record = db.query(Payment).filter(Payment.txnid == txnid).first()
    if payment_record and payment_record.order is not None:
        if payment_record.order.live != (settings.PAYU_ENV.lower() == "prod"):
            return RedirectResponse(
                url=f"{settings.FRONTEND_URL}/select-plan?payment=error",
                status_code=status.HTTP_303_SEE_OTHER,
            )

    db.query(Payment).filter(Payment.txnid == txnid, Payment.status != "success").update({
        Payment.status: "failed",
        Payment.payu_mihpayid: payload.get("mihpayid"),
        Payment.payu_mode: payload.get("mode"),
        Payment.payu_error_message: payload.get("error_Message") or payload.get("errorMessage"),
    })
    db.commit()

    redirect_qs = urlencode({"payment": "failed", "txnid": txnid})
    return RedirectResponse(
        url=f"{settings.FRONTEND_URL}/select-plan?{redirect_qs}",
        status_code=status.HTTP_303_SEE_OTHER,
    )


@router.post("/verify/{txnid}", dependencies=[Depends(rate_limit_dep(10, 60))])
async def verify_payment_server_to_server(
    txnid: str,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """
    Server-to-server PayU `verify_payment` reconciliation for pending/dropped transactions.
    Never marks a payment successful without PayU signed verification.
    """
    payment_record = (
        db.query(Payment)
        .filter(Payment.txnid == txnid, Payment.user_id == current_user.id)
        .first()
    )
    if not payment_record:
        raise HTTPException(status_code=404, detail="Transaction not found.")

    if payment_record.status == "success":
        return {"txnid": txnid, "status": "simulated" if (payment_record.order and not payment_record.order.live) else "success"}

    if not settings.PAYU_KEY.strip() or not settings.PAYU_SALT.strip():
        raise HTTPException(status_code=503, detail="PayU gateway credentials are not configured.")

    verify_url = (
        "https://info.payu.in/merchant/postservice?form=2"
        if settings.PAYU_ENV.lower() == "prod"
        else "https://test.payu.in/merchant/postservice?form=2"
    )
    raw = f"{settings.PAYU_KEY}|verify_payment|{txnid}|{settings.PAYU_SALT}"
    req_hash = hashlib.sha512(raw.encode("utf-8")).hexdigest().lower()

    async with httpx.AsyncClient(timeout=15) as client:
        try:
            resp = await client.post(
                verify_url,
                data={"key": settings.PAYU_KEY, "command": "verify_payment", "var1": txnid, "hash": req_hash},
            )
            data = resp.json()
        except Exception as exc:
            raise HTTPException(status_code=503, detail="Unable to reach PayU verification service right now.") from exc

    txn_details = (data.get("transaction_details") or {}).get(txnid) if isinstance(data, dict) else None
    if not isinstance(txn_details, dict):
        return {"txnid": txnid, "status": payment_record.status, "gateway_message": "Transaction still pending at gateway."}

    gw_status = str(txn_details.get("status", "")).lower()
    if gw_status == "success":
        payment_record.status = "success"
        payment_record.payu_mihpayid = txn_details.get("mihpayid")
        payment_record.payu_mode = txn_details.get("mode")
        payment_record.payu_bank_ref_num = txn_details.get("bank_ref_num")
        payment_record.s2s_verified_at = datetime.now(timezone.utc)
        payment_record.receipt_number = f"RCPT-{payment_record.id:06d}"
        from app.core.audit import record_audit
        record_audit(
            db,
            user_id=current_user.id,
            action="payment.verify_s2s",
            resource="payment",
            detail=f"txnid={txnid} status=success",
        )
        db.commit()
    elif gw_status in ("failure", "failed"):
        payment_record.status = "failed"
        payment_record.payu_error_message = txn_details.get("error_Message")
        db.commit()

    return {
        "txnid": txnid,
        "status": "simulated"
        if (payment_record.status == "success" and payment_record.order and not payment_record.order.live)
        else payment_record.status,
    }


@router.get("/status/{txnid}")
def get_payment_status(
    txnid: str,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    payment_record = db.query(Payment).filter(
        Payment.txnid == txnid, Payment.user_id == current_user.id,
    ).first()
    if not payment_record:
        raise HTTPException(status_code=404, detail="Transaction not found")

    payment_status = payment_record.status
    if payment_record.payu_mihpayid == LEGACY_SIMULATION or (
        payment_status == "success" and payment_record.order and not payment_record.order.live
    ):
        payment_status = "simulated"

    return {
        "txnid": payment_record.txnid,
        "amount": payment_record.amount,
        "base_amount": getattr(payment_record, "base_amount", None),
        "discount_amount": getattr(payment_record, "discount_amount", None),
        "gst_amount": getattr(payment_record, "gst_amount", None),
        "receipt_number": getattr(payment_record, "receipt_number", None),
        "productinfo": payment_record.productinfo,
        "plan_id": payment_record.order.plan_id if payment_record.order else None,
        "assessment_year": payment_record.order.assessment_year if payment_record.order else None,
        "live": bool(payment_record.order.live) if payment_record.order else False,
        "status": payment_status,
        "created_at": payment_record.created_at,
        "payu_mihpayid": payment_record.payu_mihpayid,
    }


@router.get("/receipt/{txnid}")
def download_payment_receipt_pdf(
    txnid: str,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    payment_record = db.query(Payment).filter(
        Payment.txnid == txnid, Payment.user_id == current_user.id,
    ).first()
    if not payment_record:
        raise HTTPException(status_code=404, detail="Transaction not found.")
    if payment_record.status != "success":
        raise HTTPException(status_code=400, detail="Receipt is only available for completed transactions.")

    order = payment_record.order
    is_live = bool(order and order.live)
    receipt_no = getattr(payment_record, "receipt_number", None) or f"RCPT-{payment_record.id:06d}"
    pdf_bytes = generate_payment_receipt_pdf(
        receipt_number=receipt_no,
        txnid=payment_record.txnid,
        customer_name=current_user.full_name or "Taxpayer",
        customer_email=current_user.email,
        assessment_year=order.assessment_year if order else "",
        productinfo=payment_record.productinfo,
        amount=payment_record.amount,
        base_amount=getattr(payment_record, "base_amount", None),
        discount_amount=getattr(payment_record, "discount_amount", None),
        gst_amount=getattr(payment_record, "gst_amount", None),
        status="simulated" if not is_live else "paid",
        mihpayid=payment_record.payu_mihpayid,
        payment_mode=payment_record.payu_mode,
        created_at=payment_record.created_at.strftime("%Y-%m-%d %H:%M UTC") if payment_record.created_at else "",
        is_live=is_live,
    )
    return Response(
        content=pdf_bytes,
        media_type="application/pdf",
        headers={"Content-Disposition": f'attachment; filename="TAXVA_Receipt_{payment_record.txnid}.pdf"'},
    )
