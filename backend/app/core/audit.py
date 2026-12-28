"""
Centralized audit trail helper for security-critical authentication, financial,
payment, and tax filing events. Never logs raw secrets, tokens, or unmasked PANs.
"""

from __future__ import annotations

import logging
from typing import Optional
from sqlalchemy.orm import Session

from .security import mask_sensitive_text
from ..models.audit_log import AuditLog

logger = logging.getLogger(__name__)


def record_audit(
    db: Session,
    *,
    user_id: Optional[int],
    action: str,
    resource: Optional[str] = None,
    detail: Optional[str] = None,
    ip_address: Optional[str] = None,
    commit: bool = False,
) -> None:
    """Safely record an audit log entry inside the current DB transaction (or commit standalone)."""
    try:
        sanitized_detail = mask_sensitive_text(detail)[:1000] if detail else None
        entry = AuditLog(
            user_id=user_id,
            action=action[:80],
            resource=resource[:80] if resource else None,
            detail=sanitized_detail,
            ip_address=ip_address[:64] if ip_address else None,
        )
        db.add(entry)
        if commit:
            db.commit()
    except Exception as exc:
        logger.warning("Audit log write skipped for action=%s: %s", action, type(exc).__name__)
        if commit:
            db.rollback()
