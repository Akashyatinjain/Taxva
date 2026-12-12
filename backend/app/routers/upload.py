from datetime import datetime, timezone
from decimal import Decimal
from hashlib import sha256
import json
import os
import tempfile
from typing import Optional
import uuid

from fastapi import APIRouter, Depends, File, Form, HTTPException, UploadFile
from fastapi.responses import FileResponse
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session
from starlette.concurrency import run_in_threadpool

from .. import models
from ..core.assessment_year import current_assessment_year, validate_assessment_year
from ..database import get_db
from ..main_limiter import rate_limit_dep
from ..models.tax_computation import TaxComputation
from ..models.tax_profile import TaxProfile
from ..parsing.form16 import extract_form16_data
from ..parsing.form16_employer import extract_employer_form16
from ..parsing.tax_documents import parse_supporting_pdf
from ..routers.auth import get_current_user as get_user

router = APIRouter()

MAX_BATCH_FILES = 5
MAX_PDF_BYTES = 8 * 1024 * 1024
SUPPORTED_DOC_TYPES = {"Form16", "Form26AS", "SalarySlip", "CapitalGains"}

_BACKEND_ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
PRIVATE_UPLOAD_ROOT = os.path.join(_BACKEND_ROOT, "uploads", "private")


def _safe_filename(raw_name: str | None) -> str:
    base = os.path.basename(raw_name or "document.pdf")
    cleaned = "".join(ch if (ch.isalnum() or ch in "._-") else "_" for ch in base)
    return cleaned[:120] or "document.pdf"


def _persist_private_file(user_id: int, raw_filename: str | None, content: bytes) -> str:
    user_dir = os.path.join(PRIVATE_UPLOAD_ROOT, str(user_id))
    os.makedirs(user_dir, exist_ok=True)
    safe_name = _safe_filename(raw_filename)
    stored_path = os.path.join(user_dir, f"{uuid.uuid4().hex}_{safe_name}")
    with open(stored_path, "wb") as f:
        f.write(content)
    return stored_path


def _mark_computations_stale(db: Session, user_id: int) -> None:
    db.query(TaxComputation).filter(TaxComputation.user_id == user_id).update(
        {"is_stale": True}, synchronize_session=False
    )


def _profile_snapshot(profile: TaxProfile) -> dict:
    return {
        "gross_salary": float(profile.gross_salary or 0.0),
        "deductions_80c": float(profile.deductions_80c or 0.0),
        "tds_deducted": float(profile.tds_deducted or 0.0),
        "employer_name": profile.employer_name or "",
        "pan": profile.pan or "",
    }


@router.get("/documents", dependencies=[Depends(rate_limit_dep(60, 60))])
def list_user_documents(
    db: Session = Depends(get_db),
    current_user: models.User = Depends(get_user),
):
    docs = (
        db.query(models.Document)
        .filter(models.Document.user_id == current_user.id)
        .order_by(models.Document.id.desc())
        .all()
    )
    return {
        "documents": [
            {
                "id": d.id,
                "filename": d.filename,
                "document_type": d.document_type,
                "assessment_year": d.assessment_year,
                "status": getattr(d, "status", "extracted"),
                "file_size": getattr(d, "file_size", 0) or 0,
                "gross_salary": float(d.gross_salary or 0.0),
                "deductions_80c": float(d.deductions_80c or 0.0),
                "tds_deducted": float(d.tds_deducted or 0.0),
                "salary_exemptions": float(getattr(d, "salary_exemptions", 0.0) or 0.0),
                "deductions_80d": float(getattr(d, "deductions_80d", 0.0) or 0.0),
                "employer_name": d.employer_name,
                "employer_tan": getattr(d, "employer_tan", None),
                "financial_year": getattr(d, "financial_year", None),
                "pan": d.pan,
                "confidence_score": float(getattr(d, "confidence_score", 0.0) or 0.0),
                "validation_warnings": json.loads(d.validation_warnings)
                if getattr(d, "validation_warnings", None)
                else [],
                "uploaded_at": d.uploaded_at.isoformat() if d.uploaded_at else None,
                "has_stored_file": bool(
                    getattr(d, "storage_path", None) and os.path.exists(d.storage_path)
                ),
            }
            for d in docs
        ]
    }


