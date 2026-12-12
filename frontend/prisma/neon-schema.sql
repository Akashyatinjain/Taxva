-- TAXVA PostgreSQL Schema for Neon (Synced 1:1 with frontend/prisma/schema.prisma & FastAPI SQLAlchemy models)
-- Safe and idempotent to run in the Neon SQL Editor.

CREATE SCHEMA IF NOT EXISTS "public";

-- 1. Users
CREATE TABLE IF NOT EXISTS "users" (
    "id" SERIAL NOT NULL,
    "email" TEXT NOT NULL,
    "hashed_password" TEXT NOT NULL,
    "full_name" TEXT,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMPTZ(6) DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6),
    CONSTRAINT "users_pkey" PRIMARY KEY ("id")
);

-- 2. Tax Profiles
CREATE TABLE IF NOT EXISTS "tax_profiles" (
    "id" SERIAL NOT NULL,
    "user_id" INTEGER,
    "gross_salary" DOUBLE PRECISION DEFAULT 0,
    "deductions_80c" DOUBLE PRECISION DEFAULT 0,
    "tds_deducted" DOUBLE PRECISION DEFAULT 0,
    "home_loan_interest" DOUBLE PRECISION DEFAULT 0,
    "capital_gains" DOUBLE PRECISION DEFAULT 0,
    "other_income" DOUBLE PRECISION DEFAULT 0,
    "employer_name" TEXT,
    "pan" TEXT,
    "updated_at" TIMESTAMPTZ(6) DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "tax_profiles_pkey" PRIMARY KEY ("id")
);

-- 3. Uploaded Documents (Form 16 / AIS)
CREATE TABLE IF NOT EXISTS "documents" (
    "id" SERIAL NOT NULL,
    "user_id" INTEGER,
    "filename" TEXT,
    "document_type" TEXT,
    "gross_salary" DOUBLE PRECISION DEFAULT 0,
    "deductions_80c" DOUBLE PRECISION DEFAULT 0,
    "tds_deducted" DOUBLE PRECISION DEFAULT 0,
    "employer_name" TEXT,
    "pan" TEXT,
    "uploaded_at" TIMESTAMPTZ(6) DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "documents_pkey" PRIMARY KEY ("id")
);

-- 4. Batch Form 16 Employer Imports
CREATE TABLE IF NOT EXISTS "form16_imports" (
    "user_id" INTEGER NOT NULL,
    "assessment_year" TEXT NOT NULL,
    "fingerprint" VARCHAR(64) NOT NULL,
    "employers" JSONB NOT NULL,
    CONSTRAINT "form16_imports_pkey" PRIMARY KEY ("user_id")
);

-- 5. Tax Computations (Old vs New Regime Comparisons)
CREATE TABLE IF NOT EXISTS "tax_computations" (
    "id" SERIAL NOT NULL,
    "user_id" INTEGER NOT NULL,
    "assessment_year" TEXT NOT NULL,
    "old_taxable_income" DOUBLE PRECISION DEFAULT 0,
    "old_tax_liability" DOUBLE PRECISION DEFAULT 0,
    "old_cess" DOUBLE PRECISION DEFAULT 0,
    "old_total_tax" DOUBLE PRECISION DEFAULT 0,
    "new_taxable_income" DOUBLE PRECISION DEFAULT 0,
    "new_tax_liability" DOUBLE PRECISION DEFAULT 0,
    "new_cess" DOUBLE PRECISION DEFAULT 0,
    "new_total_tax" DOUBLE PRECISION DEFAULT 0,
    "recommended_regime" TEXT DEFAULT 'new',
    "tax_savings" DOUBLE PRECISION DEFAULT 0,
    "refund_due" DOUBLE PRECISION DEFAULT 0,
    "old_regime_details" TEXT,
    "new_regime_details" TEXT,
    "created_at" TIMESTAMPTZ(6) DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6),
    CONSTRAINT "tax_computations_pkey" PRIMARY KEY ("id")
);

-- 6. ITR Filings
CREATE TABLE IF NOT EXISTS "filings" (
    "id" SERIAL NOT NULL,
    "user_id" INTEGER NOT NULL,
    "tax_computation_id" INTEGER,
    "assessment_year" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'draft',
    "ack_number" TEXT,
    "submitted_at" TIMESTAMPTZ(6),
    "failure_reason" TEXT,
    "itr_json_data" TEXT,
    "created_at" TIMESTAMPTZ(6) DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6),
    CONSTRAINT "filings_pkey" PRIMARY KEY ("id")
);

