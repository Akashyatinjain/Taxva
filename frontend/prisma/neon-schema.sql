-- TAXVA PostgreSQL Schema for Neon (Synced 1:1 with frontend/prisma/schema.prisma & FastAPI SQLAlchemy models)
-- CreateSchema
CREATE SCHEMA IF NOT EXISTS "public";

-- CreateTable
CREATE TABLE "users" (
    "id" SERIAL NOT NULL,
    "email" TEXT NOT NULL,
    "hashed_password" TEXT NOT NULL,
    "full_name" TEXT,
    "phone" VARCHAR(20),
    "role" VARCHAR(30) NOT NULL DEFAULT 'user',
    "auth_provider" VARCHAR(30) NOT NULL DEFAULT 'email',
    "email_verified" BOOLEAN NOT NULL DEFAULT false,
    "token_version" INTEGER NOT NULL DEFAULT 1,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMPTZ(6) DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6),

    CONSTRAINT "users_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "tax_profiles" (
    "id" SERIAL NOT NULL,
    "user_id" INTEGER,
    "assessment_year" VARCHAR(10) NOT NULL DEFAULT '2026-27',
    "gross_salary" DOUBLE PRECISION DEFAULT 0,
    "deductions_80c" DOUBLE PRECISION DEFAULT 0,
    "tds_deducted" DOUBLE PRECISION DEFAULT 0,
    "home_loan_interest" DOUBLE PRECISION DEFAULT 0,
    "capital_gains" DOUBLE PRECISION DEFAULT 0,
    "other_income" DOUBLE PRECISION DEFAULT 0,
    "interest_income" DOUBLE PRECISION DEFAULT 0,
    "dividend_income" DOUBLE PRECISION DEFAULT 0,
    "house_property_income" DOUBLE PRECISION DEFAULT 0,
    "business_income" DOUBLE PRECISION DEFAULT 0,
    "short_term_capital_gains" DOUBLE PRECISION DEFAULT 0,
    "long_term_capital_gains" DOUBLE PRECISION DEFAULT 0,
    "salary_exemptions" DOUBLE PRECISION DEFAULT 0,
    "professional_tax" DOUBLE PRECISION DEFAULT 0,
    "deductions_80d" DOUBLE PRECISION DEFAULT 0,
    "nps_80ccd1b" DOUBLE PRECISION DEFAULT 0,
    "employer_nps_80ccd2" DOUBLE PRECISION DEFAULT 0,
    "donations_80g" DOUBLE PRECISION DEFAULT 0,
    "interest_80tta" DOUBLE PRECISION DEFAULT 0,
    "tcs_paid" DOUBLE PRECISION DEFAULT 0,
    "advance_tax_paid" DOUBLE PRECISION DEFAULT 0,
    "self_assessment_tax" DOUBLE PRECISION DEFAULT 0,
    "employer_name" TEXT,
    "pan" TEXT,
    "pan_verified" BOOLEAN NOT NULL DEFAULT false,
    "pan_verification_status" VARCHAR(40) NOT NULL DEFAULT 'not_verified',
    "pan_verified_at" TIMESTAMPTZ(6),
    "pan_verification_source" VARCHAR(50),
    "dob" VARCHAR(20),
    "age_group" VARCHAR(20) NOT NULL DEFAULT 'below60',
    "taxpayer_category" VARCHAR(30) NOT NULL DEFAULT 'individual',
    "residential_status" VARCHAR(30) NOT NULL DEFAULT 'resident',
    "phone" VARCHAR(20),
    "address" TEXT,
    "city" VARCHAR(100),
    "state_code" VARCHAR(10),
    "pincode" VARCHAR(10),
    "selected_regime" VARCHAR(10),
    "itr_type" VARCHAR(10) NOT NULL DEFAULT 'ITR-1',
    "review_confirmed" BOOLEAN NOT NULL DEFAULT false,
    "review_confirmed_at" TIMESTAMPTZ(6),
    "data_version" INTEGER NOT NULL DEFAULT 1,
    "extra_income_json" TEXT,
    "extra_deductions_json" TEXT,
    "updated_at" TIMESTAMPTZ(6) DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "tax_profiles_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "documents" (
    "id" SERIAL NOT NULL,
    "user_id" INTEGER,
    "filename" TEXT,
    "document_type" TEXT,
    "assessment_year" VARCHAR(10),
    "status" VARCHAR(30) NOT NULL DEFAULT 'extracted',
    "file_hash" VARCHAR(64),
    "storage_path" VARCHAR(500),
    "file_size" INTEGER DEFAULT 0,
    "gross_salary" DOUBLE PRECISION DEFAULT 0,
    "deductions_80c" DOUBLE PRECISION DEFAULT 0,
    "tds_deducted" DOUBLE PRECISION DEFAULT 0,
    "salary_exemptions" DOUBLE PRECISION DEFAULT 0,
    "professional_tax" DOUBLE PRECISION DEFAULT 0,
    "deductions_80d" DOUBLE PRECISION DEFAULT 0,
    "employer_name" TEXT,
    "employer_tan" VARCHAR(20),
    "financial_year" VARCHAR(12),
    "pan" TEXT,
    "confidence_score" DOUBLE PRECISION DEFAULT 0,
    "extracted_json" TEXT,
    "validation_warnings" TEXT,
    "error_message" TEXT,
    "is_encrypted" BOOLEAN NOT NULL DEFAULT false,
    "uploaded_at" TIMESTAMPTZ(6) DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "documents_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "form16_imports" (
    "user_id" INTEGER NOT NULL,
    "assessment_year" TEXT NOT NULL,
    "fingerprint" VARCHAR(64) NOT NULL,
    "employers" JSONB NOT NULL,

    CONSTRAINT "form16_imports_pkey" PRIMARY KEY ("user_id")
);

