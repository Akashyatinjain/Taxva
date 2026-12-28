# TAXVA — Enterprise Indian Income Tax Filing & Compliance Platform

> [!IMPORTANT]
> **PRIVATE ENTERPRISE SOFTWARE — NOT A PERSONAL REPOSITORY**
>
> **CONFIDENTIALITY & OFFICIAL HANDOVER NOTICE:**
> This repository contains proprietary, production-grade commercial software for the **TAXVA** platform.
> - **Project Status:** Enterprise Production Readiness.
> - **Nature:** Proprietary Enterprise Intellectual Property.
> - **Ownership:** See [LICENSE](./LICENSE) for ownership and usage terms.
> - **Restrictions:** Unauthorized cloning, downloading, distribution, copying, or forking is strictly prohibited under applicable corporate copyright and trade secret laws.

---

## Overview

TAXVA (`TAXVA BUSINESS SOLUTION PRIVATE LIMITED`) is a full-stack Indian Income Tax Return (ITR) preparation, optimization, reconciliation, checkout, and filing platform built with a **Next.js App Router** frontend (`frontend/`) and a **FastAPI** backend (`backend/`) backed by **Neon PostgreSQL** (via both **Prisma** and **SQLAlchemy**).

---

## Architecture & Core Modules

| Layer | Technologies & Implementation | Location |
|---|---|---|
| **Frontend UI** | Next.js 16.3, React 19, TypeScript, Tailwind CSS v4, Framer Motion, Lucide Icons | [frontend/app](./frontend/app), [frontend/components](./frontend/components) |
| **Frontend Auth & DB Parity** | Next.js App Router API routes (`nodejs`), Prisma ORM (`@prisma/client`), `jose` HS256 JWT, `bcryptjs`, Google Identity Services JWKS verification | [frontend/app/api/auth](./frontend/app/api/auth), [frontend/prisma/schema.prisma](./frontend/prisma/schema.prisma) |
| **Backend API Server** | FastAPI modular monolith, SlowAPI + sliding-window memory-bounded dependency rate limiter, `X-Request-ID` tracing, RBAC (`require_roles`) | [backend/app/main.py](./backend/app/main.py), [backend/app/routers](./backend/app/routers) |
| **Deterministic Tax Engine** | Assessment-year versioned Python `Decimal` slab, rebate (87A), surcharge, marginal relief, cess, Old vs New comparison | [backend/app/tax_engine](./backend/app/tax_engine), [docs/TAX_RULES.md](./docs/TAX_RULES.md) |
| **Document Parsers** | Deterministic + fallback Form 16 (up to 5 employers), Form 26AS, AIS/TIS (JSON/CSV/PDF) parsers | [backend/app/parsing](./backend/app/parsing) |
| **AI Tax Studio** | PII-redacted, prompt-injection hardened Gemini 2.0 Flash advisor + deterministic tool simulator | [backend/app/routers/chat.py](./backend/app/routers/chat.py) |
| **Payments** | PayU Checkout (`test` and `prod` environments), SHA-512 forward/reverse hash verification, server-to-server `verify_payment`, idempotency, GST PDF receipts | [backend/app/routers/payment.py](./backend/app/routers/payment.py) |
| **Observability & Audit** | `AuditLog` persistence across auth, PAN verification, AIS reconciliation, payment initiation/settlement, and ITR filing | [backend/app/core/audit.py](./backend/app/core/audit.py), [backend/app/routers/admin.py](./backend/app/routers/admin.py) |

---

## Folder Structure

```text
Taxva/
├── .github/workflows/ci.yml                 # Automated CI (compileall, pytest, Prisma validate, tsc, eslint, next build)
├── docker-compose.yml                       # Local containerized Postgres, Redis, and FastAPI services
├── backend/
│   ├── app/
│   │   ├── core/                            # Audit logger, RBAC guards, JWT/bcrypt security, AY utilities
│   │   ├── models/                          # SQLAlchemy ORM models with composite indexes
│   │   ├── parsing/                         # Form 16, multi-employer merge, AIS/26AS parsers
│   │   ├── routers/                         # auth, profile, upload, tax, itr, payment, ais, chat, admin
│   │   ├── services/                        # ERI adapter, PayU signer, workflow state machine, PDF export
│   │   ├── tax_engine/                      # Assessment-year specific Income Tax rules & calculator
│   │   ├── db_migrations.py                 # Additive schema column migrations
│   │   ├── db_migrations_indexes.py         # Idempotent composite index creation
│   │   └── main.py                          # FastAPI app, middleware, exception handlers, health probes
│   └── tests/                               # Pytest unit, concurrency, tax rule, security, and E2E suite
├── frontend/
│   ├── app/                                 # Public marketing pages, auth pages, and authenticated workspace
│   ├── app/api/auth/                        # Next.js Prisma auth endpoints (login, register, google, logout, change-password, me)
│   ├── components/                          # Brand Logo, UI primitives, lazy-loaded AI Chatbot
│   ├── lib/                                 # Request cache, auth client, workflow state hooks, PayU helpers
│   └── prisma/schema.prisma                 # Canonical PostgreSQL schema synchronized with SQLAlchemy models
└── docs/                                    # Sandbox endpoint verification, tax rules ledger, launch notes
```

