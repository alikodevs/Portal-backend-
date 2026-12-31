# Shared tenant billing and Stripe runbook

For VPS setup, firm onboarding, restricted key permissions and a browser checkout checklist, see [Connect a firm's Stripe account](tenant-stripe-onboarding.md).

**Release status — staging only.** The checks below distinguish tested behavior from external dependencies. No live keys, endpoint registration, payouts, database cutover or VPS changes are part of local verification.

## Architecture

```mermaid
flowchart LR
  Firms[Independent Stripe accounts] --> Edge[One HTTPS gateway]
  Platform[Platform Stripe account] --> Edge
  Edge --> Hook[Billing service verification]
  Hook --> Inbox[(Postgres app schema)]
  Inbox --> Dispatch[Recoverable dispatcher]
  Dispatch --> Redis[BullMQ]
  Redis --> Worker[Billing workers]
  Worker --> Inbox
  Worker --> Practice[Booking confirmation]
  Inbox --> SaaS[Platform subscription worker]
  Worker --> Key[Read-only VPS key file]
  Hook --> Key
```

```mermaid
erDiagram
  TENANTS ||--o| PLATFORM_FIRMS : provisions
  TENANTS ||--o{ PROFILES : staff
  TENANTS ||--o{ TENANT_STRIPE_CONFIGS : configures
  TENANT_STRIPE_CONFIGS ||--o{ STRIPE_ROUTES : rotates
  TENANT_STRIPE_CONFIGS ||--o{ STRIPE_ATTEMPTS : creates
  TENANT_STRIPE_CONFIGS ||--o{ STRIPE_RESOURCES : observes
  TENANT_STRIPE_CONFIGS ||--o{ WEBHOOK_EVENTS : receives
  WEBHOOK_EVENTS ||--o| STRIPE_DISPATCH : schedules
  TENANT_STRIPE_CONFIGS ||--o{ RECONCILIATION_RUNS : checks
  TENANTS ||--o{ INVOICES : owns
  INVOICES ||--o{ PAYMENTS : receives
```

## Install and migrate

1. Use a **new** PostgreSQL cluster or staging volume. Never run the startup command against a legacy volume expecting automatic conversion. Postgres init variables only affect fresh volumes. Keep uploads, existing volumes, databases and service images available for rollback.
2. Copy the backend environment template to a private .env. Generate separate random URL-safe 32-byte passwords for PORTAL_RUNTIME_PASSWORD and STRIPE_RUNTIME_PASSWORD. Set independent random values of at least 32 characters for JWT_SECRET, JWT_PLATFORM_SECRET, INTERNAL_SERVICE_KEY and CONTROL_PLANE_WEBHOOK_SECRET. Set FRONTEND_URL to the allowed browser origin. For host development update URL placeholders to match. Keep MIGRATION_DATABASE_URL with the migrator only. Set up the [VPS key file](#vps-key-management) before starting Compose.
3. From backend-microservices run `npm ci`, `npm run prisma:generate:all` and `npm run db:migrate` against serawitlaw_shared. Use a migration owner with role creation privileges and access to all tables for the restricted security-definer functions. Do not use this role in application pools. Migrations hold a database lock and check file hashes. Existing runtime role passwords are preserved. Rotate them separately. The production Compose file runs the migrator automatically for fresh installations. Direct per-service Prisma pushes can drop other services' tables.
4. For an upgrade, stop writes on the old installation, snapshot each database and file volume and restore into **isolated sources**. Set SOURCE_USER_URL, SOURCE_PRACTICE_URL, SOURCE_COMMUNICATION_URL, SOURCE_BILLING_URL and SOURCE_PLATFORM_URL. Append ?schema=... for non-public sources. Run `npm run db:import` from the backend workspace for a rollback-only rehearsal. The importer requires the baseline column names, preserves UUIDs and event history, checks row counts and financial totals and changes instant commission payouts to admin approval. Resolve any schema mismatch, duplicate payout, orphan or conflicting tenant mapping before proceeding. Repeat with `npm run db:import -- --commit-staging` only for the empty staging target. Validate firm links, auth, invoice balances and upload paths. Legacy merchant references require manual account reconciliation. Do not infer ownership from a slug or migrate global keys to individual tenants.
5. Use `npm run backend:up` for a configured Compose installation. Verify /api/platform/public/site and the internal platform /health endpoint. Keep the old stack stopped during cutover. Never run two consumers for the same payment source. On failure freeze writes, retain the new inbox, compare provider transactions since cutover, restore the prior application and database snapshots together and reconcile before reopening payment traffic.

## VPS key management

The billing service encrypts tenant API keys, signing secrets and authenticator seeds with AES-256-GCM. PostgreSQL stores versioned ciphertext in the existing text columns. Each value is bound to the tenant and its purpose, including the configuration, endpoint or user identifier. The master key lives outside PostgreSQL. Existing file uploads use persistent local Docker volumes.

1. On a **fresh** Linux VPS set `STRIPE_KEY_FILE=/etc/serawitlaw/stripe.key` in the private backend environment. Provide a private directory writable by the operator. Run `npm run stripe:keygen` once from `backend-microservices` after installing dependencies. The command creates a 32-byte random key in a file with mode 0600 and refuses to overwrite an existing file. For development the default is `.secrets/stripe.key`. Never put the key itself in an environment variable.
2. Back up the key in protected offline storage separate from database and upload backups. Restore it before starting a restored database. Losing the key prevents access to its encrypted records. Mount the same key on all billing replicas. Compose supplies it read-only at `/run/secrets/stripe_key` exclusively to billing. Restart or recreate billing containers after changing the file.
3. Restrict database, Redis and RabbitMQ access to the private Docker network. Publish only the HTTPS proxy to the Internet. The gateway binds to 127.0.0.1:3000 by default for a reverse proxy running on the same VPS. Use GATEWAY_BIND_ADDRESS only if a proxy needs a different private interface. Use separate keys for live and test deployments.
4. To rotate the file key, stop writers and workers and take a backup. Generate a fresh hex key in a separate protected file. Prepare a private key file containing the new 64-character hex line first and the previous key lines below it. Run `npm run stripe:rewrap` from the backend directory against an isolated restore with the migration role. The default rehearsal rolls back. After checking the count, use `npm run stripe:rewrap -- --apply` during maintenance. Confirm access using only the new key before removing older keys from the active file. Keep keys for historical backups separately.
5. For records previously stored as external references, the billing service fails closed until conversion. Use the same offline rewrap command with `--from-stdin` and supply a protected JSON object mapping each legacy reference to its secret string via standard input. Include active API keys, unexpired signing secrets and authenticator seeds. Preserve the original external records until verification. Never put secret values in command line arguments. Missing values abort the transaction. Restore the original database and matching keys together on rollback.

## Merchant setup and APIs

Use a dedicated test database for test payments. Set STRIPE_MODE=TEST. Separate production and test deployments, queues and key files. The checkout mode is controlled by the server. Never switch mode with open attempts.

Point one DNS record to the reverse proxy, configure managed TLS renewal and forward POST /webhooks/stripe/:token to the gateway without parsing JSON, modifying bytes or stripping Stripe-Signature. Set STRIPE_WEBHOOK_ORIGIN to that HTTPS origin without a trailing slash. Suppress request bodies and token URLs in logs. Limit body sizes and rate-limit authentication, enrollment and webhook traffic at the edge.

Keep credentials out of frontend configuration and source control. Grant restricted Stripe keys access to account identity, Checkout, intents, invoices, subscriptions, refunds, charges, disputes and webhook management. Test actual create/refund permissions using test accounts before activation.

```mermaid
sequenceDiagram
  participant Admin
  participant API
  participant DB as PostgreSQL
  participant Stripe
  Admin->>API: Password enrollment then fresh TOTP
  Admin->>API: Mode and restricted key
  API->>Stripe: Validate account and read permissions
  API->>DB: Save encrypted API key
  API->>Stripe: Register HTTPS token endpoint
  API->>DB: Save encrypted signing secret
  API-->>Admin: Active status and masked identifier
```

Firm settings use /api/payments/stripe. Read GET settings, GET events and GET reconciliation. Pass mode and offset for pages of 25. POST enroll takes a password and returns the authenticator URI once. POST connect or rotate takes mode, code, key and optional publishableKey. POST test, reconciliation, disconnect and events/:id/replay take mode and a fresh six-digit code. Changing the account identity is rejected. Rotation registers the replacement before retiring the previous endpoint. Old routes expire after 24 hours. Inspect failed cleanup logs and remove stale secrets and orphan registrations after confirming the current endpoint. Resolve outstanding transactions before disconnect. A platform owner can read aggregate health via GET /api/platform/admin/settings/stripe-health?page=1.

The SaaS merchant uses its own STRIPE_SECRET_KEY, STRIPE_PLATFORM_MODE, STRIPE_PLATFORM_WEBHOOK_SECRET and a distinct random 64-character lowercase hex STRIPE_PLATFORM_TOKEN. Register its endpoint separately at the same origin and route format. Enable subscription Checkout, invoice, subscription and refund events used by platform billing. Its worker retrieves signed event IDs through the platform API key. Keep plans local until external synchronization is authorized. Retire both legacy webhook URLs at cutover. Sales payments are recorded externally with a unique reference after approval. Historical transfer IDs remain for reconciliation.

## Payment and event lifecycle

```mermaid
sequenceDiagram
  participant Browser
  participant Billing
  participant Stripe
  Browser->>Billing: Request booking or invoice checkout
  Billing->>Billing: Resolve firm and server price
  Billing->>Stripe: Create session with attempt ID
  Browser->>Stripe: Hosted checkout
  Stripe-->>Browser: Return URL
  Browser->>Billing: Read status only
```

```mermaid
sequenceDiagram
  participant Stripe
  participant Gateway
  participant DB
  participant Worker
  Stripe->>Gateway: Raw signed event
  Gateway->>DB: Verify then commit event and dispatch reference
  Gateway-->>Stripe: 200 after commit
  Worker->>DB: Claim tenant lease
  Worker->>Stripe: Fetch authoritative resource
  Worker->>DB: Atomic settlement and outbox
  Worker->>DB: Complete or retry
```

Unknown tokens return 404, invalid signatures and mode mismatches return 400, and persistence failures must be retried. The inbox stores references, not raw webhook payloads. Checkout and PaymentIntent creation require a server-owned invoice or booking. Only supported two-decimal currencies are enabled. Invoice amounts retain the existing decimal representation and Stripe attempts use integer minor units.

## Repeating the Stripe sandbox test

Run this opt-in API test from `backend-microservices` with Docker, generated Prisma clients, Node dependencies and Cloudflare's `cloudflared` installed. Use a dedicated Stripe sandbox. The run creates a temporary test webhook and a USD 1.00 test PaymentIntent. Other listeners on the sandbox can receive these events. The payment remains in Stripe test history. The runner does not sync plans or use your installed tenant database.

Point `STRIPE_E2E_ENV` at a private file containing the matching `STRIPE_KEY` (publishable test key) and `STRIPE_SECRET` (test API key). Keep this file out of version control. The application encrypts the new endpoint's Stripe-issued signing secret. An old endpoint's `STRIPE_WEBHOOK_SECRET` cannot verify this endpoint. Only the test controller accepts a standard sandbox secret. Normal firm settings still require a restricted key.

```powershell
$env:STRIPE_E2E_ENV = 'C:\private\stripe-sandbox.env'
# Omit this line if cloudflared is already on PATH.
$env:CLOUDFLARED = (Resolve-Path node_modules/.cache/cloudflared.exe).Path
npm run test:stripe:e2e
```

The runner creates disposable PostgreSQL and Redis containers on loopback, applies migrations, signs in a generated firm admin, verifies both authenticators and registers a temporary HTTPS endpoint. Only the random probe and the exact webhook POST path are exposed. The test verifies the connection, rejects an invalid signature, confirms a test PaymentIntent through Stripe, waits for signed delivery, checks the invoice, payment and outbox, then reconciles and disconnects. Allow several minutes for new authenticator codes and DNS propagation.

Wait for `Cleanup finished`. If the process is forcibly terminated, check the sandbox webhook list for this run's temporary endpoint, stop its tunnel and remove only its disposable containers. The test covers the API and background worker. Browser-hosted Checkout, production deployment and existing firm enrollment are separate checks.

## Monitoring and verification

### Firm settings

Open **Settings → Integrations → Stripe payments** as a verified firm administrator. The payment authenticator is separate from the staff sign-in authenticator. Confirm the staff password, save the new entry in an authenticator app, and submit the code to `POST /api/payments/stripe/confirm-enrollment`. A successful verification clears the setup key from the form. Wait for a new code before another payment action.

`GET /api/payments/stripe/settings` returns the selected checkout mode, enrollment status, masked accounts and `webhookReady`. The last field indicates that the server has a correctly formatted HTTPS origin. It does not test endpoint reachability. With no origin, administrators can still enroll and inspect history while account connection remains disabled.

The local split-database installation uses a separate `app` schema in `user_db` for payment settings. Preserve the user and billing key files separately when moving to the shared database. The importer carries payment enrollment and audit records from that schema and stops for manual reconciliation if it finds a configured account. Recreating older containers from their original images will lose the locally installed module. Use the current billing build and migrated shared database for deployment.

Set STRIPE_CONCURRENCY for each billing worker replica. Set STRIPE_WORKER=false on API-only replicas. Alert on growing stripe_dispatch backlog, expired processing leases, webhook signature failures, failed secret retirement, platform_stripe_inbox attempts at eight, DEAD_LETTER rows and reconciliation discrepancies. Investigate provider state before replay. A recovery scan requeues overdue dispatch references. Automatic reconciliation looks back 24 hours at successful PaymentIntents and records discrepancies without modifying the ledger. Payload-free event identifiers and financial audit records must remain available for deduplication. Define retention and archival periods before production.

Run `npm test -- apps/billing-service apps/api-gateway` and execute infra/test/tenant-isolation.sql inside BEGIN / SET LOCAL search_path=app / ROLLBACK on a disposable migrated database with the migration role. Never run fixture SQL on an existing installation.

| Status | Evidence or remaining work |
| --- | --- |
| VERIFIED | Standalone PostgreSQL 18 migration SQL, role isolation on Stripe data, duplicate settlement and one outbox record |
| VERIFIED | 81 backend and 15 frontend tests passed, including local signature, gateway forwarding, billing and failure paths |
| IN PROGRESS | Tenant enforcement across services. Billing and Stripe tables have forced RLS. Older user, practice and communication tables still require comprehensive policy coverage and server session assurance tests |
| IN PROGRESS | Refund, dispute, subscription and invoice resource snapshots. Full ledger adjustments, customer synchronization and incremental reconciliation beyond payments remain open |
| VERIFIED | One isolated Stripe sandbox, temporary HTTPS callback, tenant account connection and disconnect, signed PaymentIntent settlement, worker processing and reconciliation |
| BLOCKED | Two independent Stripe test accounts, VPS key recovery rehearsal, full Docker deployment, existing-data import and restore rehearsal |
| NOT STARTED | Multi-replica load tests, outage drills, external alerts, expired route cleanup and production sign-off |

Before release, test two unrelated accounts, concurrent duplicates, out-of-order deliveries, worker termination after settlement, paused Redis, failed database commits, credential rotation, missing grants and pooled connection reuse. Measure acceptance latency, processing delay and per-tenant fairness under increasing load. Record observations before marking any item verified.
