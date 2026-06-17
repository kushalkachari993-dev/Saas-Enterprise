# AI Multi-Tenant Business Management SaaS

This workspace contains a working local MVP demo for a Zoho-like SaaS platform aimed first at natural rubber traders and designed to expand to tea traders, warehouses, wholesalers, distributors, and similar businesses.

## What is included

- A runnable browser prototype in `index.html`
- A no-install Node backend in `server.js`
- A FastAPI/PostgreSQL backend foundation in `backend/`
- JSON database persistence in `data/db.json`
- Responsive signup, dashboard, team, customer, product, price, inventory, order, payment, notification, report, audit, public page, and super-admin screens
- Tenant-aware sample data in `app.js`
- Browser local-storage persistence with a reset control
- Postgres schema draft in `docs/schema.sql`
- FastAPI-style endpoint map in `docs/api-outline.md`

## Run

Working backend demo:

```bash
node server.js
```

Then open:

```text
http://localhost:4173
```

FastAPI-connected frontend:

Start the Node static server and the FastAPI backend, then open:

```text
http://localhost:4173/fastapi.html
```

This page talks to `http://localhost:8000` by default and uses real `/auth`, `/tenants/current`, `/customers`, `/products`, `/daily-prices`, `/suppliers`, `/inventory`, `/purchase-orders`, `/sales-orders`, and `/payments` API calls.

Static prototype fallback:

Open `index.html` directly in a browser.

No package install is required for this prototype.

FastAPI backend foundation:

```bash
cd backend
python -m venv .venv
.venv\Scripts\activate
pip install -r requirements.txt
copy .env.example .env
alembic upgrade head
python scripts\seed.py
uvicorn app.main:app --reload
```

Browser E2E test:

```bash
cd backend
docker compose up -d postgres redis
alembic upgrade head
cd ..
npm install
npx playwright install chromium
npm run test:e2e
```

The Playwright suite starts the FastAPI backend on `127.0.0.1:8010`, serves `fastapi.html` on `127.0.0.1:4174`, logs in with the demo account, verifies plan usage, creates a customer through the UI, and logs out.

## MVP Modules

- Business signup and tenant workspace
- Tenant-locked login simulation for business users
- Server-side tenant scoping for API reads and writes
- Role-aware tenant dashboard
- Staff invitation and role permissions
- Customer management
- Product and commodity management
- Daily price management with price trend
- Supplier management
- Inventory batches and stock movements
- Purchase order entry that creates inventory
- Sales order entry that reserves and dispatches stock
- Payment ledger with summary, edit, mark-paid, delete, and timeframe filter
- AI message generator mock
- Notification send history mock
- Inventory and low-stock tracking
- Purchase and sales order overview
- Payment tracking with AI follow-up draft
- Reports and AI risk summary
- Audit log for important actions
- Public business page preview
- Super-admin tenant list

## Tenant Access Rule

Business owners, managers, staff, sales executives, warehouse operators, and customers can only see records for their own tenant workspace. Only the platform Super Admin can switch between tenants or view the all-tenant admin panel.

In backend mode, the server ignores client-supplied `tenantId` for normal business users and derives the tenant from the logged-in user. This is the first real tenant-isolation step.

## Architecture Target

The intended production architecture is:

- Next.js frontend
- FastAPI backend API
- PostgreSQL database
- Background worker for notification delivery, retry, and AI summaries
- Optional Redis for queues, rate limits, and cache
- WhatsApp/SMS/email providers
- AI provider for generated business messages and summaries

The current prototype is intentionally static so the product flow can be reviewed before committing to service boundaries.

## GitHub

This repo includes GitHub Actions CI at `.github/workflows/ci.yml`.

Before pushing, make sure local secrets are not committed. `backend/.env`, logs, `node_modules`, and Playwright artifacts are ignored. See `docs/github-ready.md` for first-push steps and deployment notes.
