"""
Idempotent database composite index migrations for SQLite and PostgreSQL.
Ensures hot query paths on (user_id, assessment_year) and (user_id, created_at) remain indexed
on existing deployments without destructive schema resets.
"""

from __future__ import annotations

import logging
from sqlalchemy import inspect, text
from sqlalchemy.engine import Engine

logger = logging.getLogger(__name__)

COMPOSITE_INDEXES = (
    ("documents", "ix_documents_user_ay", "(user_id, assessment_year)"),
    ("documents", "ix_documents_user_hash", "(user_id, file_hash)"),
    ("tax_computations", "ix_tax_computations_user_ay", "(user_id, assessment_year)"),
    ("filings", "ix_filings_user_ay", "(user_id, assessment_year)"),
    ("payments", "ix_payments_user_created", "(user_id, created_at)"),
    ("ais_records", "ix_ais_records_user_ay", "(user_id, assessment_year)"),
    ("refund_records", "ix_refund_records_user_ay", "(user_id, assessment_year)"),
    ("pan_verifications", "ix_pan_verifications_user_ay", "(user_id, assessment_year)"),
    ("audit_logs", "ix_audit_logs_user_created", "(user_id, created_at)"),
)


def ensure_indexes(db_engine: Engine) -> None:
    """Create missing composite indexes idempotently where target tables exist."""
    try:
        inspector = inspect(db_engine)
        existing_tables = set(inspector.get_table_names())
    except Exception as exc:
        logger.warning("Composite index inspection skipped: %s", exc)
        return

    indexes_by_table: dict[str, set[str]] = {}
    for table_name, index_name, columns_expr in COMPOSITE_INDEXES:
        if table_name not in existing_tables:
            continue
        if table_name not in indexes_by_table:
            try:
                indexes_by_table[table_name] = {
                    idx.get("name") for idx in inspector.get_indexes(table_name) if idx.get("name")
                }
            except Exception:
                indexes_by_table[table_name] = set()
        if index_name in indexes_by_table[table_name]:
            continue

        stmt = f"CREATE INDEX IF NOT EXISTS {index_name} ON {table_name} {columns_expr}"
        try:
            with db_engine.begin() as conn:
                conn.execute(text(stmt))
        except Exception as exc:
            err_msg = str(exc)
            if "already exists" in err_msg or "pg_class_relname_nsp_index" in err_msg:
                continue
            logger.warning("Composite index notice for %s: %s", index_name, exc)
