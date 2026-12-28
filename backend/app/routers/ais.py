"""
Annual Information Statement (AIS / TIS / Form 26AS) Import & Reconciliation Router.
Parses user-uploaded official AIS JSON, CSV, or PDF statements, stores records per user,
compares them against the active TaxProfile draft, and applies only user-confirmed additions.
Never scrapes government portals or generates synthetic transactions.
"""

import csv
import io
from typing import Literal, Optional
from fastapi import APIRouter, Depends, File, Form, HTTPException, Query, Response, UploadFile
from pydantic import BaseModel
from sqlalchemy.orm import Session

from app.core.assessment_year import current_assessment_year, validate_assessment_year
from app.core.audit import record_audit
from app.database import get_db
from app.main_limiter import rate_limit_dep
from app.models.ais_record import AisRecord
from app.models.tax_computation import TaxComputation
from app.models.tax_profile import TaxProfile
from app.models.user import User
from app.parsing.tax_documents import parse_ais_payload
from app.routers.auth import get_current_user

router = APIRouter(prefix="/api/ais", tags=["AIS Reconciliation"])
MAX_AIS_BYTES = 10 * 1024 * 1024


class AisApplyRequest(BaseModel):
    assessment_year: str
    record_ids: list[int]
    action: Literal["apply", "ignore"] = "apply"


def _compute_reconciliation(records: list[AisRecord], profile: TaxProfile | None) -> dict:
    summary_by_cat: dict[str, dict] = {}
    issues: list[dict] = []

    salary_ais = 0.0
    interest_ais = 0.0
    dividend_ais = 0.0
    cg_ais = 0.0
    tds_ais = 0.0

    for rec in records:
        cat = summary_by_cat.setdefault(
            rec.category,
            {"category": rec.category, "count": 0, "reported_total": 0.0, "tds_total": 0.0},
        )
        cat["count"] += 1
        cat["reported_total"] += float(rec.reported_amount or 0.0)
        cat["tds_total"] += float(rec.tds_amount or 0.0)

        if rec.category == "salary":
            salary_ais += float(rec.reported_amount or 0.0)
        elif rec.category == "interest":
            interest_ais += float(rec.reported_amount or 0.0)
        elif rec.category == "dividend":
            dividend_ais += float(rec.reported_amount or 0.0)
        elif rec.category == "capital_gains":
            cg_ais += float(rec.reported_amount or 0.0)
        tds_ais += float(rec.tds_amount or 0.0)

    if profile:
        if salary_ais > 0 and abs(salary_ais - float(profile.gross_salary or 0.0)) > 1000:
            issues.append({
                "type": "salary_mismatch",
                "category": "salary",
                "message": f"AIS salary (₹{salary_ais:,.0f}) differs from draft salary (₹{float(profile.gross_salary or 0):,.0f}).",
                "ais_amount": salary_ais,
                "draft_amount": float(profile.gross_salary or 0.0),
            })
        draft_interest = float(getattr(profile, "interest_income", 0.0) or 0.0) + float(profile.other_income or 0.0)
        if interest_ais > 0 and interest_ais > draft_interest + 100:
            issues.append({
                "type": "missing_interest",
                "category": "interest",
                "message": f"AIS reports ₹{interest_ais:,.0f} interest income vs ₹{draft_interest:,.0f} in your draft.",
                "ais_amount": interest_ais,
                "draft_amount": draft_interest,
            })
        draft_div = float(getattr(profile, "dividend_income", 0.0) or 0.0)
        if dividend_ais > 0 and dividend_ais > draft_div + 50:
            issues.append({
                "type": "missing_dividend",
                "category": "dividend",
                "message": f"AIS reports ₹{dividend_ais:,.0f} dividend income not yet included in your draft.",
                "ais_amount": dividend_ais,
                "draft_amount": draft_div,
            })
        if cg_ais > 0 and float(profile.capital_gains or 0.0) == 0:
            issues.append({
                "type": "capital_gains_detected",
                "category": "capital_gains",
                "message": f"AIS contains ₹{cg_ais:,.0f} in securities/capital transactions. ITR-2 may be required; verify net gain/loss vs gross proceeds.",
                "ais_amount": cg_ais,
                "draft_amount": 0.0,
            })
        if tds_ais > 0 and abs(tds_ais - float(profile.tds_deducted or 0.0)) > 500:
            issues.append({
                "type": "tds_mismatch",
                "category": "tds_tcs",
                "message": f"AIS total TDS/TCS (₹{tds_ais:,.0f}) differs from draft TDS (₹{float(profile.tds_deducted or 0):,.0f}).",
                "ais_amount": tds_ais,
                "draft_amount": float(profile.tds_deducted or 0.0),
            })

    # Detect potential duplicate descriptions & reported amounts
    seen: dict[tuple[str, float], int] = {}
    for rec in records:
        sig = (rec.description.strip().lower(), round(float(rec.reported_amount or 0.0), 2))
        seen[sig] = seen.get(sig, 0) + 1
    dup_count = sum(c - 1 for c in seen.values() if c > 1)
    if dup_count > 0:
        issues.append({
            "type": "possible_duplicate",
            "category": "other",
            "message": f"Detected {dup_count} potentially duplicate transaction row(s) with identical descriptions and amounts.",
            "ais_amount": 0.0,
            "draft_amount": 0.0,
        })

    return {
        "categories": list(summary_by_cat.values()),
        "totals": {
            "salary": salary_ais,
            "interest": interest_ais,
            "dividend": dividend_ais,
            "capital_gains": cg_ais,
            "tds_tcs": tds_ais,
        },
        "issues": issues,
    }


