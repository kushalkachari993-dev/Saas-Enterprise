# TradeOS FastAPI Backend

This is the first real backend foundation for the multi-tenant SaaS.

## What It Implements

- FastAPI application structure
- PostgreSQL-ready SQLAlchemy models
- Tenant membership model
- Demo JWT-compatible auth flow
- Password reset and logged-in password change endpoints
- Database-backed background jobs and notification worker foundation
- Notification delivery provider layer with mock and SMTP email support
- OpenAI-compatible AI provider integration with deterministic fallback
- Tenant-scoped dependencies
- Server-side tenant isolation for business users
- First CRUD APIs:
  - Auth
  - Current tenant
  - Customers
  - Products
  - Daily prices
  - Suppliers
  - Inventory batches
  - Stock movements
  - Inventory summary
  - Purchase orders with automatic stock-in
  - Sales orders with stock reservation and dispatch stock-out
  - Payment ledger and payment summary

## Run Locally

Python is not available in this sandbox, but on a normal machine:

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

Set `DATABASE_URL` in `.env` to a PostgreSQL database:

```text
postgresql+psycopg://tradeos:tradeos@localhost:5432/tradeos
```

For quick local Postgres and Redis:

```bash
docker compose up -d postgres redis
```

## Production Environment

Required variables:

```text
APP_NAME=TradeOS API
ENVIRONMENT=production
DATABASE_URL=postgresql+psycopg://USER:PASSWORD@HOST:5432/DBNAME
JWT_SECRET=<at least 32 random characters>
JWT_ALGORITHM=HS256
ACCESS_TOKEN_EXPIRE_MINUTES=1440
AUTH_COOKIE_NAME=tradeos_access_token
AUTH_COOKIE_SECURE=true
AUTH_COOKIE_SAMESITE=lax
CSRF_COOKIE_NAME=tradeos_csrf_token
CSRF_HEADER_NAME=x-csrf-token
CSRF_COOKIE_SECURE=true
CSRF_ENABLED=true
REDIS_URL=rediss://USER:PASSWORD@HOST:6379/0
RATE_LIMIT_BACKEND=redis
AI_RATE_LIMIT_BACKEND=redis
JOB_QUEUE_BACKEND=redis
JOB_QUEUE_NAME=tradeos:jobs
CORS_ORIGINS=https://your-frontend.example.com
AI_PROVIDER=openai
OPENAI_API_KEY=<provider key>
OPENAI_MODEL=gpt-5.5
OPENAI_TIMEOUT_SECONDS=20
NOTIFICATION_DELIVERY_PROVIDER=mock
SMTP_HOST=
SMTP_PORT=587
SMTP_FROM_EMAIL=
```

In production the app refuses to start if `JWT_SECRET` is still `change-this-in-production` or shorter than 32 characters.
Browser auth uses an `HttpOnly` session cookie. Production must set `AUTH_COOKIE_SECURE=true` so cookies are only sent over HTTPS.
Cookie-authenticated browser writes require CSRF protection. Production must keep `CSRF_ENABLED=true` and set `CSRF_COOKIE_SECURE=true`.
Production also requires Redis-backed rate limits, AI limits, and job queue signaling by setting `RATE_LIMIT_BACKEND=redis`, `AI_RATE_LIMIT_BACKEND=redis`, `JOB_QUEUE_BACKEND=redis`, and `REDIS_URL`.
Development uses Docker Redis at `redis://localhost:6379/0`. When deploying, replace that with your Upstash Redis URL, usually a TLS `rediss://...` URL from the Upstash dashboard.
If `AI_PROVIDER=openai`, production also requires `OPENAI_API_KEY`.
If `NOTIFICATION_DELIVERY_PROVIDER=smtp`, production requires `SMTP_HOST` and `SMTP_FROM_EMAIL`.

## Docker Deploy

Build the backend image:

```bash
docker build -t tradeos-api .
```

Run it:

```bash
docker run --env-file .env -p 8000:8000 tradeos-api
```

The container command runs `alembic upgrade head` before starting Uvicorn.

## Background Worker

Notifications are queued as durable database jobs. Run a worker process alongside the API:

```bash
python -m app.worker
```

For a one-shot local run:

```bash
python -m app.worker --once
```

The worker processes `send_notification` jobs, sends each recipient through the configured delivery provider, writes provider message IDs/errors to notification logs, and records retry/failure state for job errors.

## Notification Delivery

Delivery uses `NOTIFICATION_DELIVERY_PROVIDER`.

- `mock` is the default and records successful mock provider IDs without sending real messages.
- `smtp` sends email notifications through the configured SMTP server.

SMTP settings:

```text
NOTIFICATION_DELIVERY_PROVIDER=smtp
SMTP_HOST=smtp.example.com
SMTP_PORT=587
SMTP_USERNAME=<optional username>
SMTP_PASSWORD=<optional password>
SMTP_FROM_EMAIL=notifications@example.com
SMTP_USE_TLS=true
SMTP_TIMEOUT_SECONDS=20
```

