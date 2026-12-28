# TAXVA — Technical Architecture & Production Operations Guide

## 1. Design Principles
- **Separation of Concerns:** UI presentation (`frontend/app`, `frontend/components`), edge API auth parity (`frontend/app/api`), business services & deterministic tax calculations (`backend/app/services`, `backend/app/tax_engine`), and ORM persistence (`backend/app/models`, `frontend/prisma/schema.prisma`) remain cleanly decoupled.
- **Source of Truth:** The backend PostgreSQL database (Neon in cloud environments) stores all user profiles, tax drafts, computations, payment orders, filing states, AI sessions, and audit trails. Browser `localStorage` is hydrated strictly from authenticated API responses and wiped on user switch or logout.
- **Zero Financial Guesswork:** All income tax amounts use Python `Decimal` math inside version-controlled rules per assessment year (`docs/TAX_RULES.md`), never LLM arithmetic.

## 2. Database & Reliability
- **Connection Pooling:** PostgreSQL connections use `pool_pre_ping=True`, `pool_recycle=300`, `pool_size=5`, `max_overflow=10`, `pool_timeout=30`, and `connect_timeout=10` ([backend/app/database.py](./backend/app/database.py)).
- **Composite Indexing:** Both Prisma (`schema.prisma`) and SQLAlchemy (`db_migrations_indexes.py`) maintain composite indexes on `(user_id, assessment_year)`, `(user_id, file_hash)`, and `(user_id, created_at)` across hot taxpayer tables.
- **Concurrency & Idempotency:** Payment settlement callbacks use row locking (`with_for_update()` on PostgreSQL) plus `idempotency_key` deduplication; ITR submissions serialize per `(user_id, assessment_year)` via non-blocking mutex locks to prevent duplicate upstream submissions.
- **Migrations & Backups:**
  - Validate Prisma schema changes with `npx prisma validate` and push non-destructively via `npx prisma db push`.
  - Additive backend migrations in `db_migrations.py` and `db_migrations_indexes.py` run idempotently on startup without touching existing data.
  - Enable Neon Point-in-Time Restore (PITR) and verify logical dumps before production upgrades.

## 3. Security & Compliance Controls
- Strict CORS origin allowlist + regex restricted to project Vercel deployments.
- Response security headers (`X-Content-Type-Options`, `X-Frame-Options`, `X-XSS-Protection`, `Referrer-Policy`, `Permissions-Policy`, `Strict-Transport-Security`).
- `AuditLog` tracking across login, registration, Google auth, logout, password rotation, PAN verification, AIS reconciliation, PayU payment lifecycle, and ITR submission/e-verification with PAN/secret masking (`mask_sensitive_text`).
- Prompt-injection filtering and PII stripping before context reaches Gemini AI (`chat.py`).
- Global validation (`422`) and unhandled exception (`500`) handlers returning `{detail, request_id}` without leaking tracebacks or SQL details.

## 4. API Modules Overview

| Prefix | Router / Route Group | Key Capabilities |
|---|---|---|
| `/api/auth` | FastAPI `auth.py` + Next.js `/api/auth/*` | Register, login, Google GIS OAuth, `/me`, `/logout`, `/change-password` |
| `/api/profile` | `profile.py` | Taxpayer profile, multi-employer summary, bank accounts, confirm/reset draft, ITR JSON & computation PDF export |
| `/api/upload` | `upload.py` | Multi-document upload, encrypted PDF handling, Form 16/26AS extraction, download, delete |
| `/api/tax` | `tax.py` + `tax_engine` | AY-specific Old vs New tax computation, optimizer scenario simulation |
| `/api/itr` | `itr.py` | Workflow state machine, PAN verification, preflight checks, ERI submit/e-verify, manual acknowledgement, refund status |
| `/api/payment` | `payment.py` | Plan catalog, PayU checkout initiation, SHA-512 callbacks, S2S `verify_payment`, receipt PDF |
| `/api/ais` | `ais.py` | AIS JSON/CSV/PDF import, paginated record query (`limit`/`offset`), reconciliation, confirmation |
| `/api/chat` | `chat.py` | Paginated chat sessions, PII-safe Gemini CA guidance, deterministic simulation tools |
| `/api/admin` | `admin.py` | Admin-only (`role="admin"`) audit log browser and system readiness summary |
| `/health*` | `main.py` & Next.js `/api/health/db` | Liveness (`/health`), DB connectivity (`/health/db`), integration readiness (`/health/ready`) |
