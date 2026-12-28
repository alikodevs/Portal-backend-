# Migration status

The Nest controllers now declare **144 of 144** legacy non-platform method and path pairs, up from 109 in the [initial review](backend-parity-review.md). This checks declarations only. Frontend payloads, authorization, side effects and data compatibility still need staging verification.

The gateway forwards all of `/api/platform` to one origin, configured by `LEGACY_MONOLITH_URL` without an `/api` suffix. Deployments requiring all 70 legacy platform routes should keep Express as that origin. The local subscription server implements a subset and uses its own database and platform tokens.

## Running both backends locally

Run `npm run backend:up` from the repository root or `backend-microservices` with Docker running and both service projects configured. The npm pre-script starts the subscription server and waits for its database check. The second Compose project connects the gateway and user service to the private `serawit-control-plane` network. Its gateway health check reads the public platform site through the proxy. Both projects reuse their existing database volumes. This command does not migrate or seed databases.

Use `http://127.0.0.1:3000/api` for browser requests and `http://127.0.0.1:4000/health` for the subscription database check. Inside Docker, a local firm's sync target is `http://api-gateway:3000`. Set the same private `CONTROL_PLANE_WEBHOOK_SECRET` in both services or supply it in the Git-ignored `subscription-sync.local` at the repository root, which overrides both values. License checks require a provisioned firm key and `ENABLE_LICENSE_HEARTBEAT=true`.

## Changes

| Area | Implementation |
|---|---|
| Gateway | Preserves paths, queries, multipart uploads and raw webhook bodies. Routes employee case operations to practice. Aggregates dashboard statistics. |
| User | Supports legacy login and password upgrades, tenant-scoped resets, staff sign-in, avatars, public tenant details, SMTP settings, employee access and client management. Staff receive sign-in or reset instructions by email. |
| Practice | Adds public contact and booking, slot reservations, appointment confirmation and rescheduling, conversion to matters, assignment changes, injury details, task and document updates and USCIS form operations. |
| Billing | Adds invoice and appointment checkout, payment verification, duplicate settlement handling, partial payments, receipts, refund handling and reminders. Static plan and reminder routes take precedence over invoice IDs. |
| Communication | Handles initial thread messages, tenant mail and appointment reminders. |
| Data | Updates all four Prisma schemas and expands the MySQL importer to 25 tables. Production Compose persists local uploads separately for each service. |

## Configuration and migration

1. Set the same private `INTERNAL_SERVICE_KEY` across user, practice, billing and communication. Configure `JWT_SECRET`, `FRONTEND_URL`, service origins, the four database URLs, Redis and RabbitMQ. In containers, replace loopback addresses in the example with reachable hosts. Set `NODE_ENV=production` in the production environment.
2. Run `npm run prisma:generate:all`. Use `npm run db:push:all` on fresh development databases. For populated databases, review schema changes, back up the data and rehearse the migration on copies first.
3. For imports, install `mysql2` here or in the sibling backend. Set `LEGACY_DB_HOST`, `LEGACY_DB_PORT`, `LEGACY_DB_USER`, `LEGACY_DB_PASSWORD` and `LEGACY_DB_NAME`. Run `npm run etl:mysql-to-pg` for each source database. Missing tables produce warnings. Duplicate rows are skipped, so rerunning will not refresh changed rows. Roles with no firm assignment require explicit resolution. The import spans several databases and may finish only partially on failure.
4. Transfer physical uploads separately. Check document, attachment and avatar paths against each service's upload directory. Compare source and destination counts by firm and reconcile invoice balances, appointment links and staff access.
5. Configure Stripe test credentials and point the test webhook at `/api/payments/stripe/webhook`. Use a test SMTP inbox and a test Firebase project for notification checks.

For demo data, set `SEED_PASSWORD` and run `npm run seed`. This creates a small sample firm, admin and practice configuration. The HTTP endpoint requires a super admin plus `ENABLE_DEMO_SEED=true` outside production. In production it requires both `MAINTENANCE_MODE=true` and `ALLOW_PRODUCTION_SEED=true`. Leave these flags off during normal operation.

## Verification before cutover

Run `npm run check:routes` with the sibling Express source present, then `npm test` and `npm run build:all`. The route check compiles the service modules and compares Nest metadata with the original Express declarations. It does not start the services.

- Exercise staff and client login, tenant selection, reset, uploads, employee assignments, booking, conversion, payment and refund through the gateway with the current clients. Check both legacy and new field names where the clients use them.
- Replay payment events, check balances after partial payments and test concurrent bookings. A direct card payment can complete before slot confirmation. Reconcile paid bookings that fail the amount or availability check. Treat pending refunds as outstanding until confirmed.
- Check worker retries with SMTP and RabbitMQ temporarily unavailable. An enqueued appointment reminder can still fail delivery. Verify UTC reporting and reminder dates against local firm expectations.
- Check database connectivity separately from the gateway health endpoint, which reports gateway liveness. Tenant deletion is limited to empty tenant records in the user service. Review related data in other services separately.
