"""
Idempotent, non-destructive schema synchronization helper for SQLite & PostgreSQL.
Ensures new columns added during feature upgrades exist on previously initialized tables
without dropping or altering existing taxpayer records.
"""

import logging
from sqlalchemy import inspect, text
from sqlalchemy.engine import Engine

logger = logging.getLogger(__name__)

COLUMN_MIGRATIONS: dict[str, list[tuple[str, str, str]]] = {
    "users": [
        ("phone", "VARCHAR(20)", "VARCHAR(20)"),
        ("role", "VARCHAR(30) DEFAULT 'user' NOT NULL", "VARCHAR(30) DEFAULT 'user'"),
        ("auth_provider", "VARCHAR(30) DEFAULT 'email' NOT NULL", "VARCHAR(30) DEFAULT 'email'"),
        ("email_verified", "BOOLEAN DEFAULT FALSE NOT NULL", "BOOLEAN DEFAULT 0"),
        ("token_version", "INTEGER DEFAULT 1 NOT NULL", "INTEGER DEFAULT 1"),
    ],
    "tax_profiles": [
        ("assessment_year", "VARCHAR(10) DEFAULT '2026-27' NOT NULL", "VARCHAR(10) DEFAULT '2026-27'"),
        ("interest_income", "DOUBLE PRECISION DEFAULT 0", "FLOAT DEFAULT 0"),
        ("dividend_income", "DOUBLE PRECISION DEFAULT 0", "FLOAT DEFAULT 0"),
        ("house_property_income", "DOUBLE PRECISION DEFAULT 0", "FLOAT DEFAULT 0"),
        ("business_income", "DOUBLE PRECISION DEFAULT 0", "FLOAT DEFAULT 0"),
        ("short_term_capital_gains", "DOUBLE PRECISION DEFAULT 0", "FLOAT DEFAULT 0"),
        ("long_term_capital_gains", "DOUBLE PRECISION DEFAULT 0", "FLOAT DEFAULT 0"),
        ("salary_exemptions", "DOUBLE PRECISION DEFAULT 0", "FLOAT DEFAULT 0"),
        ("professional_tax", "DOUBLE PRECISION DEFAULT 0", "FLOAT DEFAULT 0"),
        ("deductions_80d", "DOUBLE PRECISION DEFAULT 0", "FLOAT DEFAULT 0"),
        ("nps_80ccd1b", "DOUBLE PRECISION DEFAULT 0", "FLOAT DEFAULT 0"),
        ("employer_nps_80ccd2", "DOUBLE PRECISION DEFAULT 0", "FLOAT DEFAULT 0"),
        ("donations_80g", "DOUBLE PRECISION DEFAULT 0", "FLOAT DEFAULT 0"),
        ("interest_80tta", "DOUBLE PRECISION DEFAULT 0", "FLOAT DEFAULT 0"),
        ("tcs_paid", "DOUBLE PRECISION DEFAULT 0", "FLOAT DEFAULT 0"),
        ("advance_tax_paid", "DOUBLE PRECISION DEFAULT 0", "FLOAT DEFAULT 0"),
        ("self_assessment_tax", "DOUBLE PRECISION DEFAULT 0", "FLOAT DEFAULT 0"),
        ("pan_verified", "BOOLEAN DEFAULT FALSE NOT NULL", "BOOLEAN DEFAULT 0"),
        ("pan_verification_status", "VARCHAR(40) DEFAULT 'not_verified' NOT NULL", "VARCHAR(40) DEFAULT 'not_verified'"),
        ("pan_verified_at", "TIMESTAMPTZ", "DATETIME"),
        ("pan_verification_source", "VARCHAR(50)", "VARCHAR(50)"),
        ("dob", "VARCHAR(20)", "VARCHAR(20)"),
        ("age_group", "VARCHAR(20) DEFAULT 'below60' NOT NULL", "VARCHAR(20) DEFAULT 'below60'"),
        ("taxpayer_category", "VARCHAR(30) DEFAULT 'individual' NOT NULL", "VARCHAR(30) DEFAULT 'individual'"),
        ("residential_status", "VARCHAR(30) DEFAULT 'resident' NOT NULL", "VARCHAR(30) DEFAULT 'resident'"),
        ("phone", "VARCHAR(20)", "VARCHAR(20)"),
        ("address", "TEXT", "TEXT"),
        ("city", "VARCHAR(100)", "VARCHAR(100)"),
        ("state_code", "VARCHAR(10)", "VARCHAR(10)"),
        ("pincode", "VARCHAR(10)", "VARCHAR(10)"),
        ("selected_regime", "VARCHAR(10)", "VARCHAR(10)"),
        ("itr_type", "VARCHAR(10) DEFAULT 'ITR-1' NOT NULL", "VARCHAR(10) DEFAULT 'ITR-1'"),
        ("review_confirmed", "BOOLEAN DEFAULT FALSE NOT NULL", "BOOLEAN DEFAULT 0"),
        ("review_confirmed_at", "TIMESTAMPTZ", "DATETIME"),
        ("data_version", "INTEGER DEFAULT 1 NOT NULL", "INTEGER DEFAULT 1"),
        ("extra_income_json", "TEXT", "TEXT"),
        ("extra_deductions_json", "TEXT", "TEXT"),
    ],
    "documents": [
        ("assessment_year", "VARCHAR(10)", "VARCHAR(10)"),
        ("status", "VARCHAR(30) DEFAULT 'extracted' NOT NULL", "VARCHAR(30) DEFAULT 'extracted'"),
        ("file_hash", "VARCHAR(64)", "VARCHAR(64)"),
        ("storage_path", "VARCHAR(500)", "VARCHAR(500)"),
        ("file_size", "INTEGER DEFAULT 0", "INTEGER DEFAULT 0"),
        ("salary_exemptions", "DOUBLE PRECISION DEFAULT 0", "FLOAT DEFAULT 0"),
        ("professional_tax", "DOUBLE PRECISION DEFAULT 0", "FLOAT DEFAULT 0"),
        ("deductions_80d", "DOUBLE PRECISION DEFAULT 0", "FLOAT DEFAULT 0"),
        ("employer_tan", "VARCHAR(20)", "VARCHAR(20)"),
        ("financial_year", "VARCHAR(12)", "VARCHAR(12)"),
        ("confidence_score", "DOUBLE PRECISION DEFAULT 0", "FLOAT DEFAULT 0"),
        ("extracted_json", "TEXT", "TEXT"),
        ("validation_warnings", "TEXT", "TEXT"),
        ("error_message", "TEXT", "TEXT"),
        ("is_encrypted", "BOOLEAN DEFAULT FALSE NOT NULL", "BOOLEAN DEFAULT 0"),
    ],
    "tax_computations": [
        ("selected_regime", "VARCHAR(10)", "VARCHAR(10)"),
        ("profile_version", "INTEGER DEFAULT 1 NOT NULL", "INTEGER DEFAULT 1"),
        ("is_stale", "BOOLEAN DEFAULT FALSE NOT NULL", "BOOLEAN DEFAULT 0"),
        ("rule_version", "VARCHAR(40) DEFAULT 'ITD-AY-ENGINE-v2' NOT NULL", "VARCHAR(40) DEFAULT 'ITD-AY-ENGINE-v2'"),
    ],
    "filings": [
        ("payment_id", "INTEGER", "INTEGER"),
        ("itr_type", "VARCHAR(10) DEFAULT 'ITR-1' NOT NULL", "VARCHAR(10) DEFAULT 'ITR-1'"),
        ("selected_regime", "VARCHAR(10)", "VARCHAR(10)"),
        ("filing_type", "VARCHAR(20) DEFAULT 'original' NOT NULL", "VARCHAR(20) DEFAULT 'original'"),
        ("simulated", "BOOLEAN DEFAULT FALSE NOT NULL", "BOOLEAN DEFAULT 0"),
        ("user_reported_ack", "VARCHAR(100)", "VARCHAR(100)"),
        ("user_reported_date", "VARCHAR(30)", "VARCHAR(30)"),
        ("everified_at", "TIMESTAMPTZ", "DATETIME"),
        ("everify_mode", "VARCHAR(40)", "VARCHAR(40)"),
        ("bank_account_id", "INTEGER", "INTEGER"),
        ("refund_status", "VARCHAR(50)", "VARCHAR(50)"),
        ("refund_amount", "DOUBLE PRECISION", "FLOAT"),
        ("refund_updated_at", "TIMESTAMPTZ", "DATETIME"),
    ],
    "payments": [
        ("idempotency_key", "VARCHAR(100)", "VARCHAR(100)"),
        ("currency", "VARCHAR(10) DEFAULT 'INR' NOT NULL", "VARCHAR(10) DEFAULT 'INR'"),
        ("base_amount", "DOUBLE PRECISION", "FLOAT"),
        ("discount_amount", "DOUBLE PRECISION", "FLOAT"),
        ("gst_amount", "DOUBLE PRECISION", "FLOAT"),
        ("receipt_number", "VARCHAR(60)", "VARCHAR(60)"),
        ("s2s_verified_at", "TIMESTAMPTZ", "DATETIME"),
        ("refund_status", "VARCHAR(30)", "VARCHAR(30)"),
    ],
}


def ensure_additive_columns(target_engine: Engine) -> None:
    dialect = target_engine.dialect.name
    inspector = inspect(target_engine)
    existing_tables = set(inspector.get_table_names())

    with target_engine.begin() as conn:
        for table_name, cols in COLUMN_MIGRATIONS.items():
            if table_name not in existing_tables:
                continue
            current_cols = {c["name"] for c in inspector.get_columns(table_name)}
            for col_name, pg_def, sqlite_def in cols:
                if col_name in current_cols:
                    continue
                col_def = pg_def if dialect == "postgresql" else sqlite_def
                stmt = (
                    f'ALTER TABLE "{table_name}" ADD COLUMN IF NOT EXISTS "{col_name}" {col_def}'
                    if dialect == "postgresql"
                    else f'ALTER TABLE "{table_name}" ADD COLUMN "{col_name}" {col_def}'
                )
                try:
                    conn.execute(text(stmt))
                except Exception as exc:
                    logger.warning("Migration skipped for %s.%s: %s", table_name, col_name, exc)
