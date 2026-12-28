# SerawitLaw API — Complete Role-Based & End-to-End Postman Suite

## Files
- [`SerawitLaw_API.postman_collection.json`](./SerawitLaw_API.postman_collection.json) — Postman v2.1 collection (`130` requests across folders `00`–`09`) covering all 20 backend route modules with automated `pm.test(...)` assertions and chained environment variables.
- [`SerawitLaw_Local.postman_environment.json`](./SerawitLaw_Local.postman_environment.json) — Localhost environment (`http://localhost:5000/api`) with seeded role accounts (`SUPER_ADMIN`, `ATTORNEY`, `PARALEGAL`, and `CLIENT` defaulting to `abeldesalegn92@gmail.com`).
- [`sample-upload.pdf`](./sample-upload.pdf) — Valid `%PDF-1.4` binary used for multipart document and chat-attachment uploads.

## Quick Start in Postman
1. **Import** both `SerawitLaw_API.postman_collection.json` and `SerawitLaw_Local.postman_environment.json` into Postman.
2. Select **SerawitLaw Localhost (Port 5000)** in the top-right environment dropdown.
3. Ensure Postman's working directory is the repository root (`serawitlaw/`) so `postman/sample-upload.pdf` resolves automatically on multipart requests.
4. Click **Run collection** to execute the entire 130-request role-based end-to-end suite sequentially.

## Flow & Role Breakdown
- **00. Auth & Role Setup**: Registers/signs in `SUPER_ADMIN` (`serawit@serawitlaw.com`), `ATTORNEY` (`attorney@serawitlaw.com`), `PARALEGAL` (`sarah.paralegal@serawitlaw.com`), and `CLIENT` (`abeldesalegn92@gmail.com`), saving `adminToken`, `attorneyToken`, `paralegalToken`, `clientToken`, and `clientId`.
- **01. RBAC Access Control & Isolation Checks**: Confirms `401` when unauthenticated, `403` when `CLIENT` attempts staff-only endpoints (`POST /clients`, `POST /matters`, `POST /appointments`, `POST /tasks`, `GET /invoices/cron-status`, `GET /tenants/smtp`), and client row ownership scoping.
- **02. Flow 1 — Public Intake, Leads & Clients CRUD**: Public contact inquiry, paid public video booking (dispatches confirmation email to `abeldesalegn92@gmail.com` with Jitsi link), and full `leads` / `clients` CRUD.
- **03. Flow 2 — Full Consultation State Machine**: `POST /appointments` -> `accept` -> `checkout` -> `verify-payment` -> `send-meeting-email` -> `GET/PUT` -> `reschedule` -> `reschedule/accept` -> `convert-to-matter` -> `no-show` / `cancel` / `DELETE`.
- **04. Flow 3 — Case Matters, Intakes, USCIS Forms & Client Tasks**: USCIS form lookup, matter creation, intake submission, stage advance (email + notification), `client_visible` task creation, client completion (`PATCH /complete`), and cleanup.
- **05. Flow 4 — Documents Upload, Metadata CRUD, Review & Binary Download**: Staff & client multipart PDF uploads, tokenized `?token=` binary stream download, `NEEDS_REVISION` & `APPROVED` email notifications, and metadata CRUD.
- **06. Flow 5 — Messaging, Attachments & Read Receipts**: Multi-thread creation, `/messages/attachments` upload & binary download, message replies via both endpoints, and `PATCH /read` read receipts.
- **07. Flow 6 — Billing, Checkout, Payment Plans, Reminders, Cron & Receipts**: Invoices CRUD, due notice & payment request SMTP emails to `abeldesalegn92@gmail.com`, cron status & manual sweep, client checkout, payment plans, payment reminders, manual payment recording, and HTML receipt (`/receipt?token=`).
- **08. Flow 7 — Notifications, Dashboard, Employees, Profiles, Practice Setup, Audit & Tenants**: Persisted notifications, dashboard analytics, employees/profiles CRUD, practice area/matter type/stage templates, audit logs, tenant CRUD, and live `POST /tenants/smtp/test` delivery to `abeldesalegn92@gmail.com`.
- **09. Flow Cleanup**: Removes the temporary synthetic test invoice and E2E test matter created during the run.