-- CreateTable
CREATE TABLE "tax_computations" (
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
    "selected_regime" VARCHAR(10),
    "tax_savings" DOUBLE PRECISION DEFAULT 0,
    "refund_due" DOUBLE PRECISION DEFAULT 0,
    "profile_version" INTEGER NOT NULL DEFAULT 1,
    "is_stale" BOOLEAN NOT NULL DEFAULT false,
    "rule_version" VARCHAR(40) NOT NULL DEFAULT 'ITD-AY-ENGINE-v2',
    "old_regime_details" TEXT,
    "new_regime_details" TEXT,
    "created_at" TIMESTAMPTZ(6) DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6),

    CONSTRAINT "tax_computations_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "filings" (
    "id" SERIAL NOT NULL,
    "user_id" INTEGER NOT NULL,
    "tax_computation_id" INTEGER,
    "payment_id" INTEGER,
    "assessment_year" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'draft',
    "itr_type" VARCHAR(10) NOT NULL DEFAULT 'ITR-1',
    "selected_regime" VARCHAR(10),
    "filing_type" VARCHAR(20) NOT NULL DEFAULT 'original',
    "simulated" BOOLEAN NOT NULL DEFAULT false,
    "ack_number" TEXT,
    "user_reported_ack" VARCHAR(100),
    "user_reported_date" VARCHAR(30),
    "submitted_at" TIMESTAMPTZ(6),
    "everified_at" TIMESTAMPTZ(6),
    "everify_mode" VARCHAR(40),
    "bank_account_id" INTEGER,
    "refund_status" VARCHAR(50),
    "refund_amount" DOUBLE PRECISION,
    "refund_updated_at" TIMESTAMPTZ(6),
    "failure_reason" TEXT,
    "itr_json_data" TEXT,
    "created_at" TIMESTAMPTZ(6) DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6),

    CONSTRAINT "filings_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "payments" (
    "id" SERIAL NOT NULL,
    "user_id" INTEGER,
    "txnid" VARCHAR(100) NOT NULL,
    "idempotency_key" VARCHAR(100),
    "amount" DOUBLE PRECISION NOT NULL,
    "currency" VARCHAR(10) NOT NULL DEFAULT 'INR',
    "base_amount" DOUBLE PRECISION,
    "discount_amount" DOUBLE PRECISION,
    "gst_amount" DOUBLE PRECISION,
    "productinfo" VARCHAR(255) NOT NULL,
    "status" VARCHAR(50) DEFAULT 'pending',
    "receipt_number" VARCHAR(60),
    "payu_mihpayid" VARCHAR(100),
    "payu_mode" VARCHAR(50),
    "payu_bank_ref_num" VARCHAR(100),
    "payu_error_message" TEXT,
    "s2s_verified_at" TIMESTAMPTZ(6),
    "refund_status" VARCHAR(30),
    "created_at" TIMESTAMPTZ(6) DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "payments_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "payment_orders" (
    "payment_id" INTEGER NOT NULL,
    "plan_id" VARCHAR(40) NOT NULL,
    "assessment_year" VARCHAR(7) NOT NULL,
    "live" BOOLEAN NOT NULL,

    CONSTRAINT "payment_orders_pkey" PRIMARY KEY ("payment_id")
);

