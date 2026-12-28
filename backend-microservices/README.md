# SerawitLaw Microservices Backend

Nx + NestJS 10 + Prisma 5 (PostgreSQL 16) + RabbitMQ + Redis/BullMQ + Socket.IO monorepo, modeled after `tebeka_portal_backend`.

## Services
- **`api-gateway`** (`3000`): Unified edge proxy (`http-proxy-middleware`), Helmet, CORS, and rate limiting.
- **`user-service`** (`3001`, `user_db`): Auth (JWT, Firebase), Tenants, Profiles, Clients, Employees, Audit Logs.
- **`practice-service`** (`3002`, `practice_db`): Leads, Intake, Matters, Case Assignments, Tasks, Appointments, Documents, Practice Areas, USCIS Forms.
- **`communication-service`** (`3003`, `communication_db`): Message Threads, Messages, Notifications, Socket.IO `/ws`, RabbitMQ Event Consumer.
- **`billing-service`** (`3004`, `billing_db`): Invoices, Payments, Payment Plans, Payment Reminders, Stripe Webhooks.

See [Migration status](docs/migration-status.md) for route coverage, platform forwarding, data migration and staging checks.

Import the [role-based Postman collection and environment](../postman/gateway/README.md) to exercise the gateway on port 3000.

## Quick Start
Use a fresh development database. After copying the example, configure a shared `INTERNAL_SERVICE_KEY`, a private `JWT_SECRET` and the service URLs before starting.

```bash
cp .env.example .env
npm install
npm run docker:up
npm run prisma:generate:all
npm run db:push:all
npm run start:all
```

For optional demo data, set `SEED_PASSWORD` and run `npm run seed` after initializing the databases.

