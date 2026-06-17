# MVP Roadmap

## Phase 1: Product Validation Prototype

- Static tenant dashboard
- Tenant switching with isolated sample data
- Customer and product creation in browser state
- Daily price update and comparison
- AI-generated message draft
- Public business page preview
- Super-admin tenant overview

Current status: included in this workspace.

## Phase 2: Real Backend Foundation

- Create FastAPI application
- Add PostgreSQL migrations from `docs/schema.sql`
- Add JWT/session authentication
- Add password reset and logged-in password change
- Add tenant resolver middleware
- Add role and permission checks for high-risk mutations
- Add employee account creation, role assignment, login, and disable flow
- Add audit logging for important mutations
- Add deployment readiness: Dockerfile, env validation, CORS config, and readiness check
- Add database-backed background worker foundation for notification jobs
- Add OpenAI-compatible AI provider integration with deterministic fallback

## Phase 3: Core Business APIs

- Customers
- Suppliers
- Products
- Daily prices
- Inventory batches
- Stock movements
- Purchases
- Sales orders
- Payments
- Business page publishing

## Phase 4: Notifications and AI

- Notification templates
- WhatsApp provider adapter
- SMS provider adapter
- Email provider adapter
- Background worker for scheduled sends
- Retry failed delivery
- AI price message generation
- AI payment reminder generation
- AI business summary generation

## Phase 5: SaaS Controls

- Subscription plans
- Tenant usage limits
- Super-admin tenant activation and deactivation
- Usage reports
- Platform health page

## Security Rules

- Every business query must be scoped by `tenant_id`.
- Ordinary clients must not submit arbitrary `tenant_id` values.
- The backend must derive tenant access from authenticated membership.
- Staff permissions must be checked server-side.
- Current backend foundation enforces role permissions on customer, product, price, supplier, inventory, purchase, sales, payment, and notification mutations.
- Current backend foundation lets owners and managers create employee accounts, assign roles, and disable tenant membership.
- Current auth foundation supports minimum password length, password reset, and logged-in password change.
- Current deployment foundation includes backend Dockerfile, `/ready`, production JWT checks, and CORS env configuration.
- Current worker foundation queues notification delivery jobs, processes them with `python -m app.worker`, and records retry/failure state.
- Current AI foundation can call OpenAI Responses API when configured and falls back to deterministic local messages in development.
- Public business pages can expose only published tenant data.
- Audit logs should record owner, staff, admin, payment, notification, and inventory mutations.