-- CreateTable
CREATE TABLE "api_usage_logs" (
    "id" SERIAL NOT NULL,
    "user_id" INTEGER,
    "endpoint" VARCHAR(100) NOT NULL,
    "status_code" INTEGER NOT NULL,
    "simulated" BOOLEAN DEFAULT false,
    "estimated_cost_inr" DOUBLE PRECISION DEFAULT 0.9,
    "created_at" TIMESTAMPTZ(6) DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "api_usage_logs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "pan_verifications" (
    "id" SERIAL NOT NULL,
    "user_id" INTEGER NOT NULL,
    "pan" VARCHAR(10) NOT NULL,
    "full_name" VARCHAR(150),
    "dob" VARCHAR(20),
    "assessment_year" VARCHAR(10) NOT NULL,
    "status" VARCHAR(40) NOT NULL DEFAULT 'format_validated',
    "provider_used" VARCHAR(60),
    "response_summary" TEXT,
    "error_message" TEXT,
    "created_at" TIMESTAMPTZ(6) DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "pan_verifications_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "bank_accounts" (
    "id" SERIAL NOT NULL,
    "user_id" INTEGER NOT NULL,
    "bank_name" VARCHAR(120) NOT NULL,
    "ifsc_code" VARCHAR(15) NOT NULL,
    "account_last4" VARCHAR(8) NOT NULL,
    "account_type" VARCHAR(20) NOT NULL DEFAULT 'savings',
    "account_holder_name" VARCHAR(150),
    "is_primary" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMPTZ(6) DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "bank_accounts_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ais_records" (
    "id" SERIAL NOT NULL,
    "user_id" INTEGER NOT NULL,
    "assessment_year" VARCHAR(10) NOT NULL,
    "source_type" VARCHAR(30) NOT NULL,
    "category" VARCHAR(40) NOT NULL,
    "description" VARCHAR(255) NOT NULL,
    "source_name" VARCHAR(200),
    "reported_amount" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "processed_amount" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "tds_amount" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "transaction_date" VARCHAR(30),
    "reconciliation_status" VARCHAR(40) NOT NULL DEFAULT 'unreviewed',
    "raw_json" TEXT,
    "created_at" TIMESTAMPTZ(6) DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ais_records_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "refund_records" (
    "id" SERIAL NOT NULL,
    "user_id" INTEGER NOT NULL,
    "assessment_year" VARCHAR(10) NOT NULL,
    "ack_number" VARCHAR(100),
    "status" VARCHAR(60) NOT NULL,
    "determined_amount" DOUBLE PRECISION,
    "source" VARCHAR(40) NOT NULL,
    "notes" TEXT,
    "checked_at" TIMESTAMPTZ(6) DEFAULT CURRENT_TIMESTAMP,
    "created_at" TIMESTAMPTZ(6) DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "refund_records_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "chat_sessions" (
    "id" SERIAL NOT NULL,
    "user_id" INTEGER NOT NULL,
    "title" VARCHAR(160) NOT NULL DEFAULT 'Tax Consultation',
    "assessment_year" VARCHAR(10) NOT NULL DEFAULT '2026-27',
    "created_at" TIMESTAMPTZ(6) DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "chat_sessions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "chat_messages" (
    "id" SERIAL NOT NULL,
    "session_id" INTEGER NOT NULL,
    "role" VARCHAR(20) NOT NULL,
    "content" TEXT NOT NULL,
    "tool_used" VARCHAR(80),
    "created_at" TIMESTAMPTZ(6) DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "chat_messages_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "audit_logs" (
    "id" SERIAL NOT NULL,
    "user_id" INTEGER,
    "action" VARCHAR(80) NOT NULL,
    "resource" VARCHAR(80),
    "detail" TEXT,
    "ip_address" VARCHAR(64),
    "created_at" TIMESTAMPTZ(6) DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "audit_logs_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "users_email_key" ON "users"("email");

-- CreateIndex
CREATE INDEX "ix_users_email" ON "users"("email");

-- CreateIndex
CREATE UNIQUE INDEX "tax_profiles_user_id_key" ON "tax_profiles"("user_id");

-- CreateIndex
CREATE INDEX "ix_filings_ack_number" ON "filings"("ack_number");

-- CreateIndex
CREATE UNIQUE INDEX "uq_filing_user_ay" ON "filings"("user_id", "assessment_year");

-- CreateIndex
CREATE UNIQUE INDEX "payments_txnid_key" ON "payments"("txnid");

-- CreateIndex
CREATE INDEX "ix_payments_status" ON "payments"("status");

-- CreateIndex
CREATE INDEX "ix_payments_txnid" ON "payments"("txnid");

-- CreateIndex
CREATE INDEX "ix_payments_idempotency_key" ON "payments"("idempotency_key");

-- CreateIndex
CREATE INDEX "ix_payments_payu_mihpayid" ON "payments"("payu_mihpayid");

-- CreateIndex
CREATE INDEX "ix_pan_verifications_user_id" ON "pan_verifications"("user_id");

-- CreateIndex
CREATE INDEX "ix_pan_verifications_pan" ON "pan_verifications"("pan");

-- CreateIndex
CREATE INDEX "ix_bank_accounts_user_id" ON "bank_accounts"("user_id");

-- CreateIndex
CREATE INDEX "ix_ais_records_user_id" ON "ais_records"("user_id");

-- CreateIndex
CREATE INDEX "ix_ais_records_ay" ON "ais_records"("assessment_year");

-- CreateIndex
CREATE INDEX "ix_refund_records_user_id" ON "refund_records"("user_id");

-- CreateIndex
CREATE INDEX "ix_refund_records_ay" ON "refund_records"("assessment_year");

-- CreateIndex
CREATE INDEX "ix_chat_sessions_user_id" ON "chat_sessions"("user_id");

-- CreateIndex
CREATE INDEX "ix_chat_messages_session_id" ON "chat_messages"("session_id");

-- CreateIndex
CREATE INDEX "ix_audit_logs_user_id" ON "audit_logs"("user_id");

-- CreateIndex
CREATE INDEX "ix_audit_logs_action" ON "audit_logs"("action");

-- AddForeignKey
ALTER TABLE "tax_profiles" ADD CONSTRAINT "tax_profiles_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "documents" ADD CONSTRAINT "documents_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "form16_imports" ADD CONSTRAINT "form16_imports_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "tax_computations" ADD CONSTRAINT "tax_computations_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "filings" ADD CONSTRAINT "filings_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "filings" ADD CONSTRAINT "filings_tax_computation_id_fkey" FOREIGN KEY ("tax_computation_id") REFERENCES "tax_computations"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "filings" ADD CONSTRAINT "filings_payment_id_fkey" FOREIGN KEY ("payment_id") REFERENCES "payments"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "payments" ADD CONSTRAINT "payments_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "payment_orders" ADD CONSTRAINT "payment_orders_payment_id_fkey" FOREIGN KEY ("payment_id") REFERENCES "payments"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "api_usage_logs" ADD CONSTRAINT "api_usage_logs_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "pan_verifications" ADD CONSTRAINT "pan_verifications_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "bank_accounts" ADD CONSTRAINT "bank_accounts_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ais_records" ADD CONSTRAINT "ais_records_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "refund_records" ADD CONSTRAINT "refund_records_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "chat_sessions" ADD CONSTRAINT "chat_sessions_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "chat_messages" ADD CONSTRAINT "chat_messages_session_id_fkey" FOREIGN KEY ("session_id") REFERENCES "chat_sessions"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "audit_logs" ADD CONSTRAINT "audit_logs_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