@router.post("/import", dependencies=[Depends(rate_limit_dep(20, 60))])
async def import_ais_document(
    file: UploadFile = File(...),
    source_type: str = Form("ais_json"),
    assessment_year: Optional[str] = Form(None),
    password: Optional[str] = Form(None),
    replace_existing: bool = Form(True),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    filename = file.filename or "ais.json"
    ay = current_assessment_year()
    if assessment_year:
        try:
            ay = validate_assessment_year(assessment_year)
        except ValueError as exc:
            raise HTTPException(status_code=422, detail=str(exc)) from exc

    raw = await file.read(MAX_AIS_BYTES + 1)
    if len(raw) > MAX_AIS_BYTES:
        raise HTTPException(status_code=413, detail="AIS/TIS file exceeds 10 MB limit.")

    try:
        parsed_items = parse_ais_payload(raw, filename, password=password)
    except ValueError as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc
    except Exception as exc:
        raise HTTPException(status_code=422, detail="Could not parse AIS/TIS file structure.") from exc

    if not parsed_items:
        raise HTTPException(
            status_code=422,
            detail="No recognizable AIS/TIS/26AS financial line items were found in this file.",
        )

    if replace_existing:
        db.query(AisRecord).filter(
            AisRecord.user_id == current_user.id,
            AisRecord.assessment_year == ay,
        ).delete(synchronize_session=False)

    created_records: list[AisRecord] = []
    for item in parsed_items:
        rec = AisRecord(
            user_id=current_user.id,
            assessment_year=ay,
            source_type=source_type[:30],
            category=item["category"],
            description=item["description"],
            source_name=item.get("source_name"),
            reported_amount=item["reported_amount"],
            processed_amount=item["processed_amount"],
            tds_amount=item["tds_amount"],
            transaction_date=item.get("transaction_date"),
            reconciliation_status="unreviewed",
            raw_json=item.get("raw_json"),
        )
        db.add(rec)
        created_records.append(rec)

    db.commit()
    profile = db.query(TaxProfile).filter(TaxProfile.user_id == current_user.id).first()
    reconciliation = _compute_reconciliation(created_records, profile)

    return {
        "message": f"Imported {len(created_records)} AIS/TIS transaction item(s) for AY {ay}.",
        "imported_count": len(created_records),
        "assessment_year": ay,
        "reconciliation": reconciliation,
    }


@router.get("")
def list_ais_records(
    assessment_year: Optional[str] = Query(None),
    category: Optional[str] = Query(None),
    search: Optional[str] = Query(None),
    limit: Optional[int] = Query(None, ge=1, le=500),
    offset: int = Query(0, ge=0),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    ay = validate_assessment_year(assessment_year) if assessment_year else current_assessment_year()
    all_records = (
        db.query(AisRecord)
        .filter(AisRecord.user_id == current_user.id, AisRecord.assessment_year == ay)
        .order_by(AisRecord.id.asc())
        .all()
    )
    filtered = all_records
    if category and category != "all":
        filtered = [r for r in filtered if r.category == category]
    if search and search.strip():
        q = search.strip().lower()
        filtered = [
            r
            for r in filtered
            if q in r.description.lower() or (r.source_name and q in r.source_name.lower())
        ]

    total_count = len(filtered)
    paginated = filtered[offset : offset + limit] if limit is not None else filtered[offset:]

    profile = db.query(TaxProfile).filter(TaxProfile.user_id == current_user.id).first()
    reconciliation = _compute_reconciliation(all_records, profile)

    return {
        "assessment_year": ay,
        "total_count": total_count,
        "records": [
            {
                "id": r.id,
                "category": r.category,
                "source_type": r.source_type,
                "description": r.description,
                "source_name": r.source_name,
                "reported_amount": r.reported_amount,
                "processed_amount": r.processed_amount,
                "tds_amount": r.tds_amount,
                "transaction_date": r.transaction_date,
                "reconciliation_status": r.reconciliation_status,
            }
            for r in paginated
        ],
        "reconciliation": reconciliation,
    }


@router.post("/apply", dependencies=[Depends(rate_limit_dep(30, 60))])
def apply_ais_records_to_draft(
    payload: AisApplyRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Applies explicitly user-confirmed AIS items (e.g. missing interest/dividend/TDS) into TaxProfile."""
    ay = validate_assessment_year(payload.assessment_year)
    if not payload.record_ids:
        raise HTTPException(status_code=422, detail="Select at least one AIS record.")

    records = (
        db.query(AisRecord)
        .filter(
            AisRecord.user_id == current_user.id,
            AisRecord.assessment_year == ay,
            AisRecord.id.in_(payload.record_ids),
        )
        .all()
    )
    if not records:
        raise HTTPException(status_code=404, detail="Matching AIS records not found.")

    if payload.action == "ignore":
        for rec in records:
            rec.reconciliation_status = "ignored"
        record_audit(
            db,
            user_id=current_user.id,
            action="ais.ignore",
            resource="ais",
            detail=f"ay={ay} count={len(records)}",
        )
        db.commit()
        return {"message": f"Marked {len(records)} item(s) as ignored."}

    profile = db.query(TaxProfile).filter(TaxProfile.user_id == current_user.id).first()
    if not profile:
        profile = TaxProfile(user_id=current_user.id, assessment_year=ay)
        db.add(profile)

    applied_interest = 0.0
    applied_dividend = 0.0
    applied_tds = 0.0
    for rec in records:
        if rec.reconciliation_status == "confirmed":
            continue
        amt = float(rec.processed_amount or rec.reported_amount or 0.0)
        if rec.category == "interest":
            applied_interest += amt
        elif rec.category == "dividend":
            applied_dividend += amt
        applied_tds += float(rec.tds_amount or 0.0)
        rec.reconciliation_status = "confirmed"

    if applied_interest > 0:
        profile.interest_income = float(getattr(profile, "interest_income", 0.0) or 0.0) + applied_interest
    if applied_dividend > 0:
        profile.dividend_income = float(getattr(profile, "dividend_income", 0.0) or 0.0) + applied_dividend
    if applied_tds > 0:
        profile.tds_deducted = float(profile.tds_deducted or 0.0) + applied_tds

    profile.review_confirmed = False
    profile.data_version = (getattr(profile, "data_version", 1) or 1) + 1
    record_audit(
        db,
        user_id=current_user.id,
        action="ais.apply",
        resource="ais",
        detail=f"ay={ay} count={len(records)} interest={applied_interest:.0f} dividend={applied_dividend:.0f} tds={applied_tds:.0f}",
    )
    db.query(TaxComputation).filter(TaxComputation.user_id == current_user.id).update(
        {"is_stale": True}, synchronize_session=False
    )
    db.commit()

    return {
        "message": f"Applied {len(records)} confirmed AIS item(s) to your draft.",
        "added_interest": applied_interest,
        "added_dividend": applied_dividend,
        "added_tds": applied_tds,
    }


@router.get("/report")
def download_ais_reconciliation_csv(
    assessment_year: Optional[str] = Query(None),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    ay = validate_assessment_year(assessment_year) if assessment_year else current_assessment_year()
    records = (
        db.query(AisRecord)
        .filter(AisRecord.user_id == current_user.id, AisRecord.assessment_year == ay)
        .order_by(AisRecord.id.asc())
        .all()
    )
    buf = io.StringIO()
    writer = csv.writer(buf)
    writer.writerow(["ID", "Assessment Year", "Category", "Description", "Source", "Reported INR", "Processed INR", "TDS INR", "Date", "Status"])
    for r in records:
        writer.writerow([
            r.id, r.assessment_year, r.category, r.description, r.source_name or "",
            r.reported_amount, r.processed_amount, r.tds_amount, r.transaction_date or "", r.reconciliation_status,
        ])
    return Response(
        content=buf.getvalue(),
        media_type="text/csv",
        headers={"Content-Disposition": f'attachment; filename="TAXVA_AIS_Reconciliation_AY_{ay}.csv"'},
    )
