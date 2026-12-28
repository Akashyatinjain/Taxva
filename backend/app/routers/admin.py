"""
RBAC-protected administrative & audit observability endpoints.
Restricted strictly to users with `role == "admin"`. Never exposes secrets or raw PII.
"""

from __future__ import annotations

from typing import Optional
from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy import func, text
from sqlalchemy.orm import Session

from ..config import settings
from ..core.rbac import require_roles
from ..core.security import mask_sensitive_text
from ..database import get_db
from ..models.audit_log import AuditLog
from ..models.filing import Filing
from ..models.payment import Payment
from ..models.user import User

router = APIRouter(prefix="/api/admin", tags=["Admin Observability"])


@router.get("/audit-logs")
def list_audit_logs(
    user_id: Optional[int] = Query(None, ge=1),
    action: Optional[str] = Query(None, max_length=80),
    resource: Optional[str] = Query(None, max_length=80),
    limit: int = Query(50, ge=1, le=200),
    offset: int = Query(0, ge=0),
    _admin: User = Depends(require_roles("admin")),
    db: Session = Depends(get_db),
):
    query = db.query(AuditLog)
    if user_id is not None:
        query = query.filter(AuditLog.user_id == user_id)
    if action:
        query = query.filter(AuditLog.action == action.strip())
    if resource:
        query = query.filter(AuditLog.resource == resource.strip())

    total = query.count()
    rows = (
        query.order_by(AuditLog.id.desc())
        .offset(offset)
        .limit(limit)
        .all()
    )

    return {
        "total": total,
        "limit": limit,
        "offset": offset,
        "items": [
            {
                "id": row.id,
                "user_id": row.user_id,
                "action": row.action,
                "resource": row.resource,
                "detail": mask_sensitive_text(row.detail) if row.detail else None,
                "ip_address": row.ip_address,
                "created_at": row.created_at.isoformat() if row.created_at else None,
            }
            for row in rows
        ],
    }


@router.get("/system-status")
def get_admin_system_status(
    _admin: User = Depends(require_roles("admin")),
    db: Session = Depends(get_db),
):
    try:
        db.execute(text("SELECT 1"))
        db_ok = True
    except Exception as exc:
        raise HTTPException(status_code=503, detail=f"Database check failed: {type(exc).__name__}") from exc

    return {
        "database_connected": db_ok,
        "dialect": db.bind.dialect.name if db.bind else "unknown",
        "counts": {
            "users": db.query(func.count(User.id)).scalar() or 0,
            "filings": db.query(func.count(Filing.id)).scalar() or 0,
            "payments_settled": db.query(func.count(Payment.id)).filter(Payment.status == "success").scalar() or 0,
            "audit_logs": db.query(func.count(AuditLog.id)).scalar() or 0,
        },
        "integrations": {
            "google_oauth_configured": bool(settings.GOOGLE_CLIENT_ID.strip()),
            "payu_configured": bool(settings.PAYU_KEY.strip() and settings.PAYU_SALT.strip()),
            "payu_env": settings.PAYU_ENV.lower(),
            "gemini_configured": bool(settings.GEMINI_API_KEY.strip()),
            "sandbox_eri_configured": bool(settings.EXTERNAL_API_KEY.strip() and settings.EXTERNAL_API_SECRET.strip()),
            "demo_mode": bool(settings.DEMO_MODE),
        },
    }
