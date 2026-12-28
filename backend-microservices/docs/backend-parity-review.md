# Backend migration review before implementation

**Historical baseline.** The counts and findings below describe the initial review. See [Migration status](migration-status.md) for the implementation, remaining dependencies and rollout checks.

I compared the Express mounts in [app.js](../../backend/src/app.js) and [routes](../../backend/src/routes) with the Nest controllers and modules in [apps](../apps) and [subscription-server](../../subscription-server/src). I also checked the current frontend callers, scheduled jobs, event consumers, schemas and migration script. Paths below are relative to the repository root unless linked.

| Original API | Legacy method and path pairs | Declared in microservices | Only in subscription-server | No exact match in either |
|---|---:|---:|---:|---:|
| Firm, client and operations | 144 | 109 | 0 | 35 |
| Platform | 70 | 0 | 12 | 58 |
| Total | 214 | 109 | 12 | 93 |

**105 of 214 original routes have no exact match in backend-microservices.** The inventory counts explicit HTTP methods under `/api`, including health, seed and both Stripe webhooks. It excludes static files, the SPA fallback, preflight and implicit methods. A matching declaration establishes only that the method and path exist. Some matches have incompatible request bodies, responses or side effects. See the [route inventory](#route-inventory) for every unmatched pair.

## Release blockers

### 1. The gateway strips service prefixes

[Gateway main.ts, lines 28–52](../apps/api-gateway/src/main.ts#L28) mounts the proxy at each resource path. Express removes the mount path before the installed proxy forwards the request. The downstream controllers include that path in their declarations. With the default service URLs, even existing routes can return 404. The dashboard is implemented directly in the gateway and does not use these proxy mounts for incoming requests.

A local Express echo service using the same mount pattern, proxy options and installed dependencies received these paths.

| Requested | Received downstream |
|---|---|
| `/api/auth/login` | `/login` |
| `/api/clients` | `/` |
| `/api/matters?limit=10` | `/?limit=10` |
| `/api/invoices/123` | `/123` |
| `/api/messages/threads` | `/threads` |

Preserve the original path and query string. Test each service through the gateway, including file uploads and Stripe webhooks.

### 2. Public intake and paid booking cannot complete

- The free or request-based flow calls `POST /api/intakes/public` in [intakeService.ts](../../src/services/intakeService.ts#L30). [IntakesController](../apps/practice-service/src/intakes/intakes.controller.ts#L12) only lists and saves authenticated intake responses. The original [public intake](../../backend/src/controllers/intakeController.js) also handles lead creation, slot availability, appointment creation and booking emails.
- [BookingPage.tsx](../../src/pages/public/BookingPage.tsx#L306) sends consultation and contact details. An isolated Nest test using that request shape returned HTTP 400 because [PublicBookingSessionDto](../apps/billing-service/src/payments/payments.controller.ts#L22) requires `amount`, `success_url` and `cancel_url`. The [original handler](../../backend/src/controllers/stripeController.js#L116) resolves the firm's price, reserves a slot, creates a lead and appointment, and returns a reference. The new handler only starts checkout.
- [Session verification and webhook handling](../apps/billing-service/src/payments/payments.controller.ts#L73) do not run the [original fulfillment process](../../backend/src/services/stripeService.js#L253). Verification returns Stripe status and metadata. The webhook updates an existing invoice when its metadata is present, without creating a payment row or confirming the appointment. It also lacks the asynchronous checkout success branch. The [booking confirmation screen](../../src/pages/public/BookingPage.tsx#L153) expects an appointment and email result.

### 3. Payment status and collection workflows differ

- [Manual payment recording](../apps/billing-service/src/payments/payments.controller.ts#L151) marks the invoice paid on each entry. The [original payment controller](../../backend/src/controllers/paymentController.js#L142) totals successful payments, waits until the balance is covered and updates linked appointments. A partial payment can therefore close an invoice prematurely.
- Both `GET /api/payments/plans` and `GET /api/payments/reminders` reached the payment-by-ID query in a local Nest test with mocked persistence. [Billing module registration](../apps/billing-service/src/app.module.ts#L27) puts [GET by ID](../apps/billing-service/src/payments/payments.controller.ts#L140) before the [static routes](../apps/billing-service/src/payment-plans/payment-plans.controller.ts#L18). The handler received `plans` and `reminders` as IDs.
- Invoice checkout, payment requests, receipt download, due notices and reminder creation or sending have no matching routes. The frontend still calls them in [billingService.ts](../../src/services/billingService.ts#L33) and [useBilling.ts](../../src/hooks/useBilling.ts#L120). The new void operation covers only one invoice state change.

### 4. The migration does not preserve all existing data

[The MySQL import](../scripts/migrate_mysql_to_postgres.ts#L29) reads 15 tables from one configured database per run. It does not copy documents or uploaded files, case assignments, intake responses, injury details, stage templates, USCIS forms, custom roles, audit logs, notifications, payment reminders or platform records. Existing installations using [separate tenant databases](../../backend/src/config/tenantDb.js#L274) need per-database coverage. The importer treats any source query error as a missing table, so a run can continue with skipped data.

- [Appointment import](../scripts/migrate_mysql_to_postgres.ts#L231) copies the old status directly and omits invoice and payment links. The [practice schema](../apps/practice-service/prisma/schema.prisma#L60) cannot represent `REQUESTED`, `ACCEPTED_PENDING_PAYMENT`, `CONFIRMED` or `RESCHEDULE_PROPOSED`. Its lead and appointment case types also omit 11 [legacy values](../../backend/src/models/enums.js#L30), including divorce, criminal defense and real estate.
- [Legacy invoices](../../backend/src/models/Invoice.js#L21) allow a missing client. [Billing invoices](../apps/billing-service/prisma/schema.prisma#L55) require one, and the importer passes the original value through. Incompatible rows can fail a batch.

Before cutover, map the unsupported states and relationships, then reconcile row counts, file downloads, balances and appointment links for each firm on a staging copy.

## Other incomplete workflows

| Area | User-visible difference and evidence |
|---|---|
| Platform administration | [The original platform router](../../backend/src/routes/platformRoutes.js#L128) includes firm provisioning, user management, subscriptions, invoicing, metrics, two-factor setup, team invitations, lead conversion, support replies, content releases, audit and settings. The gateway has no `/api/platform` mapping. [The separate server](../../subscription-server/src/firms/firms.controller.ts#L22) implements a subset, with some alternatives such as `admin/tickets` for the support list. The [admin client](../../src/lib/platform/api.ts#L30) uses a cookie session, while the [new login](../../subscription-server/src/auth/auth.controller.ts#L21) returns a token. Routing alone will not restore the admin UI. |
| Consultation lifecycle | [AppointmentsController](../apps/practice-service/src/appointments/appointments.controller.ts#L97) sets acceptance to `BOOKED`, applies rescheduling immediately from `date_time` and returns the unchanged record on reschedule acceptance. The [frontend](../../src/services/appointmentService.ts#L50) sends `proposedDateTime`. The [original workflow](../../backend/src/controllers/appointmentController.js#L657) supports proposals, acceptance, meeting links, reminders and cancellation refunds. The new cancellation only changes status. |
| Conversion to a matter | [The original conversion](../../backend/src/controllers/appointmentController.js#L976) reuses an existing conversion, creates or finds a client for a lead, marks the lead retained and applies the retainer. [The new method](../apps/practice-service/src/appointments/appointments.controller.ts#L146) creates an intake-stage matter with the current client ID on each call. A retry can create another matter. |
| Reminders and email | [Manual processing](../apps/billing-service/src/invoices/invoices.controller.ts#L55) counts up to 50 invoices and reports them processed without sending notices. [The worker](../apps/billing-service/src/jobs/invoice-scheduler.service.ts#L20) publishes overdue events, but [the consumer](../apps/communication-service/src/events/events-consumer.service.ts#L34) does not subscribe to them. [The appointment worker](../apps/practice-service/src/jobs/appointment-scheduler.service.ts#L22) republishes booking events every 15 minutes for the next 24 hours without a sent marker or recipient email. This can repeat booking notifications and skip reminder emails. [Outgoing mail](../apps/communication-service/src/mail/mail.service.ts#L9) uses environment settings, even though the tenant service stores and tests firm SMTP settings. |
| Event delivery | [Appointment creation](../apps/practice-service/src/appointments/appointments.controller.ts#L62) and [payment recording](../apps/billing-service/src/payments/payments.controller.ts#L175) both store an outbox event and publish directly. [The event bus](../libs/event-bus/src/index.ts) generates a new ID for direct publication and uses the stored row ID during relay. With both active, the consumer's ID check cannot recognize the two copies as one event. |
| Sign-in and profile | [The Google caller](../../src/services/authService.ts#L50) sends `idToken`, `portal` and `firm_slug`. [The new handler](../apps/user-service/src/auth/auth.controller.ts#L215) expects `id_token` and resolves only client accounts. Profile updates omit password and email preferences, the avatar route is absent, and `/auth/me` returns token claims instead of reloading the profile. |
| Firm settings and onboarding | [TenantContext](../../src/contexts/TenantContext.tsx#L218) uses the current firm to load branding. [The controller](../apps/user-service/src/tenants/tenants.controller.ts#L23) requires sign-in and resolves an ID, while the original supports public slug selection. The update omits logo, branding and enabled modules. Creating a tenant row and publishing an event does not reproduce [the provisioning endpoint](../../backend/src/controllers/tenantController.js#L199). |
| Staff and client administration | [Employee operations](../apps/user-service/src/employees/employees.controller.ts#L13) omit detail, removal, credential setup and delivery, and the employee case list and bulk assignment used by [useEmployees](../../src/hooks/useEmployees.ts#L195). Matter-level assignment routes still exist. Client deletion is missing. |
| Dashboard | [The gateway](../apps/api-gateway/src/dashboard/dashboard.controller.ts#L22) uses five counts for both overview and stats and substitutes zero when a service fails. The [dashboard client](../../src/services/dashboardService.ts#L64) expects time periods, KPIs, trends, work queue, consultations, caseload and deadlines, plus separate stats. |
| Matters, intake and forms | [Matter creation](../apps/practice-service/src/matters/matters.controller.ts#L96) omits [disabled practice checks and reference generation](../../backend/src/controllers/matterController.js#L90). The injury model exists, but its dedicated read and save routes are absent. [USCIS form listing](../apps/practice-service/src/practices/practices.controller.ts#L127) ignores the original case-type filter and has no edit route. |
| Documents | [Reupload](../../src/pages/client/ClientDocumentsContent.tsx#L102) supplies `replace_document_id`. [The upload handler](../apps/practice-service/src/documents/documents.controller.ts#L46) always creates a document. The status patch omits the original status email and does not cover the old general update. |
| Tasks and messages | [Task completion](../apps/practice-service/src/tasks/tasks.controller.ts#L49) always sets `DONE`, losing reopening and staff notification. [Thread creation](../apps/communication-service/src/messages/messages.controller.ts#L91) ignores the subject and initial message sent by [MessagesPage](../../src/pages/app/MessagesPage.tsx#L143). |
| Response fields | Many handlers return raw Prisma results such as `dateTime` and `clientId`. [The HTTP client](../../src/services/apiClient.ts#L100) unwraps `data` without converting keys. Screens expecting `date_time` and `client_id` need compatible serialization. |
| Health and seed | The gateway exposes [GET /health](../apps/api-gateway/src/health.controller.ts#L5) for its own status. It does not reproduce `GET /api/health` with database readiness. The seed script remains available as an npm command. The missing HTTP seed route may be an intentional operational change. |

## Verification and recommended order

The microservices TypeScript check passed. All 13 Jest tests across 9 suites passed. The proxy echo test and isolated Nest billing tests above checked routing and validation separately from that suite. They used local test services or mocks. No live database migration, payment, email, external deployment or complete multi-service run was performed.

1. Preserve the gateway paths and fix billing route order. Confirm forwarding with real frontend request shapes.
2. Restore free and paid booking, partial payment handling, payment fulfillment, refunds and receipts. Include retries, rescheduling and duplicate webhook delivery in regression tests.
3. Rehearse migration against representative firm records and verify that data and files remain accessible.
4. Decide which platform operations the subscription server owns. Keep the existing platform routes available until their replacements work with the admin client.
5. Verify the remaining frontend workflows, including profile updates, dashboard data, document replacement and scheduled email delivery.

## Route inventory

Each method counts once. A different method or URL requires a client change or a compatibility route. The tables include those cases even if a similar operation exists.

### 35 non-platform routes without an exact match

| Legacy path | HTTP methods |
|---|---|
| `/api/appointments/:id` | GET, DELETE |
| `/api/appointments/:id/checkout` | POST |
| `/api/appointments/:id/send-meeting-email` | POST |
| `/api/auth/avatar` | POST |
| `/api/clients/:id` | DELETE |
| `/api/documents/:id` | GET, PUT, DELETE |
| `/api/employees/:id` | GET, DELETE |
| `/api/employees/:id/cases` | GET, POST |
| `/api/employees/:id/credentials` | POST |
| `/api/employees/:id/send-credentials` | POST |
| `/api/health` | GET |
| `/api/intakes/injury/:matterId` | GET, POST, PUT |
| `/api/intakes/public` | POST |
| `/api/invoices/:id` | PUT, DELETE |
| `/api/invoices/:id/checkout` | POST |
| `/api/invoices/:id/receipt` | GET |
| `/api/invoices/:id/request-payment` | POST |
| `/api/invoices/:id/send-due-notice` | POST |
| `/api/invoices/checkout` | POST |
| `/api/payments/reminders` | POST |
| `/api/payments/reminders/:id/send` | PATCH |
| `/api/payments/reminders/process-due` | POST |
| `/api/seed` | POST |
| `/api/tasks/:id` | GET |
| `/api/tenants/:id` | DELETE |
| `/api/tenants/provision` | POST |
| `/api/uscis-forms/:idOrCode` | PATCH |

### 58 platform routes without an exact match in either project

| Legacy path | HTTP methods |
|---|---|
| `/api/platform/admin/audit` | GET |
| `/api/platform/admin/auth/2fa/disable` | POST |
| `/api/platform/admin/auth/2fa/enable` | POST |
| `/api/platform/admin/auth/2fa/setup` | POST |
| `/api/platform/admin/auth/accept-invite` | POST |
| `/api/platform/admin/auth/invite/:token` | GET |
| `/api/platform/admin/auth/logout` | POST |
| `/api/platform/admin/auth/me` | PATCH |
| `/api/platform/admin/auth/password` | POST |
| `/api/platform/admin/billing/invoices` | GET |
| `/api/platform/admin/billing/invoices/:id` | PATCH |
| `/api/platform/admin/billing/subscriptions` | GET |
| `/api/platform/admin/content/:key` | PUT |
| `/api/platform/admin/content/:key/discard` | POST |
| `/api/platform/admin/content/publish` | POST |
| `/api/platform/admin/content/releases` | GET |
| `/api/platform/admin/content/releases/:id/restore` | POST |
| `/api/platform/admin/firms/:id` | GET, PATCH, DELETE |
| `/api/platform/admin/firms/:id/checkout-link` | POST |
| `/api/platform/admin/firms/:id/invoices` | POST |
| `/api/platform/admin/firms/:id/portal` | POST |
| `/api/platform/admin/firms/:id/portal-link` | POST |
| `/api/platform/admin/firms/:id/status` | POST |
| `/api/platform/admin/firms/:id/subscription` | PUT |
| `/api/platform/admin/firms/:id/subscription/cancel` | POST |
| `/api/platform/admin/firms/:id/subscription/resume` | POST |
| `/api/platform/admin/firms/:id/users` | POST |
| `/api/platform/admin/firms/:id/users/:userId` | PATCH, DELETE |
| `/api/platform/admin/firms/import-portal` | POST |
| `/api/platform/admin/firms/portal/status` | GET |
| `/api/platform/admin/leads` | POST |
| `/api/platform/admin/leads/:id` | GET, PATCH, DELETE |
| `/api/platform/admin/leads/:id/convert` | POST |
| `/api/platform/admin/leads/:id/notes` | POST |
| `/api/platform/admin/metrics/overview` | GET |
| `/api/platform/admin/plans/:id` | PATCH, DELETE |
| `/api/platform/admin/plans/:id/sync-stripe` | POST |
| `/api/platform/admin/settings` | GET, PUT |
| `/api/platform/admin/support` | GET, POST |
| `/api/platform/admin/support/:id` | GET, PATCH |
| `/api/platform/admin/support/:id/messages` | POST |
| `/api/platform/admin/team` | GET, POST |
| `/api/platform/admin/team/:id` | PATCH |
| `/api/platform/admin/team/:id/reinvite` | POST |
| `/api/platform/admin/team/:id/reset-2fa` | POST |
| `/api/platform/admin/team/directory` | GET |
| `/api/platform/admin/users` | GET |
| `/api/platform/health` | GET |

### 12 platform routes declared only in the separate subscription server

| Legacy path | HTTP methods |
|---|---|
| `/api/platform/admin/auth/login` | POST |
| `/api/platform/admin/auth/me` | GET |
| `/api/platform/admin/content` | GET |
| `/api/platform/admin/firms` | GET, POST |
| `/api/platform/admin/leads` | GET |
| `/api/platform/admin/plans` | GET, POST |
| `/api/platform/public/leads` | POST |
| `/api/platform/public/site` | GET |
| `/api/platform/public/support` | POST |
| `/api/platform/webhooks/stripe` | POST |