@router.get("/documents/{doc_id}/download")
def download_document(
    doc_id: int,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(get_user),
):
    doc = (
        db.query(models.Document)
        .filter(models.Document.id == doc_id, models.Document.user_id == current_user.id)
        .first()
    )
    if not doc:
        raise HTTPException(status_code=404, detail="Document not found.")
    storage_path = getattr(doc, "storage_path", None)
    if not storage_path or not os.path.exists(storage_path):
        raise HTTPException(status_code=404, detail="Stored document binary is unavailable.")
    return FileResponse(
        path=storage_path,
        filename=_safe_filename(doc.filename),
        media_type="application/pdf",
    )


@router.delete("/documents/{doc_id}")
def delete_document(
    doc_id: int,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(get_user),
):
    doc = (
        db.query(models.Document)
        .filter(models.Document.id == doc_id, models.Document.user_id == current_user.id)
        .first()
    )
    if not doc:
        raise HTTPException(status_code=404, detail="Document not found.")
    storage_path = getattr(doc, "storage_path", None)
    if storage_path and os.path.exists(storage_path):
        try:
            os.remove(storage_path)
        except OSError:
            pass
    db.delete(doc)
    db.commit()
    return {"message": "Document removed."}


@router.post("/form16", dependencies=[Depends(rate_limit_dep(20, 60))])
async def upload_form16(
    file: UploadFile = File(...),
    password: Optional[str] = Form(None),
    document_type: str = Form("Form16"),
    assessment_year: Optional[str] = Form(None),
    confirm_overwrite: bool = Form(False),
    db: Session = Depends(get_db),
    current_user: models.User = Depends(get_user),
):
    if not (file.filename or "").lower().endswith(".pdf"):
        raise HTTPException(status_code=400, detail="Only PDF files are allowed")

    normalized_doc_type = document_type if document_type in SUPPORTED_DOC_TYPES else "Form16"
    target_ay = current_assessment_year()
    if assessment_year:
        try:
            target_ay = validate_assessment_year(assessment_year)
        except ValueError as exc:
            raise HTTPException(status_code=422, detail=str(exc)) from exc

    tmp_path = None
    try:
        contents = await file.read(MAX_PDF_BYTES + 1)
        if len(contents) > MAX_PDF_BYTES:
            raise HTTPException(status_code=413, detail="The Form 16 PDF exceeds the 8 MB limit.")
        if not contents.startswith(b"%PDF-"):
            raise HTTPException(status_code=422, detail="The uploaded file is not a readable PDF.")

        digest = sha256(contents).hexdigest()
        duplicate = (
            db.query(models.Document)
            .filter(
                models.Document.user_id == current_user.id,
                models.Document.file_hash == digest,
            )
            .first()
        )
        if duplicate and not confirm_overwrite:
            raise HTTPException(
                status_code=409,
                detail=f"This file ('{duplicate.filename}') has already been uploaded in your active draft.",
            )

        suffix = os.path.splitext(file.filename or ".pdf")[1] or ".pdf"
        with tempfile.NamedTemporaryFile(delete=False, suffix=suffix) as tmp:
            tmp_path = tmp.name
            tmp.write(contents)

        # Transient password is kept strictly in memory during extraction and never persisted or logged.
        if normalized_doc_type == "Form16":
            if password:
                parsed_data = await run_in_threadpool(extract_form16_data, tmp_path, password)
            else:
                parsed_data = await run_in_threadpool(extract_form16_data, tmp_path)
        else:
            parsed_data = await run_in_threadpool(parse_supporting_pdf, tmp_path, normalized_doc_type, password)

        if not parsed_data:
            raise HTTPException(
                status_code=422,
                detail="Failed to parse PDF data. The file appears to be empty or corrupted.",
            )

        if parsed_data.get("error") in {"password_protected", "incorrect_password"}:
            raise HTTPException(
                status_code=400,
                detail=parsed_data.get(
                    "message",
                    "This Form 16 PDF is password-protected. Please upload an unencrypted PDF or provide the password.",
                ),
            )

        if parsed_data.get("error"):
            raise HTTPException(
                status_code=422,
                detail=parsed_data.get("message", "Failed to parse Form 16 document."),
            )

        # Store file securely in private per-user directory
        stored_path = _persist_private_file(current_user.id, file.filename, contents)

        extracted_pan = (parsed_data.get("pan") or "").strip().upper()
        warnings = list(parsed_data.get("validation_warnings") or [])

        doc_ay = (parsed_data.get("assessment_year") or "").strip()
        if doc_ay and doc_ay != target_ay:
            warnings.append(
                f"Document Assessment Year ({doc_ay}) differs from selected Assessment Year ({target_ay})."
            )

        profile = db.query(TaxProfile).filter(TaxProfile.user_id == current_user.id).first()
        if profile and profile.pan and extracted_pan and profile.pan.strip().upper() != extracted_pan:
            warnings.append(
                f"PAN on document ({extracted_pan[:2]}****{extracted_pan[-2:]}) differs from saved profile PAN."
            )

        # If taxpayer already explicitly confirmed Review details, require confirmation before overwriting
        if (
            profile
            and getattr(profile, "review_confirmed", False)
            and not confirm_overwrite
            and normalized_doc_type == "Form16"
        ):
            raise HTTPException(
                status_code=409,
                detail={
                    "message": "Your Review Return figures are already confirmed. Review extracted values before replacing.",
                    "requires_confirmation": True,
                    "existing": _profile_snapshot(profile),
                    "extracted": {
                        "gross_salary": float(parsed_data.get("gross_salary") or 0),
                        "deductions_80c": float(parsed_data.get("deductions_80c") or 0),
                        "tds_deducted": float(parsed_data.get("tds_deducted") or 0),
                        "employer_name": parsed_data.get("employer_name", ""),
                        "pan": extracted_pan,
                    },
                },
            )

        doc = models.Document(
            user_id=current_user.id,
            filename=_safe_filename(file.filename),
            document_type=normalized_doc_type,
            assessment_year=parsed_data.get("assessment_year") or target_ay,
            status="partial" if warnings else "extracted",
            file_hash=digest,
            storage_path=stored_path,
            file_size=len(contents),
            gross_salary=float(parsed_data.get("gross_salary") or 0),
            deductions_80c=float(parsed_data.get("deductions_80c") or 0),
            tds_deducted=float(parsed_data.get("tds_deducted") or 0),
            salary_exemptions=float(parsed_data.get("salary_exemptions") or 0),
            professional_tax=float(parsed_data.get("professional_tax") or 0),
            deductions_80d=float(parsed_data.get("deductions_80d") or 0),
            employer_name=parsed_data.get("employer_name", ""),
            employer_tan=parsed_data.get("employer_tan", ""),
            financial_year=parsed_data.get("financial_year", ""),
            pan=extracted_pan,
            confidence_score=float(parsed_data.get("confidence_score") or 0.0),
            extracted_json=json.dumps(parsed_data)[:4000],
            validation_warnings=json.dumps(warnings),
            is_encrypted=bool(password),
        )
        db.add(doc)

        if not profile:
            profile = TaxProfile(user_id=current_user.id, assessment_year=target_ay)
            db.add(profile)

        if normalized_doc_type == "Form16":
            profile.gross_salary = float(parsed_data.get("gross_salary") or 0)
            profile.deductions_80c = float(parsed_data.get("deductions_80c") or 0)
            profile.tds_deducted = float(parsed_data.get("tds_deducted") or 0)
            if parsed_data.get("salary_exemptions"):
                profile.salary_exemptions = float(parsed_data["salary_exemptions"])
            if parsed_data.get("professional_tax"):
                profile.professional_tax = float(parsed_data["professional_tax"])
            if parsed_data.get("deductions_80d"):
                profile.deductions_80d = float(parsed_data["deductions_80d"])
            if parsed_data.get("employer_name") and parsed_data.get("employer_name") != "Unknown":
                profile.employer_name = parsed_data.get("employer_name")
            if extracted_pan:
                profile.pan = extracted_pan
                if getattr(profile, "pan_verification_status", "not_verified") == "not_verified":
                    profile.pan_verification_status = "format_validated"
            profile.review_confirmed = False
            profile.data_version = (getattr(profile, "data_version", 1) or 1) + 1
            previous_import = db.get(models.Form16Import, current_user.id)
            if previous_import:
                db.delete(previous_import)
            _mark_computations_stale(db, current_user.id)
        elif normalized_doc_type == "CapitalGains":
            profile.capital_gains = float(parsed_data.get("capital_gains") or 0)
            profile.short_term_capital_gains = float(parsed_data.get("short_term_capital_gains") or 0)
            profile.long_term_capital_gains = float(parsed_data.get("long_term_capital_gains") or 0)
            profile.review_confirmed = False
            profile.data_version = (getattr(profile, "data_version", 1) or 1) + 1
            _mark_computations_stale(db, current_user.id)
        elif normalized_doc_type == "Form26AS" and parsed_data.get("tds_deducted"):
            # Do not overwrite Form 16 salary blindly; take higher verified TDS if missing
            if float(profile.tds_deducted or 0) == 0:
                profile.tds_deducted = float(parsed_data["tds_deducted"])
            profile.data_version = (getattr(profile, "data_version", 1) or 1) + 1
            _mark_computations_stale(db, current_user.id)

        try:
            db.commit()
        except IntegrityError:
            db.rollback()
            raise HTTPException(status_code=409, detail="Concurrent profile update detected; retry upload.")
        db.refresh(doc)

        parsed_response = dict(parsed_data)
        parsed_response["validation_warnings"] = warnings
        parsed_response["document_type"] = normalized_doc_type

        return {
            "message": f"{normalized_doc_type} uploaded and parsed successfully",
            "document_id": doc.id,
            "parsed_data": parsed_response,
            "warnings": warnings,
            "profile": _profile_snapshot(profile),
        }

    except HTTPException:
        raise
    except Exception as exc:
        raise HTTPException(status_code=500, detail="Unable to import the uploaded PDF.") from exc
    finally:
        if tmp_path and os.path.exists(tmp_path):
            try:
                os.remove(tmp_path)
            except Exception:
                pass


