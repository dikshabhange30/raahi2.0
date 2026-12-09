# Raahi 2.0 — City & Community Connection Platform

**A new city. A familiar feeling.**

Raahi is a community-building and social connection platform built for students, interns, working professionals, and newcomers relocating to new cities. Users discover hyper-local circles by city and preferred language, participate in structured discussions and Q&A, chat in real time with fellow members, and start communities of their own.

---

## Core Architecture & Governance Highlights

1. **Unified Identity with Dual Workspaces (Joiner & Creator Modes):**
   - A single verified account can join up to **6 communities** and create up to **4 communities** on the free tier.
   - Community ownership is tracked independently from memberships, so creating a community never reduces a user's 6 joining slots.
2. **Community Eligibility & Privacy Boundaries:**
   - Supports `unisex`, `male_only`, `female_only`, and `non_binary_only` communities enforced at the database and API layers, alongside a controlled gender-correction review workflow.
   - Private 1-on-1 messaging unlocks only after mutual **Help Request** acceptance; community owners cannot view private 1-on-1 chats.
   - Every community includes a real-time **Community Group Chat** room accessible to active members, moderators, and the creator.
3. **Tamper-Proof Safety Reporting & Isolated Platform Control:**
   - Routine content reports route to community moderators, whereas complaints targeting a **Community Owner**, a **Community**, or a private message bypass local admins and route directly to **Raahi Platform Safety**.
   - The Platform Owner & Staff Control Center (`/platform-control`) is lazy-loaded, hidden from public navigation, guarded by server-side RBAC permissions, and backed by immutable PostgreSQL audit logs.
4. **Provider-Independent Subscriptions & Entitlements:**
   - Decoupled `BasePaymentProvider` interface (`MockPaymentProvider` with HMAC-SHA256 webhook signature verification and replay-safe idempotency).
   - Add-on passes expand creator or joiner slots independently; graceful expiry reverts capacity to base limits without deleting existing communities or memberships.
5. **SQL + Pandas + NumPy Analytics Engine:**
   - Pre-aggregated daily snapshot tables (`community_daily_metrics`, `platform_daily_metrics`) combined with Pandas time-series resampling (7-day rolling averages, peak activity hours, city/language distributions) and NumPy statistical scoring (`0–100` Community Health Score and P50/P90 safety resolution SLAs).

---

## Tech Stack

- **Backend:** Python, FastAPI, SQLAlchemy 2.0, PostgreSQL, Alembic, PyJWT, Passlib (Argon2/Bcrypt), WebSockets, Pandas, NumPy, Pytest
- **Frontend:** React 19, Vite, React Router, Axios (with automatic JWT refresh interceptors), Tailwind CSS v4, Lucide Icons
- **Design System:** Warm Indian Editorial palette (*Deep Jamun*, *Old Paper*, *Terracotta*, *Sage Olive*, *Muted Haldi*, *Sandstone*) paired with *Fraunces* and *DM Sans* typography.

---

## Local Setup & Running the Project

### 1. Prerequisites
- Python 3.11+
- Node.js 18+
- PostgreSQL 15+ (with a database named `raahi2_db`)

### 2. Backend Setup (`backend/`)
```powershell
cd backend
python -m venv venv
.\venv\Scripts\activate
pip install -r requirements.txt
copy .env.example .env
# Update DATABASE_URL and JWT_SECRET_KEY inside backend/.env
alembic upgrade head
python -m app.db.seed
uvicorn app.main:app --reload