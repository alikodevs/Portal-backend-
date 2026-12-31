# Migration status

The [initial review](backend-parity-review.md) predates consolidated billing. The old payment webhook and inline payment routes have changed. Recheck callers before cutover.

The gateway forwards all of `/api/platform` to the in-workspace `platform-service`, configured by `PLATFORM_SERVICE_URL` without an `/api` suffix. `LEGACY_MONOLITH_URL` remains only as a development fallback for deployments that have not migrated. The consolidated platform service uses the shared tenant database and platform token configuration; it is no longer started as a separate subscription-server stack.

## Running the consolidated backend

Use the [tenant migration and Stripe runbook](tenant-stripe.md). The gateway listens on port 3000. The platform service listens on port 4000 inside Compose. All services use the app schema. Legacy volumes require an explicit staging import.

## Changes

| Area | Implementation |
|---|---|
| Gateway | Preserves paths, queries, multipart uploads and raw webhook bodies. Routes employee case operations to practice. Aggregates dashboard statistics. |
| User | Supports legacy login and password upgrades, tenant-scoped resets, staff sign-in, avatars, public tenant details, SMTP settings, employee access and client management. Staff receive sign-in or reset instructions by email. |
| Practice | Adds public contact and booking, slot reservations, appointment confirmation and rescheduling, conversion to matters, assignment changes, injury details, task and document updates and USCIS form operations. |
| Billing | Adds invoice and appointment checkout, payment verification, duplicate settlement handling, partial payments, receipts, refund handling and reminders. Static plan and reminder routes take precedence over invoice IDs. |
| Communication | Handles initial thread messages, tenant mail and appointment reminders. |
| Data | Updates all five Prisma clients and expands the MySQL importer to 25 tables. Production Compose persists local uploads separately for each service. |

## Configuration and migration

1. Set the same private `INTERNAL_SERVICE_KEY` across user, practice, billing and communication. Configure `JWT_SECRET`, `FRONTEND_URL`, service origins, the shared database URLs, Redis and RabbitMQ. In containers, replace loopback addresses in the example with reachable hosts. Set `NODE_ENV=production` in the production environment.
2. Run `npm run prisma:generate:all`. Use `npm run db:migrate` on fresh development databases. For populated databases, review schema changes, back up the data and rehearse the migration on copies first.
3. Rehearse the PostgreSQL staging import using the shared database runbook. Legacy MySQL imports require a separate mapping review before use.
4. Transfer physical uploads separately. Check document, attachment and avatar paths against each service's upload directory. Compare source and destination counts by firm and reconcile invoice balances, appointment links and staff access.
5. Configure a firm test account and confirm automatic registration under `/webhooks/stripe/:endpointToken`. Use a test SMTP inbox and a test Firebase project for notification checks.

For demo data, set `SEED_PASSWORD` and run `npm run seed`. This creates a small sample firm, admin and practice configuration. The HTTP endpoint requires a super admin plus `ENABLE_DEMO_SEED=true` outside production. In production it requires both `MAINTENANCE_MODE=true` and `ALLOW_PRODUCTION_SEED=true`. Leave these flags off during normal operation.

## Verification before cutover

Run `npm run check:routes` with the sibling Express source present, then `npm test` and `npm run build:all`. The route check compiles the service modules and compares Nest metadata with the original Express declarations. It does not start the services.

- Exercise staff and client login, tenant selection, reset, uploads, employee assignments, booking, conversion, payment and refund through the gateway with the current clients. Check both legacy and new field names where the clients use them.
- Replay payment events, check balances after partial payments and test concurrent bookings. A direct card payment can complete before slot confirmation. Reconcile paid bookings that fail the amount or availability check. Treat pending refunds as outstanding until confirmed.
- Check worker retries with SMTP and RabbitMQ temporarily unavailable. An enqueued appointment reminder can still fail delivery. Verify UTC reporting and reminder dates against local firm expectations.
- Check database connectivity separately from the gateway health endpoint, which reports gateway liveness. Tenant deletion is limited to empty tenant records in the user service. Review related data in other services separately.