-- 7. Payments (PayU)
CREATE TABLE IF NOT EXISTS "payments" (
    "id" SERIAL NOT NULL,
    "user_id" INTEGER,
    "txnid" VARCHAR(100) NOT NULL,
    "amount" DOUBLE PRECISION NOT NULL,
    "productinfo" VARCHAR(255) NOT NULL,
    "status" VARCHAR(50) DEFAULT 'pending',
    "payu_mihpayid" VARCHAR(100),
    "payu_mode" VARCHAR(50),
    "payu_bank_ref_num" VARCHAR(100),
    "payu_error_message" TEXT,
    "created_at" TIMESTAMPTZ(6) DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "payments_pkey" PRIMARY KEY ("id")
);

-- 8. Payment Orders (Server-priced checkout metadata)
CREATE TABLE IF NOT EXISTS "payment_orders" (
    "payment_id" INTEGER NOT NULL,
    "plan_id" VARCHAR(40) NOT NULL,
    "assessment_year" VARCHAR(7) NOT NULL,
    "live" BOOLEAN NOT NULL,
    CONSTRAINT "payment_orders_pkey" PRIMARY KEY ("payment_id")
);

-- 9. Sandbox / API Usage Logs
CREATE TABLE IF NOT EXISTS "api_usage_logs" (
    "id" SERIAL NOT NULL,
    "user_id" INTEGER,
    "endpoint" VARCHAR(100) NOT NULL,
    "status_code" INTEGER NOT NULL,
    "simulated" BOOLEAN DEFAULT false,
    "estimated_cost_inr" DOUBLE PRECISION DEFAULT 0.9,
    "created_at" TIMESTAMPTZ(6) DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "api_usage_logs_pkey" PRIMARY KEY ("id")
);

-- Indexes & Unique Constraints
CREATE UNIQUE INDEX IF NOT EXISTS "users_email_key" ON "users"("email");
CREATE INDEX IF NOT EXISTS "ix_users_email" ON "users"("email");
CREATE UNIQUE INDEX IF NOT EXISTS "tax_profiles_user_id_key" ON "tax_profiles"("user_id");
CREATE INDEX IF NOT EXISTS "ix_filings_ack_number" ON "filings"("ack_number");
CREATE UNIQUE INDEX IF NOT EXISTS "uq_filing_user_ay" ON "filings"("user_id", "assessment_year");
CREATE UNIQUE INDEX IF NOT EXISTS "payments_txnid_key" ON "payments"("txnid");
CREATE INDEX IF NOT EXISTS "ix_payments_status" ON "payments"("status");
CREATE INDEX IF NOT EXISTS "ix_payments_txnid" ON "payments"("txnid");

-- Foreign Keys (Idempotent)
DO $$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'tax_profiles_user_id_fkey') THEN
        ALTER TABLE "tax_profiles" ADD CONSTRAINT "tax_profiles_user_id_fkey"
            FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'documents_user_id_fkey') THEN
        ALTER TABLE "documents" ADD CONSTRAINT "documents_user_id_fkey"
            FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'form16_imports_user_id_fkey') THEN
        ALTER TABLE "form16_imports" ADD CONSTRAINT "form16_imports_user_id_fkey"
            FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'tax_computations_user_id_fkey') THEN
        ALTER TABLE "tax_computations" ADD CONSTRAINT "tax_computations_user_id_fkey"
            FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'filings_user_id_fkey') THEN
        ALTER TABLE "filings" ADD CONSTRAINT "filings_user_id_fkey"
            FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'filings_tax_computation_id_fkey') THEN
        ALTER TABLE "filings" ADD CONSTRAINT "filings_tax_computation_id_fkey"
            FOREIGN KEY ("tax_computation_id") REFERENCES "tax_computations"("id") ON DELETE SET NULL ON UPDATE CASCADE;
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'payments_user_id_fkey') THEN
        ALTER TABLE "payments" ADD CONSTRAINT "payments_user_id_fkey"
            FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'payment_orders_payment_id_fkey') THEN
        ALTER TABLE "payment_orders" ADD CONSTRAINT "payment_orders_payment_id_fkey"
            FOREIGN KEY ("payment_id") REFERENCES "payments"("id") ON DELETE CASCADE ON UPDATE CASCADE;
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'api_usage_logs_user_id_fkey') THEN
        ALTER TABLE "api_usage_logs" ADD CONSTRAINT "api_usage_logs_user_id_fkey"
            FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
    END IF;
END $$;