---

## Authentication & Authorization Overview

- **Email / Password:** Passwords hashed with bcrypt (12 rounds). Constant-time dummy verification is enforced on unknown login emails to eliminate timing-based user enumeration.
- **Google Sign-In:** Direct Google Identity Services (GIS) ID token verification via Google JWKS public keys (`jose` / `google-auth`), strictly requiring `email_verified=true` and matching `GOOGLE_CLIENT_ID`. Firebase is not used.
- **Session Revocation:** Every user maintains a `token_version` counter in `users`. Both `POST /api/auth/logout` and `POST /api/auth/change-password` increment `token_version`, immediately invalidating all older JWTs across FastAPI and Next.js API routes.
- **RBAC:** User roles (`user`, `ca`, `admin`) are stored server-side. Administrative observability endpoints (`/api/admin/audit-logs`, `/api/admin/system-status`) enforce `require_roles("admin")`.

---

## Local Setup & Development

### 1. Prerequisites
- Python 3.13+
- Node.js 20+ and npm
- PostgreSQL database (Neon serverless PostgreSQL or local Docker via `docker-compose.yml`)

### 2. Environment Configuration
Never commit `.env` or `.env.local` files containing real credentials. Copy the provided templates:
- Root/Docker: `.env.production.example` -> `.env.production`
- Backend: `backend/.env.example` -> `backend/.env`
- Frontend: `frontend/.env.example` -> `frontend/.env` and `frontend/.env.local`

Required variables include `DATABASE_URL`, `JWT_SECRET_KEY` (minimum 32 random chars matching across frontend and backend), `GOOGLE_CLIENT_ID`, `NEXT_PUBLIC_GOOGLE_CLIENT_ID`, `NEXT_PUBLIC_API_URL`, `FRONTEND_URL`, and optional service keys (`GEMINI_API_KEY`, `PAYU_KEY`, `PAYU_SALT`, `EXTERNAL_API_KEY`, `EXTERNAL_API_SECRET`, `SENTRY_DSN`).

### 3. Database Setup & Migrations
```bash
# Sync Prisma schema to Neon / PostgreSQL
cd frontend
npx prisma validate
npx prisma db push
```
FastAPI automatically creates missing tables, applies additive column upgrades (`db_migrations.py`), and ensures composite query indexes (`db_migrations_indexes.py`) on startup.

**Backup & Recovery:** Enable Neon Point-in-Time Restore (PITR) / branch snapshots before schema updates, and take periodic logical backups using `pg_dump "$DATABASE_URL" -Fc -f taxva_backup.dump`.

### 4. Running Locally
```bash
# Terminal 1: FastAPI Backend
cd backend
.\venv\Scripts\activate      # On Linux/macOS: source venv/bin/activate
uvicorn app.main:app --reload --port 8000

# Terminal 2: Next.js Frontend
cd frontend
npm install
npm run dev
```

---

## Testing, Linting & Build Verification

```bash
# Backend unit, integration, concurrency, tax rules, and security suite
cd backend
.\venv\Scripts\python.exe -m pytest tests -q

# Frontend Prisma, TypeScript, ESLint, and production Next.js build
cd frontend
npx prisma validate
npx tsc --noEmit
npm run lint
npm run build
```

---

## Health Probes & Troubleshooting

| Endpoint | Purpose |
|---|---|
| `GET /health` | Basic FastAPI process liveness |
| `GET /health/db` | Direct SQLAlchemy PostgreSQL/SQLite connectivity check |
| `GET /health/ready` | Database + JWT, Google OAuth, and PayU configuration readiness |
| `GET /api/health/db` (Next.js) | Prisma + Neon PostgreSQL connection check |

- **Google OAuth `origin_mismatch` (400):** Add the exact scheme + domain (`http://localhost:3000` and your deployed Vercel origin) to **Authorized JavaScript origins** in Google Cloud Console.
- **ITR E-Filing HTTP 501 / Unavailable:** Set `DEMO_MODE=false` in production; live e-Filing / Aadhaar e-Verify / Sandbox PAN KYC depend on active ERI / Sandbox API credentials and approved endpoint paths documented in [docs/SANDBOX_ENDPOINTS.md](./docs/SANDBOX_ENDPOINTS.md). Manual JSON export and acknowledgement recording remain available when external ERI credentials are absent.