## Tenant Backup Export

Owners, managers, and platform admins can download a tenant-scoped JSON backup bundle:

```text
GET /backups/tenant
```

The bundle includes business data such as customers, groups, products, prices, suppliers, inventory, purchases, sales, payments, AI insights, notifications, notification templates, delivery logs, and audit logs. It intentionally excludes user password hashes, JWT secrets, API keys, and provider credentials.

Each backup export writes an audit event. Restore/import is intentionally not enabled yet; it should be added as a separate guarded workflow with preview, validation, and conflict handling.

## Rate Limiting

The API includes fixed-window rate limiting middleware.

```text
RATE_LIMIT_ENABLED=true
RATE_LIMIT_GENERAL_PER_MINUTE=600
RATE_LIMIT_AUTH_PER_MINUTE=120
RATE_LIMIT_WRITE_PER_MINUTE=240
RATE_LIMIT_TRUSTED_PROXY=false
```

Responses include `X-RateLimit-Limit`, `X-RateLimit-Remaining`, and `X-RateLimit-Reset`. Blocked requests return `429` with `Retry-After`.

Development uses Redis from Docker Compose for shared fixed-window counters. Set `RATE_LIMIT_BACKEND=redis` and `REDIS_URL=redis://localhost:6379/0` locally. In deployment, replace `REDIS_URL` with the Upstash `rediss://...` URL. Production refuses to start unless Redis-backed rate limits are enabled.

AI generation has an additional cost-control limit:

```text
AI_RATE_LIMIT_ENABLED=true
AI_RATE_LIMIT_PER_USER_PER_HOUR=30
AI_RATE_LIMIT_PER_TENANT_PER_DAY=200
```

AI limits return `429` with `Retry-After` and `X-AI-RateLimit-*` headers. Set `AI_RATE_LIMIT_BACKEND=redis` to share AI usage counters across API instances. Development uses Docker Redis; deployment can use Upstash. Production refuses to start without this setting.

## Job Queue

Jobs remain durable in the database for status, retries, and auditability. With `JOB_QUEUE_BACKEND=redis`, enqueued jobs are also published to the Redis list named by `JOB_QUEUE_NAME`, so workers can wake quickly while still claiming and updating the database job row.

Development now uses Docker Redis with `JOB_QUEUE_BACKEND=redis`. If Redis is temporarily unavailable during local hacking, you can fall back to `JOB_QUEUE_BACKEND=database`, `RATE_LIMIT_BACKEND=memory`, and `AI_RATE_LIMIT_BACKEND=memory`. Production refuses to start unless Redis queue signaling is enabled.

## Observability

The API includes a lightweight observability foundation:

- `X-Request-ID` is accepted from clients or generated for every request.
- Structured JSON request logs include request ID, method, route, status code, duration, client IP, and user agent.
- `/metrics` exposes Prometheus-style process-local HTTP counters and duration summaries.
- Error responses from unhandled exceptions include the request ID for support correlation.

These metrics are in-process. For production, scrape `/metrics` with Prometheus or an equivalent collector and ship JSON logs to a central log store.

## AI Provider

The notification AI generator uses `AI_PROVIDER`.

- `AI_PROVIDER=mock` keeps deterministic local generation.
- `AI_PROVIDER=openai` calls the OpenAI Responses API using `OPENAI_API_KEY` and `OPENAI_MODEL`.
- In development, provider errors fall back to deterministic generation.
- In production, provider errors are raised so failures are visible.

The integration sends `model`, `instructions`, and `input` to the Responses API and reads `output_text` from the response.

## Health Checks

- `GET /health` confirms the API process is alive.
- `GET /ready` confirms the API can connect to the database.

## CI Command

Use this as the backend CI sequence after provisioning PostgreSQL and setting env vars:

```bash
pip install -r requirements.txt
alembic upgrade head
python -m compileall app tests
pytest
```

## Tenant Security Rule

Normal users never provide trusted `tenant_id` values. The backend derives tenant access from the authenticated user membership and scopes all business queries by that tenant.

## Tests

The security integration tests run against a live FastAPI server and PostgreSQL database.

```bash
docker compose up -d postgres redis
alembic upgrade head
uvicorn app.main:app --reload
pytest
```

By default tests target `http://127.0.0.1:8000`. To point them at another running backend:

```bash
set TRADEOS_TEST_BASE_URL=http://127.0.0.1:8010
pytest
```

The tests create unique tenants and users, then verify tenant isolation, role permissions, employee login, role changes, disabled membership, duplicate employee phone handling, password reset, password change behavior, readiness, background job processing, and AI provider fallback behavior.

Platform Super Admin users can inspect multiple tenants through explicit admin routes.
