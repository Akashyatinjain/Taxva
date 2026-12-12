# 🚀 TAXVA - The AI-First Tax Filing Platform

> [!IMPORTANT]
> **🏢 PRIVATE ENTERPRISE SOFTWARE — NOT A PERSONAL REPOSITORY**
> 
> **CONFIDENTIALITY & OFFICIAL HANDOVER NOTICE:**  
> This repository contains proprietary, production-grade commercial software for the **TAXVA** platform.
> * **Project Status:** Enterprise Production Handover Phase.
> * **Nature:** Proprietary Enterprise Intellectual Property (Not a personal, hobby, or open-source project).
> * **Ownership:** See [LICENSE](./LICENSE) for the existing ownership and usage terms.
> * **Restrictions:** Unauthorized cloning, downloading, distribution, copying, or forking is strictly prohibited under applicable corporate copyright and trade secret laws.

[![Next.js](https://img.shields.io/badge/Next.js-16-black?logo=next.js)](https://nextjs.org/)
[![FastAPI](https://img.shields.io/badge/FastAPI-0.103-009688?logo=fastapi)](https://fastapi.tiangolo.com/)
[![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS-3.3-38B2AC?logo=tailwind-css)](https://tailwindcss.com/)
[![Gemini AI](https://img.shields.io/badge/AI-Google_Gemini-4285F4?logo=google)](https://deepmind.google/technologies/gemini/)
[![Enterprise License](https://img.shields.io/badge/License-Proprietary_Enterprise-red)](./LICENSE)
[![Status](https://img.shields.io/badge/Status-Handover_Ready-blue)]()

TAXVA is a modern, highly-automated tax filing and optimization platform designed to replace complex, form-heavy tax filing experiences with an intelligent, conversational workflow. Built for the Indian market, it streamlines the ITR filing process using AI to automatically parse documents, detect capital gains, and maximize deductions.

**🔗 [View Technical Architecture & Tech Stack](./TAXVA_TECH_STACK.md)**

## ✨ Key Features

*   **🤖 AI Document Parsing:** Upload any Form 16 (PDF) and our Gemini-powered engine flawlessly extracts gross salary, 80C deductions, and TDS without relying on rigid OCR templates.
*   **🏦 Live Gov Integration:** Secure PAN verification and Form 26AS/AIS prefill data fetching via Aadhaar OTP (Powered by Cashfree/Setu ERI Sandbox).
*   **💼 The "Trust & Transact" Funnel:** A high-converting onboarding flow that offers ITR-1 for free to drive acquisition, while intelligently detecting Capital Gains to trigger a premium upgrade (ITR-2/3) or an Expert CA upsell.
*   **🧑‍⚖️ Digital CA Chatbot:** A fully integrated AI tax assistant available 24/7 to answer specific tax queries based on the user's uploaded data.
*   **📊 ClearTax-Style Review Dashboard:** A beautifully designed, tabbed review interface (Personal, Income, Deductions, Taxes Paid) that builds user trust before final submission.

## 🛠️ Tech Stack

*   **Frontend:** Next.js 16 (App Router), React, Tailwind CSS, Framer Motion, Google Identity Services.
*   **Backend:** FastAPI (Python), SQLAlchemy, SQLite/PostgreSQL, PyJWT.
*   **Deployment:** Vercel (Frontend), Render (Backend).

## 🚀 Quick Start (Local Development)

### 1. Start the Backend (FastAPI)
```bash
cd backend
python -m venv venv
source venv/Scripts/activate  # On Windows
pip install -r requirements.txt
uvicorn app.main:app --reload --port 8000
```
Copy `backend/.env.example` to `backend/.env` and configure `JWT_SECRET_KEY` and `GOOGLE_CLIENT_ID` before starting the backend. Set the same Google OAuth Web Client ID as the frontend NEXT_PUBLIC_GOOGLE_CLIENT_ID. Set `GEMINI_API_KEY`, `EXTERNAL_API_KEY`, and `EXTERNAL_API_SECRET` for the integrations you use.

To enable PayU checkout, set `PAYU_KEY` and `PAYU_SALT` in the backend environment. On a deployment, set `BACKEND_URL` and `FRONTEND_URL` to the public HTTPS origins for the API and app.

### 2. Start the Frontend (Next.js)
```bash
cd frontend
npm install
npm run dev
```
*Note: Create a `.env.local` file with `NEXT_PUBLIC_API_URL=http://localhost:8000`.*

---

## 🛡️ Repository Protection & Git Maintenance Guide

Follow these steps to legally protect your codebase, disable unauthorized forking/copying on GitHub, and safely manage git operations.

### 1. How to Add a Proprietary License (Prevent Copying Legally)
By default, repositories without a license or with open-source licenses (like MIT) permit copying. To make your project strictly proprietary (**All Rights Reserved**):

1. In the root directory of your repository, create a file named `LICENSE`:
   ```text
   Copyright (c) 2026 Devendra (TAXVA Platform). All Rights Reserved.

   CONFIDENTIAL AND PROPRIETARY.
   Unauthorized copying, modification, distribution, transmission, or reproduction 
   of this software, via any medium, is strictly prohibited without the express 
   written consent of the copyright owner.
   ```
2. Commit and push the `LICENSE` file:
   ```bash
   git add LICENSE
   git commit -m "docs: add proprietary all rights reserved license"
   git push origin main
   ```

---

### 2. How to Stop People From Forking & Copying Your Code

To prevent anyone from copying, downloading, or forking your repository:

#### Option A: Disable Forking on GitHub (Keep Repo Public, But Block Forking)
1. Go to your GitHub repository: `https://github.com/Devendra2306/<repo-name>`
2. Click on **Settings** (top right tab of your repository).
3. Under **General**, scroll down to the **Features** section.
4. Locate **Allow forking** and **uncheck** the box:
   - `[ ] Allow forking`
   - *Result: The "Fork" button is completely disabled for external users.*

#### Option B: Make the Repository Private (100% Secure from Copying)
1. In repository **Settings** -> scroll down to the **Danger Zone** at the very bottom.
2. Under **Change repository visibility**, click **Change visibility**.
3. Select **Make private** and confirm.
   - *Result: Only you and invited collaborators can view, clone, or copy the code.*

#### Option C: How to Close or Reject Fork Pull Requests
If someone has already forked or opened an unauthorized Pull Request (PR):
1. Navigate to the **Pull requests** tab on GitHub.
2. Click on the unwanted Pull Request from the fork.
3. Scroll to the bottom comment box and click **Close pull request** (or **Close with comment**).
4. *(Optional)* Block the user: Click on their username -> click `...` on their profile -> **Block or report user**.

#### Option D: Remove Unauthorized Clones (DMCA Takedown)
If an unauthorized public copy/fork of your proprietary code already exists:
- Submit a formal GitHub DMCA Takedown request at: [GitHub DMCA Takedown Policy](https://support.github.com/contact/dmca-takedown) specifying your original copyright.

---

### 3. How to Safely Git Pull & Sync Changes

To pull the latest updates from the remote repository without losing your local work:

#### Standard Git Pull:
```bash
git pull origin main
```

#### Safe Git Pull (with Local Uncommitted Changes):
If you have work in progress that is not yet committed:
```bash
# 1. Stash your current changes
git stash

# 2. Pull the latest commits from GitHub
git pull --rebase origin main

# 3. Re-apply your stashed changes
git stash pop
```

#### If Merge Conflicts Occur:
```bash
# Check files with conflicts
git status

# After resolving conflicting lines in your editor:
git add <resolved-file>
git rebase --continue    # (or git commit if standard merge)
```

---

## 🧪 Automated Testing & Concurrency Verification

### Run Standard Test Suite (SQLite & Unit Tests)
```bash
cd backend
python -m pytest tests -q
```

### Running Concurrency Tests (PostgreSQL)

Multi-worker locking is designed for PostgreSQL using `SELECT ... FOR UPDATE` and a database-level `UniqueConstraint("user_id", "assessment_year")`. Standard test runs execute against SQLite in-memory, where `SELECT FOR UPDATE` is ignored and threading behavior differs from a production multi-worker deployment.

To verify the live 8-worker race condition test against an actual PostgreSQL database:

```bash
# 1. Start a temporary PostgreSQL test container on port 5433
docker run -d --name pg-test -e POSTGRES_PASSWORD=test -e POSTGRES_DB=test -p 5433:5432 postgres:16-alpine

# 2. Run the PostgreSQL concurrency test with the test database URL
cd backend
TEST_POSTGRES_URL="postgresql://postgres:test@localhost:5433/test" python -m pytest tests/test_postgres_concurrency.py -v

# 3. Stop and clean up the container
docker rm -f pg-test
```
*(Note: When `TEST_POSTGRES_URL` is unset, this test is skipped automatically so local and offline test runs remain fast and dependency-free.)*

#### Continuous Integration (CI)
When setting up CI (e.g. GitHub Actions in `.github/workflows/ci.yml`), configure a PostgreSQL service container:

```yaml
services:
  postgres:
    image: postgres:16-alpine
    env:
      POSTGRES_PASSWORD: test
      POSTGRES_DB: test
    ports:
      - 5433:5432
    options: >-
      --health-cmd pg_isready
      --health-interval 10s
      --health-timeout 5s
      --health-retries 5

steps:
  - name: Run PostgreSQL Concurrency Test
    env:
      TEST_POSTGRES_URL: postgresql://postgres:test@localhost:5433/test
    run: |
      cd backend
      python -m pytest tests/test_postgres_concurrency.py -v
```

---

## 📋 Corporate Handover & Contact Information

TAXVA is the platform name for **TAXVA BUSINESS SOLUTION PRIVATE LIMITED**.

* **Author & Engineering Lead:** Devendra (`devdiwakar27@gmail.com` / GitHub: [`Devendra2306`](https://github.com/Devendra2306))
* **Classification:** Proprietary Enterprise Asset (Strictly Non-Public / Handover Ready)

---
#   T a x v a  
 #   T a x v a  
 