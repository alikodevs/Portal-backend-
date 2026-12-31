# SerawitLaw Microservices Backend

Nx + NestJS 10 + Prisma 5 (PostgreSQL 16) + RabbitMQ + Redis/BullMQ + Socket.IO monorepo, modeled after `tebeka_portal_backend`.

## Services
- **`api-gateway`** (`3000`): Unified edge proxy (`http-proxy-middleware`), Helmet, CORS, and rate limiting.
- **`platform-service`** (`4000` internal): Shared platform control plane for tenant registry, admin, billing, CRM, content, support and sales workflows.
- **`user-service`** (`3001`, shared schema): Auth (JWT, Firebase), Tenants, Profiles, Clients, Employees, Audit Logs.
- **`practice-service`** (`3002`, shared schema): Leads, Intake, Matters, Case Assignments, Tasks, Appointments, Documents, Practice Areas, USCIS Forms.
- **`communication-service`** (`3003`, shared schema): Message Threads, Messages, Notifications, Socket.IO `/ws`, RabbitMQ Event Consumer.
- **`billing-service`** (`3004`, shared schema): Invoices, Payments, Payment Plans, Payment Reminders, Stripe Webhooks.

See [Migration status](docs/migration-status.md) for route coverage, platform forwarding, data migration and staging checks.

Import the [role-based Postman collection and environment](../postman/gateway/README.md) to exercise the gateway on port 3000.

## CI and VPS deployment

[Backend CI/CD](docs/ci-cd.md) explains the GitHub checks, production environment, VPS setup and rollback procedure.

## Quick start

Before the first start, create the staff authenticator encryption key once with `node scripts/stripe-keygen.cjs --staff-mfa` from this directory. Set `STAFF_MFA_KEY_FILE` to a private file outside the repository on a VPS. The development default is `.secrets/staff-mfa.key`. Back up the key separately from the database and use the same key for every user-service replica and restore. The billing service has its own separate key.

Read [the shared database and Stripe runbook](docs/tenant-stripe.md) before switching an existing installation. Configure the private values from .env.example first. Run `npm run backend:up` for the consolidated Compose stack. The migration service prepares the shared schema before application startup.

### Staff sessions

Password or verified Google sign-in returns a ten-minute challenge. Use its bearer token for `GET /api/auth/me`. On first use, choose **Set up authenticator** in the staff portal. The app calls `POST /api/auth/mfa/enroll` and displays a private manual setup key for a time-based authenticator. Never include it in logs, screenshots or support tickets. A confirmed factor cannot be replaced through this endpoint.

Send a fresh six-digit code to `POST /api/auth/mfa/verify` in the `code` field. Save the replacement bearer token, then recheck `GET /api/auth/me` for staff membership and `aal2`. The verified token lasts eight hours. After five failed verification attempts, wait five minutes. Account recovery requires an administrator to verify identity. There is no browser toggle to disable the requirement.

For host development with a fresh database, run `npm ci`, `npm run docker:up`, `npm run prisma:generate:all`, `npm run db:migrate` and `npm run start:all` here. The optional demo seed requires a private SEED_PASSWORD. Before the first startup on a fresh VPS, run `npm run stripe:keygen` once in this directory. Only billing mounts the key. Back it up separately from PostgreSQL. Firm onboarding also requires a public HTTPS endpoint. See [VPS setup and key rotation](docs/tenant-stripe.md#vps-key-management).

