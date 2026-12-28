"""
Idempotent database composite index migrations for SQLite and PostgreSQL.
Ensures hot query paths on (user_id, assessment_year) and (user_id, created_at) remain indexed
on existing deployments without destructive schema resets.
"""

from __future__ import annotations

import logging
from sqlalchemy import text
from sqlalchemy.engine import Engine

logger = logging.getLogger(__name__)

COMPOSITE_INDEX_STATEMENTS = (
    "CREATE INDEX IF NOT EXISTS ix_documents_user_ay ON documents (user_id, assessment_year)",
    "CREATE INDEX IF NOT EXISTS ix_documents_user_hash ON documents (user_id, file_hash)",
    "CREATE INDEX IF NOT EXISTS ix_tax_computations_user_ay ON tax_computations (user_id, assessment_year)",
    "CREATE INDEX IF NOT EXISTS ix_filings_user_ay ON filings (user_id, assessment_year)",
    "CREATE INDEX IF NOT EXISTS ix_payments_user_created ON payments (user_id, created_at)",
    "CREATE INDEX IF NOT EXISTS ix_ais_records_user_ay ON ais_records (user_id, assessment_year)",
    "CREATE INDEX IF NOT EXISTS ix_refund_records_user_ay ON refund_records (user_id, assessment_year)",
    "CREATE INDEX IF NOT EXISTS ix_pan_verifications_user_ay ON pan_verifications (user_id, assessment_year)",
    "CREATE INDEX IF NOT EXISTS ix_audit_logs_user_created ON audit_logs (user_id, created_at)",
)


def ensure_indexes(db_engine: Engine) -> None:
    """Create composite indexes idempotently where target tables already exist."""
    try:
        with db_engine.begin() as conn:
            for stmt in COMPOSITE_INDEX_STATEMENTS:
                conn.execute(text(stmt))
    except Exception as exc:
        logger.warning("Composite index initialization notice: %s", exc)
