import os
import uuid
import shutil
from fastapi import APIRouter, UploadFile, File, Depends, HTTPException
from sqlalchemy.orm import Session
from ..database import get_db
from ..models.document import Document
from ..models.user import User
from ..routers.auth import get_current_user
from ..parsing.tasks import parse_form16_task

router = APIRouter(prefix="/api/documents", tags=["documents"])

UPLOAD_DIR = os.path.join("uploads", "private")
os.makedirs(UPLOAD_DIR, exist_ok=True)


@router.post("/upload")
async def upload_document(
    file: UploadFile = File(...),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    if not file.filename or not file.filename.lower().endswith(".pdf"):
        raise HTTPException(status_code=400, detail="Only PDF files are allowed")

    file_id = uuid.uuid4()
    user_dir = os.path.join(UPLOAD_DIR, str(current_user.id))
    os.makedirs(user_dir, exist_ok=True)
    safe_name = os.path.basename(file.filename)
    s3_key = f"{current_user.id}/{file_id}_{safe_name}"
    file_path = os.path.join(user_dir, f"{file_id}_{safe_name}")

    with open(file_path, "wb") as buffer:
        shutil.copyfileobj(file.file, buffer)

    new_doc = Document(
        user_id=current_user.id,
        file_name=safe_name,
        file_path=file_path,
        document_type="Form16",
        status="processing",
    )
    db.add(new_doc)
    db.commit()
    db.refresh(new_doc)

    task = parse_form16_task.delay(str(new_doc.id), file_path)

    return {
        "message": "File uploaded successfully",
        "document_id": str(new_doc.id),
        "s3_key": s3_key,
        "task_id": task.id,
    }
