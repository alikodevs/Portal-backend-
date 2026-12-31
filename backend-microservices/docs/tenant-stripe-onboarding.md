# Connect a firm's Stripe account to SerawitLaw

**Start with a sandbox.** Use the shared database and billing worker in `backend-microservices`. New US firms can use embedded Stripe Connect in TEST. Existing firms can keep their restricted-key connections. Choose one method per firm and mode.

## Embedded Stripe Connect for US firms

The platform operator configures the **same platform sandbox** once. Each Firm Admin completes Stripe's form separately. Each firm receives its own connected account ID. Client payments use the firm's account in USD with no application fee. The existing software subscription is handled separately.

### Local TEST without a public tunnel

For embedded Connect on this PC, run `npm run stripe:local:cli` in `backend-microservices` with Docker running. Run one local launcher at a time. The command uses the same sandbox database and workspaces on port 8081. It skips Cloudflare and starts the [Stripe CLI listener](https://docs.stripe.com/cli/listen) when both TEST keys are available.

If Docker Compose stalls during an app restart and the sandbox PostgreSQL, Redis and RabbitMQ services are already responding on ports 56458, 56459 and 56460, stop the stalled launcher and run `npm run stripe:local -- --stripe-cli --use-running-services`. This skips container startup and keeps the same tenant and TEST checks.

1. Install the Stripe CLI on PATH or at `%USERPROFILE%\stripe-cli\stripe.exe`. This PC already has the executable. Use a dedicated Connect sandbox with the appropriate test permissions.
2. In the private file `backend-microservices/.secrets/stripe-local.env`, set `STRIPE_CONNECT_PUBLISHABLE_KEY` and the matching `STRIPE_CONNECT_SECRET_KEY`. Use a fresh restricted TEST key with the required Connect and listener permissions. Do not paste credentials into chat. Saving the file retries a stopped listener. If you replace the key pair, the app stops the previous listener first.
3. Wait for **Stripe CLI ready for signed TEST Connect events on loopback**. Choose **Check setup again** in the firm's Stripe settings. The listener uses its own temporary signing secret in memory. No public URL or Dashboard signing secret is needed for this local option. Forwarding is limited to connected-account events at `http://127.0.0.1:15600/webhooks/stripe/connect`. If the listener stops, new Connect payments are disabled.
4. Follow the Firm Admin steps below. Verify a real signed TEST event in the correct firm's history before relying on collection. Readiness alone does not confirm delivery. A local listener cannot verify a deployed webhook, handle the legacy restricted-key setup or replace the platform subscription destination.

#### Verify the installed CLI without a Stripe account

Run `npm run test:stripe:cli` from `backend-microservices`. The test launches the installed Stripe executable against a local HTTP and WebSocket simulator, using a generated test key and a separate CLI profile in the ignored `.secrets/stripe-cli-local` directory. It forwards signed invoice and partial payment events to the Connect handler, checks the selected firms and rejects an unrelated account and a bad signature. The test uses a simulated inbox and leaves the database unchanged.

On this PC, CLI 1.21.0 warns that `invoice_payment.paid` is unknown but forwarded the local event successfully. Run this check after changing CLI versions. A successful local check still requires a separate Stripe sandbox delivery to verify the real account and permissions.

### Platform operator with public HTTPS

1. Enable Connect in the Stripe sandbox and confirm eligibility for [full Dashboard access and Stripe-managed fees and losses](https://docs.stripe.com/connect/saas/tasks/create). Use a fresh sandbox key pair. Rotate secrets previously shared in chat. Keep the secret values out of Git, browser variables and support messages.
2. Apply the shared database migrations through `node scripts/migrate.cjs` using the migration environment. For local development, add the three names below to `backend-microservices/.secrets/stripe-local.env`. The first two enable onboarding. The last is required for accepting payments. On a VPS, supply them only to billing and set `STRIPE_MODE=TEST` and `STRIPE_WEBHOOK_ORIGIN` to your public HTTPS gateway origin.

   | Variable | Value |
   | --- | --- |
   | `STRIPE_CONNECT_PUBLISHABLE_KEY` | Platform sandbox publishable key |
   | `STRIPE_CONNECT_SECRET_KEY` | Matching server key with Accounts v2, Account Sessions and direct-charge permissions |
   | `STRIPE_CONNECT_WEBHOOK_SECRET` | Dedicated signing secret for the connected-account destination below |

3. Run `npm run stripe:local` from `backend-microservices`. Local sign-in starts before the public probe. Wait for **Public HTTPS probe passed** and the printed origin. A local page loading successfully does not establish webhook delivery.
4. In the sandbox's Stripe Workbench, add a [connected accounts event destination](https://docs.stripe.com/connect/webhooks) for snapshot events at `<HTTPS origin>/webhooks/stripe/connect`. Select `account.updated`, Checkout completion, expiration and asynchronous payment results, PaymentIntent success, failure and cancellation, refunds, charge refunds, disputes and invoice events. The exact payment event names are listed in `apps/billing-service/src/payments/stripe-settings.controller.ts`. Keep platform subscriptions on the separate platform endpoint. The Connect handler expects signed v1 snapshot events with an account ID.
5. Save the signing secret from that destination to `STRIPE_CONNECT_WEBHOOK_SECRET`. Locally, keep `npm run stripe:local` running. It reloads the three Connect settings from the private file within a few seconds. Click **Check setup again** under Stripe payments. Other settings still require a restart. On the VPS, restart billing after updating its private configuration.
6. Each Quick Tunnel restart changes its address. Edit the existing Stripe destination to use the new printed origin and the same path. Verify a successful signed delivery before relying on Checkout. The on-screen checks only validate the configuration format. A delivery confirms that Stripe can reach this destination and the signing secret matches.

### Firm Admin

1. Sign in to one workspace below. Open [Settings → Integrations](http://127.0.0.1:8081/app/settings?tab=integrations) and verify the firm name. Enroll the separate payment authenticator if necessary. Wait for a new code after confirming enrollment.
2. Under **Stripe Connect · US sandbox**, enter the fresh payment code and click **Set up Stripe Connect**. Complete the embedded form using Stripe's test information. Use **Resume onboarding** to return to the existing account. The app only accepts the account selected by verified staff membership.
3. Close onboarding and use **Check status**. Card and payout capabilities are displayed separately. Resolve outstanding requirements in Stripe. After activation, **Manage Stripe account** opens account management. Signing out or leaving the page closes embedded components.
4. Repeat in another browser profile for the second workspace. Verify distinct account IDs. Run a USD test Checkout in each workspace and verify the charge appears only on the intended account. Check the signed event, the ledger and the other firm's unchanged balance. A return URL cannot mark a payment successful.
5. Platform operators on the shared stack can review firm status, capabilities, last event time and reconciliation in Platform Settings. The standalone local sandbox blocks platform admin routes and has its own database.

### If Stripe cannot authenticate inside the embedded form

Choose **Check status** to see what still needs attention. The same check runs after returning from Stripe. Items due now are grouped by topic, and the past-due count is part of that total. Items under Stripe review and items due later appear separately. An empty list does not confirm activation. Check card payments and payouts separately. If a newer account update arrives, choose **Check status** again to refresh the checklist.

The portal displays counts and fixed category labels only. Use Stripe’s form for the exact fields, identity documents, and bank details. If Stripe does not return its requirements, the portal still shows the latest capability status.

For an existing pending TEST account, enter a fresh six-digit **payment** code and choose **Continue on Stripe**. This opens [Stripe-hosted onboarding](https://docs.stripe.com/connect/hosted-onboarding?accounts-namespace=v2) in the same tab. Keep the temporary link private. If it expires, repeat this step with a new payment code. The platform server needs Accounts v2 read and Account Links create permissions. Set `FRONTEND_URL` to the trusted portal origin. The local TEST launcher uses `http://127.0.0.1:8081`.

After you return, the server checks the same connected account again. A return can also mean you saved your progress for later. Review card payments, payouts and remaining requirements. The portal's payment authenticator and Stripe's own identity checks are separate. Use a mailbox you control if Stripe requires email verification. Addresses ending in `.example` cannot receive mail.

For embedded onboarding, permit Stripe's sign-in pop-up in a regular browser tab. Closing the panel stops session renewal. Signing out of the staff portal ends the Stripe session.

The browser console and local billing terminal use the `[StripeConnect]` prefix. Match the displayed reference to the `trace` on `session.issued` and `browser.account-onboarding.authentication_error`. Errors shown inside Stripe's own form may have no callback. Note the time and step if this happens. Keep passwords, codes, API keys and session URLs out of support messages.

For **Continue on Stripe**, look for `hosted.link_issued` or `hosted.link_failed`. If Stripe reports `configs_must_match_to_use_account_links`, verify that the deployed billing service sends the complete `applied_configurations` list retrieved from Accounts v2. A firm that pays for software and receives client fees can have both `customer` and `merchant` configurations. A successful link only confirms that onboarding can start.

An `account.updated` event marked **PROCESSED** confirms the worker checked the account. Match the event ID in `account.updated.queued` and `account.updated.processed`. Browser diagnostic reports have no effect on payments or account status.

### Issue a hosted invoice in TEST

1. Apply migrations 011 and 012 and the matching grants. Include `invoice_payment.paid`, `invoice.paid`, `invoice.payment_failed`, `invoice.voided`, `invoice.marked_uncollectible`, `credit_note.created`, `credit_note.updated` and `credit_note.voided` in the connected-account snapshot destination. Grant the sandbox server key read access to credit notes. Keep platform subscription events on the separate platform destination.
2. A staff member with billing permission and verified staff MFA opens **Billing → Invoices**. Choose an unpaid USD invoice with a client and no prior Checkout Session. Under the row menu choose **Create Stripe draft (TEST)**. This reserves the balance for hosted collection, including during a retry. Review the amount before confirming.
3. A draft contains one generic balance item. It excludes pending customer items and uses a private test address. No legal matter details or external client email are sent. The TEST invoice uses a 30-day Stripe payment term. **Resume Stripe draft** retries a recent interrupted operation. After 23 hours, investigate unresolved requests in Stripe before attempting recovery.
4. Choose **Publish Stripe invoice** to finalize and release the hosted page through the authenticated client portal. The client opens **Payments → Open Stripe invoice**. Standalone Checkout, edits and manual payment recording are blocked for the reserved invoice.
5. Check the signed event history after payment. The worker checks the original connected account, customer, invoice, allocation and charge. A partial payment reduces the balance. A repeated allocation leaves the ledger unchanged. Investigate credits, refunds, voids and disputes before making any manual adjustment. This workflow does not automatically reverse posted payments.

### Review a hosted invoice adjustment

1. In **Settings → Integrations → Stripe payments → Webhook events**, locate the Stripe invoice or credit note reference. A processed failure event means the worker handled a failed payment attempt. Check the current invoice before suggesting a retry.
2. For a credit note, find its linked invoice in the firm's Stripe sandbox. In **Billing → Invoices**, filter by **Under review** or search for the Stripe invoice ID. Open **View Details** and compare the payment ledger with the original invoice, allocations and adjustments in Stripe.
3. A credit note, including a voided credit note, pauses new portal payment links, settlement and due notices. Existing Stripe-hosted links can still exist outside the portal. The client sees a review notice and the disputed amount is excluded from the total due. A paid invoice keeps its original ledger entries and appears in reconciliation.
4. Check whether the credit note was already voided while the invoice was open. [Stripe limits voiding to open invoices](https://docs.stripe.com/invoicing/dashboard/credit-notes#voiding). Do not void a valid credit to clear a warning. If the credit is active, the invoice was voided or written off, or there was a refund or dispute, keep the hold and have the firm's billing owner reconcile the adjustment.
5. For a voided credit in TEST, sign in as a Firm Admin or Super Admin with billing access. In [Billing & Invoices](http://127.0.0.1:8081/app/billing), open **Invoices → Under review → View Details**. Enter a fresh payment authenticator code and select **Check and release**. A failed check requires a new code to retry.
6. The server compares the original connected account, customer, USD balance, credit history, payment allocations and charges against posted payments. A successful check reopens the original issued invoice or preserves its paid status if a delayed event arrived after payment. It records the release in the audit log. No charge, refund, email or payment entry is created by this action.

The action requires an active TEST connection, configured webhook and the original state saved when the hold began. Holds created before this workflow without that information stay under review. If the data differs or a new adjustment arrives during verification, refresh and compare the records before retrying. Check for payments received during the hold. Never reissue an invoice to work around a discrepancy.

### Verify a delayed consultation refund in TEST

Apply migration `013_appointment_refunds.sql` and the runtime grants before starting the updated worker. Use a paid consultation at least 24 hours away. Cancel it from the client portal and check the appointment history. A pending refund displays **Refund pending**. The page refreshes every 30 seconds while a refund is pending.

For a delayed refund, check the original connected account for a signed `refund.created` or `refund.updated` delivery. The worker retrieves the refund from that account. When the full amount, currency, original payment and pending cancellation match, it records the refund on the payment and appointment together. The consultation stays cancelled and history shows **Refund issued**. The client's bank may take longer to credit the refund.

If the status stays pending, check the event history and Stripe refund status before retrying. Partial or failed refunds need review. A processed event alone does not prove that the full amount was refunded.

### Run the two-firm checks

From the repository root, use `npm run test:stripe` for frontend and backend regression tests without a running Stripe account, CLI or database. Use `npm run test:stripe:all` to include the installed CLI and two-firm PostgreSQL checks. The latter requires the migrated local sandbox database on `127.0.0.1:56458`, the local database password in `backend-microservices/.secrets/stripe-local.env` and the Stripe CLI. It uses simulated provider responses and loopback forwarding. Do not point these scripts at a production database.

| Ticket | Regression covered | Where to run it |
| --- | --- | --- |
| 01 | A malformed negative balance cannot silently offset another invoice in the same currency | Frontend |
| 02 | A listener outage disables collection while an active account keeps its management controls | Frontend |
| 03 | Retry before an expiry webhook rejects an unusable Checkout link and keeps the original attempt available for reconciliation | Two-firm PostgreSQL |
| 04 | The charge customer must match the firm's invoice customer before settlement | Billing service |
| 05 | A reused subscription session must belong to the stored session, mode, firm and plan | Platform service |
| 06 | A paid invoice under review stays visible without increasing the client's balance | Frontend |
| 07 | Leaving the TEST sandbox invalidates listener readiness until a new signing secret arrives | Local listener |

For the combined check, run `npm run test:stripe:flows` in `backend-microservices` with the Stripe CLI installed and the migrated local sandbox database running. This uses local provider fixtures and the installed CLI to deliver signed events to the webhook controller. It runs the worker against PostgreSQL with disposable firm data and rolls back both transactions. It covers payment MFA, revoked administrator access, restricted accounts, delayed payments, refunds, allocation replay, manual payment review and release after a voided credit. Two deliberate worker retry warnings are expected.

The combined check does not contact Stripe or use real firm credentials. Verify actual onboarding, charges, refunds and hosted invoices separately in the authorized sandbox.

Run the following command from `backend-microservices` with the migrated local sandbox database available. The command uses disposable firm IDs, simulated Stripe responses, an in-memory appointment record and local PostgreSQL. It generates its own webhook signing key. Neither an external Stripe account nor a public tunnel is required for these checks.

```sh
npm run test:stripe:local
```

The first check delivers locally signed events to the webhook handler. It intentionally interrupts each firm's appointment confirmation after the ledger write. One worker retry warning per firm is expected. The check verifies one payment and one confirmation after redelivery and checks pending refund retries. The second check verifies customer isolation, invoice publication, collection exclusivity and partial payments. Both roll back their fixtures. Use separate Stripe TEST accounts for the remaining external verification.

### Subscription checkout retries

The platform needs its own matching Stripe API credentials, webhook configuration and an existing price. Both checkout routes reuse a pending operation for an identical request. A changed request is blocked while the previous session is open. After Stripe confirms expiration, retry to start a new operation. When payment is complete, wait for signed confirmation. Review ambiguous timeouts older than 23 hours before creating any replacement. Reconciliation reports outstanding firm payments of any age and never changes a balance from a browser redirect.

### Existing restricted-key connections

The remaining key rotation and disconnect instructions apply to the original method. A firm using embedded Connect must not enter an individual restricted key. Existing payment history prevents silently replacing one account with another.

## Local TEST workspaces on this development PC

Choose [Abel-firm staff sign-in](http://127.0.0.1:8081/sign-in?tab=staff&tenant=abel-firm-948b717b) or [Cedar staff sign-in](http://127.0.0.1:8081/sign-in?tab=staff&tenant=cedar-law-demo) on port **8081**. The original app stays on **8080**. Each sandbox workspace has a one-time copy of the tenant, administrator profile and encrypted staff enrollment. Subsequent changes to passwords, payment enrollment and records stay in the environment where you make them. Use separate browser profiles when testing both firms at once.

1. Sign in with the firm's staff credentials and existing staff authenticator. Confirm the workspace name before entering any keys. Under [Settings](http://127.0.0.1:8081/app/settings) → **Integrations → Stripe payments**, enroll a separate payment authenticator if prompted. Wait for the next six-digit code before connecting.
2. Use embedded Connect as described above, or use the original restricted sandbox key and optional publishable key from the same firm account. For the original method, check **Test connection** and complete the browser checklist below with a new test client.
3. To restart this prepared sandbox, start Docker Desktop and the original backend. In `backend-microservices` run `npm run stripe:local:cli` for local Connect forwarding or `npm run stripe:local` for the Cloudflare tunnel. Run one instance at a time. Wait for the readiness message and keep the command running. The sandbox reads public site content and sends demo and founding requests to the original platform. Successful requests appear in [Platform Leads](http://127.0.0.1:8080/platform/leads) and can trigger the platform's configured notifications. Platform admin routes stay blocked on port 8081.
4. Each restart creates a new Quick Tunnel hostname. For a key-based connection, use **Rotate credentials** with the same account and a fresh payment code to register the new endpoint. For Connect, update the shared sandbox destination instead. Verify delivery.
5. Stop the foreground command with Ctrl+C. To stop the sandbox database and queues while retaining their data, run `docker compose -p serawit-stripe-local --env-file .secrets/stripe-local.env -f docker-compose.stripe-local.yml stop`. Preserve the volumes and matching key files.

The process sets `STRIPE_WEBHOOK_ORIGIN` in memory after a public HTTPS probe succeeds. The portal stays local. Only the generated probe and webhook POST requests for registered TEST routes are exposed. The launcher requires a migrated sandbox database, private environment file, key files and Cloudflare executable. Restarting does not import staff or create tenants.

For multiple workspaces, set `STRIPE_LOCAL_TENANT_IDS` in `backend-microservices/.secrets/stripe-local.env` to the comma-separated list of all approved sandbox tenant UUIDs, with the default workspace first. The launcher rejects missing, duplicate or unknown IDs and any LIVE configuration. A single workspace can still start without this setting.

## 1. Decide who does what

| Owner | Responsibility |
| --- | --- |
| VPS operator | Run the shared stack, secure key files, HTTPS gateway, database migrations and queue workers. Do this once per deployment. |
| Firm's Stripe owner | Set up the firm's own Stripe account, verify business details, manage bank details in Stripe and authorize a restricted key. |
| Firm administrator | Sign in to the correct firm, verify staff and payment MFA, connect and check events. Repeat per firm and mode. |
| Test client | Pay a sandbox invoice from that same firm through hosted Checkout. |

The original method connects an existing Stripe account using a restricted key. The platform's subscription account is separate from each firm's client payments. Never put a tenant's key in platform subscription settings or shared environment variables. Do not give a client or platform-only administrator the firm's key.

The database allows one configuration per tenant and mode and one tenant per Stripe account ID and mode. For two firms, use two independent Stripe accounts in that environment. Disconnecting keeps the original account ID for history. It does not free that account for another firm. Verify ownership before the first connection.

## 2. Prepare the shared server once

### Choose the right environment

- **Existing local split installation** — Preserve its databases, uploads and encryption files. Build a separate staging installation with a fresh database and its own queues, credentials and ports. Follow [the migration and import runbook](tenant-stripe.md#install-and-migrate) for existing tenants. Validate the original tenant IDs, staff memberships, MFA and balances before switching traffic. Do not recreate the legacy stack in place.
- **Fresh staging VPS** — Use the current gateway, user, platform, practice, communication and billing services. The production Compose file uses PostgreSQL database `serawitlaw_shared`, schema `app`, with separate application and Stripe roles. Redis supports dispatch and background jobs. RabbitMQ supports the service stack. Keep databases, brokers and service ports private.
- **Existing shared deployment** — Verify that the gateway and billing versions support the current routes, migrations through `008_payment_authenticator.sql` or later have succeeded, and an active worker is consuming the same deployment's queue.

### Set up the private environment

Use `backend-microservices/.env.example` as the starting point on a new host. Preserve existing values when upgrading. This is the Stripe-related subset for an example staging VPS. Replace both example domains with domains you control.

```dotenv
FRONTEND_URL=https://portal-staging.example.com
STRIPE_MODE=TEST
STRIPE_WEBHOOK_ORIGIN=https://hooks-staging.example.com
STRIPE_KEY_FILE=./.secrets/stripe.key
STAFF_MFA_KEY_FILE=./.secrets/staff-mfa.key
STRIPE_WORKER=true
GATEWAY_BIND_ADDRESS=127.0.0.1
```

- Use exactly one frontend origin for the hosted Checkout return URLs. Use a bare HTTPS origin for webhooks with no path, port, query or trailing slash. A dedicated hostname can serve all firms. The application appends a different random path per connection.
- Set independent high-entropy secrets for `POSTGRES_PASSWORD`, `PORTAL_RUNTIME_PASSWORD`, `STRIPE_RUNTIME_PASSWORD`, `JWT_SECRET`, `JWT_PLATFORM_SECRET`, `INTERNAL_SERVICE_KEY` and `CONTROL_PLANE_WEBHOOK_SECRET`. Use random URL-safe values of at least 32 characters for a new deployment. Replace example defaults. Restrict file access to the deployment operator. Keep all secret values out of source control, command arguments, browser configuration and logs.
- Compose builds the database URLs internally and mounts the key files into the correct services. `STRIPE_KEY_FILE` is a local encryption key file, unrelated to the Stripe publishable key. `STRIPE_SECRET_KEY`, `STRIPE_PLATFORM_TOKEN` and `STRIPE_PLATFORM_WEBHOOK_SECRET` are for platform billing. No shared tenant `whsec_` is required.
- On a **brand-new** installation with no existing key files, run the following commands from `backend-microservices`. For a restore or migration, restore the original matching keys and skip both generation commands. Back up keys separately from the database.

```sh
npm ci
npm run stripe:keygen
npm run stripe:keygen -- --staff-mfa
```

On a fresh, isolated host with its own empty volumes, configured environment and free gateway port, validate the configuration and start the shared stack. Keep the same Compose project name for subsequent commands.

```sh
docker compose -f docker-compose.prod.yml config --quiet
docker compose -f docker-compose.prod.yml up -d --build --wait --wait-timeout 180
docker compose -f docker-compose.prod.yml ps -a
```

Check the migration container exited successfully and the services are healthy. An empty installation still needs a provisioned firm, a password-enabled firm administrator and a test client. Changing a Compose environment file requires recreating the affected services in the shared deployment. Restarting an old container does not load a new environment file.

### Route webhooks through HTTPS

Point the webhook hostname to the VPS, provision a valid TLS certificate, and forward the original request to the gateway. This Nginx example belongs inside an existing HTTPS server block for a dedicated webhook hostname. The authenticated portal API is served separately. Adapt the upstream only if your gateway uses a different private address.

```nginx
location ~ "^/webhooks/stripe/[a-f0-9]{64}$" {
    if ($request_method != POST) { return 405; }
    access_log off;
    client_max_body_size 1m;
    proxy_pass http://127.0.0.1:3000;
    proxy_set_header Host $host;
    proxy_set_header X-Forwarded-Proto https;
    proxy_set_header Stripe-Signature $http_stripe_signature;
}
location / { return 404; }
```

Validate the proxy configuration before reloading it. Preserve the raw body and signature. Avoid redirects, sign-in challenges and HTML interstitials on this route. Keep path tokens, bodies and headers out of logs. The path begins with `/webhooks/stripe/`, without an `/api` prefix. The authenticated settings endpoint is `GET /api/payments/stripe/settings`. The UI's HTTPS readiness check only validates formatting. Confirm delivery using a real sandbox payment.

For a short-lived local API check, see [repeating the sandbox test](tenant-stripe.md#repeating-the-stripe-sandbox-test). That command creates a disposable firm and tunnel, tests a USD 1.00 PaymentIntent, then removes them. It cannot enable the existing local firm's settings page. For an ongoing browser test, use a stable staging hostname or a persistent tunnel restricted to the webhook route. A changed hostname requires updating the origin and re-registering the firm's webhook through credential rotation. [Cloudflare Quick Tunnels](https://developers.cloudflare.com/tunnel/get-started/quick-tunnels/) expire when the process stops.

## 3. Prepare each firm's Stripe account

1. Have an authorized firm representative confirm [Stripe availability in the business's country](https://stripe.com/global). Use the firm's real business location. Create an account at [Stripe registration](https://dashboard.stripe.com/register) or select the correct existing account.
2. Secure the Stripe login with MFA. For live processing, complete the [business verification checklist](https://docs.stripe.com/get-started/account/set-up), add the correct payout bank account in Stripe and resolve any payment or payout restrictions. The portal does not collect bank details or activate a merchant account.
3. Select a dedicated Stripe sandbox for the firm. Confirm the account name and environment before copying anything. Keep a private record of the expected Stripe account ID, firm, environment and responsible owner.
4. Open [Stripe API keys](https://dashboard.stripe.com/apikeys) in that account. Choose **Create secret key** and the use case for providing access to an integration. Choose **Custom permissions**. If your Dashboard shows **Create restricted key**, use that option. Name it for the firm, deployment and mode. Review the permissions, create the key and store it securely. See [Stripe's key instructions](https://docs.stripe.com/keys#create-a-secret-key).
5. Confirm the new key begins with `rk_test_`. An optional publishable key must start with `pk_test_` and come from the same account and sandbox. Full-access `sk_` keys are rejected by the normal tenant API. Do not send keys to support or paste them into chat.

### Restricted permissions for this implementation

These are the API operations used by the code. Stripe can group permissions differently across accounts. Test with a restricted key and check the denied request in [Workbench](https://dashboard.stripe.com/workbench) before granting more access.

| Stripe resource | Access to provide | Reason |
| --- | --- | --- |
| Current account identity | Read | Retrieve the account ID and validate it on connection tests |
| Checkout Sessions | Read and write | List, create hosted sessions and retrieve verified results |
| PaymentIntents | Read and write | Create, verify and reconcile payment attempts |
| Webhook endpoints | Read and write | List, register, verify and retire the per-tenant endpoint |
| Charges | Read | Check charge and refund state |
| Refunds | Read for connection, write for appointment refunds | List and retrieve refunds, create refunds when enabled |
| Disputes | Read | Verify dispute updates |
| Invoices | Read | Check invoice events |
| Subscriptions | Read | Check subscription events |

The controller checks all listed read operations even for firms that only use invoice checkout. Stripe may group charges and refunds. Enable only the required operations. If using a fixed VPS egress address, consider restricting the key to its outbound IP after verifying every worker's outbound address. Do not grant payout, transfer, bank account, API key management or organization administration rights for this flow. [Stripe key security practices](https://docs.stripe.com/keys-best-practices)

## 4. Connect the firm in the portal

1. Open the firm's portal and go to `/sign-in?tab=staff`. For local navigation use [staff sign-in](http://127.0.0.1:8080/sign-in?tab=staff). Select the intended firm or enter its slug if prompted. Verify the firm name before proceeding.
2. Sign in with an active **FIRM_ADMIN** or **SUPER_ADMIN** staff membership and complete staff verification. The server must verify the session at AAL2. A platform-only account does not grant firm access. The frontend can display the panel for an `ADMIN` label, but the billing controller accepts only the two named membership roles.
3. Go to [Settings](http://127.0.0.1:8080/app/settings) on local development, or `/app/settings` on your portal. Select **Integrations** and scroll to **Stripe payments**.
4. Confirm **Checkout environment · TEST**. Select **TEST** under **Account configuration**. This dropdown edits one configuration. The server's `STRIPE_MODE` controls the environment used for all new checkout attempts in that deployment.
5. If the payment authenticator has not been enrolled, enter your **staff account password** in **Confirm your password**, then choose **Set up authenticator**. This is separate from your Stripe password and Stripe Dashboard MFA.
6. In your authenticator app, add a new entry manually using the displayed setup key. Use a time-based six-digit code and label the entry with the firm and “SerawitLaw Payments”. Keep the existing staff sign-in entry. Do not share or screenshot the setup key. Each administrator enrolls separately.
7. Enter the new payment code and select **Verify payment authenticator**. Wait for **Payment authenticator verified**. Wait for a new 30-second code before the next action. If the public HTTPS warning remains, the operator must complete section 2. You can enroll before the webhook is ready.
8. Enter the following fields. Select **Connect account** once. The form clears after submitting, even when the request fails.

| Portal field | What goes there |
| --- | --- |
| Fresh six-digit authenticator code | Current unused code from the firm's payment authenticator |
| Restricted key for connection or rotation | The firm's `rk_test_` key |
| Publishable key (optional) | The matching `pk_test_` key, or leave blank |

9. Check that the expected `acct_` identifier, **ACTIVE**, masked key ending and a webhook URL appear. Verify that the hostname matches the intended deployment. A masked key confirms the last four characters only. The optional publishable key is checked for the mode prefix, so verify its ownership yourself.
10. Enter a fresh payment code and choose **Test connection**. Look for **Request completed**. The backend checks the Stripe account identity and the registered endpoint's enabled status and URL. A successful check alone does not prove delivery, settlement or refund permissions.

### What happens on connection

The server uses the authenticated membership to choose the firm, checks the restricted key, verifies the account and creates a Stripe webhook with a unique random URL. It stores the API key and the newly issued endpoint signing secret encrypted under the server's billing key. It does not require a webhook secret field in the form. Creating an extra manual endpoint can cause confusion. A signing secret from another endpoint or the Stripe CLI cannot be reused here. See [Stripe webhook creation](https://docs.stripe.com/api/webhook_endpoints/create) and [signature verification](https://docs.stripe.com/webhooks/signature).

## 5. Test a real browser checkout in the sandbox

Use a test tenant and test client with no real client or matter information. Confirm both Stripe and the application are in TEST. Keep the staff and client sessions in separate browser profiles.

1. As authorized staff, open **Billing** at `/app/billing`, choose **Create Invoice**, pick the firm's test client and create a USD 1.00 invoice. Complete any required dates or line items. Turn off email delivery for the test. Confirm it is due with an outstanding balance.
2. As that client, sign in to the same firm and open **Payments** at `/client/payments`. Select **Pay Now** for that invoice. On the Stripe-hosted page confirm the expected firm, amount and currency.
3. For a sandbox card payment use `4242 4242 4242 4242`, any future expiration date, any three-digit CVC and a valid test postal code if requested. Never use these details in live mode. [Stripe test payment methods](https://docs.stripe.com/testing)
4. After returning, allow time for worker processing. If the portal displays **Payment pending**, check the invoice before retrying. A successful return URL cannot mark an invoice paid.
5. In the same Stripe sandbox, check **Payments** and [Webhook deliveries](https://dashboard.stripe.com/webhooks). Find the endpoint registered by this firm. For a successful card Checkout, look for `checkout.session.completed` and a successful HTTP delivery. For the direct PaymentIntent test, look for `payment_intent.succeeded`.
6. In the firm's **Stripe payments → events** tab, confirm the relevant event reaches **PROCESSED**. Check client and staff views for **PAID**, exactly one successful payment and no remaining balance. An HTTP 200 means the event was accepted. The worker still has to verify the payment and commit the ledger update.
7. Enter a new payment code and choose **Reconcile**. Review the **reconciliation** tab. The check compares successful Stripe PaymentIntents from the previous 24 hours with paid local attempts for this configuration. It reports discrepancies without changing invoices. Unrelated activity on a shared sandbox can produce discrepancies.
8. Before rollout, repeat for another tenant with a separate Stripe account. Confirm that each firm's administrators see only their own configuration, invoice and events. Test cancellation, a failed payment, a duplicate delivery and any intended refund workflow in staging. An unpaid or canceled checkout must never count as paid.

**Evidence so far** — The isolated sandbox API test used a test-only controller that accepted a standard sandbox secret. It verified staff and payment MFA, account registration, a real signed delivery, a USD 1.00 PaymentIntent, one payment and outbox event, reconciliation and disconnect. It did not exercise a normal restricted-key connection, hosted browser Checkout, a production VPS or the existing tenant's database. Repeat the browser checklist before relying on the live workflow.

## 6. Maintain the connection

- **Rotate credentials** — Create a replacement restricted key for the same Stripe account and mode. Enter the replacement key, matching optional publishable key and a new payment code. Select **Rotate credentials**. The server creates a new webhook, retains the old local route temporarily for late events and attempts to retire the previous endpoint. Verify the new connection and delivery, confirm the old endpoint is retired and revoke the previous key in Stripe. If credentials were exposed, prioritize immediate containment and review Stripe access logs.
- **Replay** — Resolve the underlying issue first. An event marked **DEAD_LETTER** is eligible for **Replay** with a fresh payment code. Check the final status and payment count. The event list pages through 25 records at a time.
- **Disconnect** — First resolve open payment attempts and unprocessed events. Then choose the correct mode, enter a new code and select **Disconnect**. Confirm removal in the portal and in Stripe. Revoke the integration key separately in Stripe. Never delete payment history to bypass a conflict.
- **Lost payment authenticator** — The current UI has no self-service reset for an already confirmed factor. Escalate to the authorized operator for an identity-verified recovery procedure. Avoid deleting MFA records or bypassing staff verification.
- **Go live** — Use a separate production deployment with a stable HTTPS hostname, production database, queues and encryption keys. Ensure the firm has completed Stripe verification and confirmed the correct payout destination. Configure `STRIPE_MODE=LIVE` in that deployment and select **LIVE** in the form. Use `rk_live_` and optionally `pk_live_` from the intended live account. Repeat connection checks for each firm. Do not flip an existing deployment's mode with open attempts. The server mode affects all tenants. Verify monitoring, recovery, refunds and actual restricted-key permissions before accepting real client payments.

## 7. Troubleshoot by symptom

| Symptom | Check or action |
| --- | --- |
| Public HTTPS warning or disabled Connect button | Check the billing container's effective `STRIPE_WEBHOOK_ORIGIN`. Use the bare HTTPS hostname. Confirm the current shared build is running. |
| Cannot GET /api/payments/stripe/settings | Check the frontend API base, gateway forwarding for `/api/payments`, and that the billing settings module is deployed. |
| 401, 403 or Verification required | Confirm staff sign-in, firm selection, current AAL2 session, active membership and the required role. For an action, check the payment code too. |
| Use the next authenticator code | Use the payment entry, turn on automatic device time and wait for a fresh code. After repeated failures, allow five minutes before retrying. |
| Provide a restricted key for this mode | Verify the `rk_test_` or `rk_live_` prefix. Remove whitespace. Ensure the dropdown matches the key. |
| Identity or read permissions failed | Check Stripe request logs for the denied operation, adjust the restricted key and verify any IP allowlist. |
| Registration failed | Confirm webhook endpoint write permission, correct HTTPS URL, database grants and that another firm has not claimed this account in this mode. Check provider and service errors without sharing secret values. |
| Endpoint or account mismatch | Check for a changed tunnel, changed hostname, disabled destination or wrong account. Rotate credentials for the original account after fixing the origin. |
| Stripe reports 404 or 400 on delivery | Verify the exact webhook path, current token, original request bytes, signature header, server clock and mode. Do not accept unsigned requests. |
| Stripe succeeded but invoice is unpaid | Check delivery, the event status, Redis, worker logs, queue backlog and the original invoice balance. Reconcile before retrying. Never force payment based on a browser redirect. |
| Firm Stripe account unavailable | Confirm an ACTIVE configuration exists for the server's checkout mode and the intended tenant. |
| Protected secret unavailable | Check the mounted encryption key and its backup for this database. A newly generated key cannot decrypt existing records. |

For support, record only the firm identifier, environment, timestamp, event ID and error status. Redact key material, passwords, setup codes, bearer tokens, customer details and complete webhook paths.