@router.post("/form16/batch", dependencies=[Depends(rate_limit_dep(12, 60))])
async def upload_form16_batch(
    files: list[UploadFile] = File(...),
    assessment_year: Optional[str] = Form(None),
    db: Session = Depends(get_db),
    current_user: models.User = Depends(get_user),
):
    if not 2 <= len(files) <= MAX_BATCH_FILES:
        raise HTTPException(status_code=400, detail=f"Choose between 2 and {MAX_BATCH_FILES} Form 16 PDFs.")

    year = current_assessment_year()
    if assessment_year:
        try:
            year = validate_assessment_year(assessment_year)
        except ValueError as exc:
            raise HTTPException(status_code=422, detail=str(exc)) from exc

    fingerprints = set()
    employers = {}
    pan = None
    salary_total = Decimal(0)
    tds_total = Decimal(0)
    raw_files_cache: list[tuple[str, str, bytes]] = []

    with tempfile.TemporaryDirectory(prefix="form16-batch-") as directory:
        for index, file in enumerate(files, start=1):
            if not (file.filename or "").lower().endswith(".pdf"):
                raise HTTPException(status_code=400, detail=f"File {index} must be a PDF.")

            content = await file.read(MAX_PDF_BYTES + 1)
            if len(content) > MAX_PDF_BYTES:
                raise HTTPException(status_code=413, detail=f"File {index} exceeds the 8 MB limit.")
            if not content.startswith(b"%PDF-"):
                raise HTTPException(status_code=400, detail=f"File {index} is not a readable PDF.")
            digest = sha256(content).hexdigest()
            if digest in fingerprints:
                raise HTTPException(status_code=422, detail=f"File {index} duplicates another PDF in this upload.")
            fingerprints.add(digest)

            path = os.path.join(directory, f"{index}.pdf")
            with open(path, "wb") as pdf:
                pdf.write(content)
            try:
                extracted = await run_in_threadpool(extract_employer_form16, path)
            except ValueError as error:
                raise HTTPException(status_code=422, detail=f"File {index}: {error}") from error

            if extracted["assessment_year"] != year:
                raise HTTPException(status_code=422, detail=f"File {index} must be for AY {year}.")
            if pan is not None and extracted["pan"] != pan:
                raise HTTPException(status_code=422, detail="All Form 16 PDFs must belong to the same employee PAN.")
            if extracted["tan"] in employers:
                raise HTTPException(status_code=422, detail="More than one PDF lists the same employer TAN. Choose one complete certificate per employer.")

            pan = extracted["pan"]
            salary_total += extracted["gross_salary"]
            tds_total += extracted["tds_deducted"]
            safe_name = _safe_filename(file.filename)
            raw_files_cache.append((extracted["tan"], safe_name, content))
            employers[extracted["tan"]] = {
                "filename": safe_name,
                "employer_name": extracted["employer_name"],
                "employer_tan": extracted["tan"],
                "gross_salary": float(extracted["gross_salary"]),
                "tds_deducted": float(extracted["tds_deducted"]),
                "file_hash": digest,
                "file_size": len(content),
            }

    user_id = current_user.id
    db.query(models.User.id).filter_by(id=user_id).with_for_update().one()
    profile = db.query(TaxProfile).filter_by(user_id=user_id).first()
    if profile and profile.pan and profile.pan.strip().upper() != pan:
        raise HTTPException(status_code=422, detail="The employee PAN on these PDFs does not match your saved tax profile.")

    fingerprint = sha256(f"{year}:{''.join(sorted(fingerprints))}".encode()).hexdigest()
    previous_import = db.get(models.Form16Import, user_id)
    if not previous_import or previous_import.fingerprint != fingerprint or not profile:
        if not profile:
            profile = TaxProfile(user_id=user_id, assessment_year=year)
            db.add(profile)
        if not previous_import:
            previous_import = models.Form16Import(user_id=user_id)
            db.add(previous_import)

        previous_import.assessment_year = year
        previous_import.fingerprint = fingerprint
        employer_rows = [
            {
                "filename": e["filename"],
                "employer_name": e["employer_name"],
                "gross_salary": e["gross_salary"],
                "tds_deducted": e["tds_deducted"],
            }
            for e in employers.values()
        ]
        previous_import.employers = employer_rows

        # Clear older batch Form16 docs only when replacing with a different valid batch
        content_by_tan = {tan: (name, bytes_val) for tan, name, bytes_val in raw_files_cache}
        for tan, emp_meta in employers.items():
            _, raw_bytes = content_by_tan[tan]
            stored_path = _persist_private_file(user_id, emp_meta["filename"], raw_bytes)
            db.add(
                models.Document(
                    user_id=user_id,
                    document_type="Form16",
                    assessment_year=year,
                    status="extracted",
                    filename=emp_meta["filename"],
                    employer_name=emp_meta["employer_name"],
                    employer_tan=emp_meta["employer_tan"],
                    gross_salary=emp_meta["gross_salary"],
                    tds_deducted=emp_meta["tds_deducted"],
                    file_hash=emp_meta["file_hash"],
                    file_size=emp_meta["file_size"],
                    storage_path=stored_path,
                    pan=pan,
                    confidence_score=0.95,
                )
            )

        profile.pan = pan
        profile.assessment_year = year
        profile.employer_name = "Multiple employers"
        profile.gross_salary = float(salary_total)
        profile.tds_deducted = float(tds_total)
        profile.review_confirmed = False
        profile.data_version = (getattr(profile, "data_version", 1) or 1) + 1
        _mark_computations_stale(db, user_id)

        try:
            db.commit()
        except IntegrityError as error:
            db.rollback()
            raise HTTPException(status_code=409, detail="Another import changed your draft. Open Review or retry this upload.") from error

    return {
        "assessment_year": previous_import.assessment_year,
        "employers": previous_import.employers,
        "parsed_data": {
            "pan": profile.pan,
            "employer_name": profile.employer_name,
            "gross_salary": profile.gross_salary,
            "tds_deducted": profile.tds_deducted,
            "deductions_80c": profile.deductions_80c,
            "capital_gains": profile.capital_gains,
            "other_income": profile.other_income,
            "home_loan_interest": profile.home_loan_interest,
        },
    }
