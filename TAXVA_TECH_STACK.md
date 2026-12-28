# TAXVA Technology Stack & Architecture Reference

This document summarizes the active production technology stack implemented in the repository.

## 1. Frontend & Edge Delivery (`frontend/`)
- **Framework:** Next.js `16.3.5` (App Router, `output: 'standalone'`) with React `19.2.8` and TypeScript `5`.
- **Styling & Animation:** Tailwind CSS v4 (`@tailwindcss/postcss`), Manrope (headings) + Inter (body/UI) typography, Framer Motion `13.4.0`, Lucide Icons `1.47.0`.
- **Performance & Security Controls:**
  - Volatile token-scoped request deduplication and private memory cache ([frontend/lib/request-cache.ts](./frontend/lib/request-cache.ts)) preventing duplicate concurrent `/api/profile` and `/api/itr/workflow` fetches.
  - Dynamic client-only loading for the interactive AI chatbot island ([frontend/components/HomeChatbotIsland.tsx](./frontend/components/HomeChatbotIsland.tsx)).
  - Security headers (`X-Content-Type-Options`, `X-Frame-Options`, `Referrer-Policy`, `Permissions-Policy`) configured in [frontend/next.config.ts](./frontend/next.config.ts).
- **Direct Next.js API Layer:**
  - Prisma `6.19.3` backed by **Neon PostgreSQL**.
  - Next.js `nodejs` auth parity endpoints ([frontend/app/api/auth](./frontend/app/api/auth)): `/login`, `/register`, `/google`, `/logout`, `/change-password`, `/me`, protected by sliding-window rate limiting, constant-time dummy password verification, and `AuditLog` persistence.

## 2. Backend Core (`backend/`)
- **API Framework:** FastAPI + Uvicorn + Pydantic v2 + SQLAlchemy ORM (psycopg3 on PostgreSQL / SQLite for isolated tests).
- **Authentication & RBAC:** HS256 JWT (`PyJWT` / `jose`) with per-user `token_version` revocation, `passlib[bcrypt]`, Google OAuth ID token verification (`google-auth`), and role-based dependencies (`require_roles` in [backend/app/core/rbac.py](./backend/app/core/rbac.py)).
- **Rate Limiting & Observability:**
  - SlowAPI global throttling + memory-bounded sliding-window `rate_limit_dep` ([backend/app/main_limiter.py](./backend/app/main_limiter.py)).
  - `RequestContextMiddleware` assigning `X-Request-ID`, recording `X-Response-Time-Ms`, and emitting PII-masked logs.
  - Centralized `AuditLog` writer ([backend/app/core/audit.py](./backend/app/core/audit.py)) and admin diagnostics ([backend/app/routers/admin.py](./backend/app/routers/admin.py)).
- **Deterministic Income Tax Engine:** Versioned AY-specific `Decimal` tax calculator ([backend/app/tax_engine](./backend/app/tax_engine)) supporting Old vs New regimes, rebate 87A, surcharge, marginal relief, cess, and ITR-1/ITR-2/ITR-4 recommendations.
- **Document Processing:** PDF text extraction (`pypdf`, `pdfplumber`) for multi-employer Form 16, Form 26AS, and AIS/TIS (JSON, CSV, PDF) statements with duplicate hash checks.
- **External Integrations (Credential-Gated):**
  - **PayU Payment Gateway:** Configurable `test`/`prod` mode with SHA-512 hash signing, `with_for_update()` callback idempotency, server-to-server `verify_payment`, and downloadable GST PDF receipts.
  - **Sandbox ERI / KYC:** Integrated cleanly via [backend/app/services/eri_service.py](./backend/app/services/eri_service.py); falls back transparently to validated JSON export and user-recorded acknowledgements when enterprise ERI endpoints/credentials are absent.
  - **Gemini AI Advisor:** PII-redacted contextual tax chat via `google-generativeai` (`gemini-2.0-flash`) wired to deterministic backend tax simulation tools.
