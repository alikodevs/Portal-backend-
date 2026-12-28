# Current work

## Enabled practice dashboards and management
- [ ] Automatically show enabled practices in staff navigation and Home with live, practice-scoped KPIs.
- [ ] Connect practice dashboards to filtered matters, configured stages, client management, tasks, documents and billing.
- [ ] Verify enable/disable, KPI drilldowns, case creation and client links; preserve existing records and security.

## Current request: complete admin and client together
- [ ] Deliver remaining shared foundation, configuration and connected workspace features in one coordinated pass.
- [x] Run available rule tests and public desktop/mobile checks; record unavailable external services and authenticated checks explicitly.
- [x] Add preserved tenant-to-firm mapping, offices, shared practice/matter/stage configuration and protected case workspace records.
- [x] Add client Home prioritization, My Case/timeline, short intake feeding leads, profile/password controls and searchable help.
- [x] Add connected document requirements, multi-file/camera uploads, signed previews and persistent client notifications.
- [x] Add server-created I-485 client requests/staff task, protected trust ledger records and atomic verified invoice payment processing.
- [x] Pass 10 unit tests and rollback database checks for I-485 workflow, firm mapping, negative trust protection and service-only payment confirmation; current app check passed.
- [ ] Authenticated workspace/client flow readback: blocked by current staff session requiring its existing authenticator; separate client test session not available.
- [ ] Full suite completion is NOT achieved: configuration builders/version packs, full Spanish, e-signatures/PDF form fill/OCR, conflicts, deadline engine/escalations, workflow builder, scheduling, receipts/autopay, advanced reporting/platform/CMS and 50k-record QA still require implementation.

## Complete specification v1.0 — authoritative delivery checklist
- [ ] 1: Staff invitations, granular permissions, mandatory MFA, ethical walls, hosted booking payments.
- [x] 1a: Require authenticator verification for staff dashboard/data/storage; remove simulated booking/card inputs; verify gate, booking review, mobile width and seven access tests.
- [x] 1b: Add default role catalog, server-enforced module/action permissions, invitation links/acceptance, access-management screen and restrictive case/document boundaries; verify signed-in AAL1 denials and invalid invitation rejection.
- [ ] 1c: Successful administrator invitation → acceptance → authenticator enrollment → role/wall management readback (requires the owner to complete authenticator verification in the preview); email invitations require delivery configuration.
- [ ] 2: Firms, offices, teams, jurisdictions and safe legacy tenant mapping.
- [ ] 3–4: Configuration engine and versioned practice packs.
- [ ] 5–7: Shared client components, both navigation shells, portal ownership/realtime.
- [ ] 8–11: Live KPI engine, practice dashboards, lead conflict checks, matter workspace.
- [ ] 12–13: Lifecycle client Home, short/full bilingual intake.
- [ ] 14–17: Calendar/deadlines, automation, complete Action Center and My Case.
- [ ] 18–21: Documents, signatures/forms, staff inbox and client messaging.
- [ ] 22–23: Configurable scheduling, linked portal booking and paid confirmation.
- [ ] 24–27: Time/billing, trust ledger/reconciliation, client receipts/autopay and practice tools.
- [ ] 28–30: Profile/help, reporting/platform controls, Spanish, accessibility and full acceptance QA.
- [ ] External integrations: Payments reconnection; calendar/meetings and SMS connections required before their end-to-end checks.

- [x] Separate client and staff dashboard access; verified staff redirects, signed-out routing, access-check recovery and role isolation tests.

## Coordinated rebuild (single coordinated delivery)
- [ ] Admin 1: protected membership, invite-only onboarding, permission matrix, MFA, ethical walls, hosted booking payments.
- [ ] Admin 2–9: firms/jurisdictions, configuration/packs, shell/KPIs, leads/conflicts and matter workspace.
- [ ] Client 1–6: shared navigation/components, data/security, Home, intake, To-Do and My Case.
- [ ] Admin 10–18 and Client 7–12: shared workflows, documents, communications, scheduling/billing, trust, help and final QA.
- [x] Admin 1a: remove public staff signup, protect role/firm fields, preserve staff memberships and gate staff pages.

- [x] Correct public consultation buttons and portal width constraints.
- [x] Restore linked-record queries and billing table scrolling.
- [x] Verify signed-in staff pages, client read screens and mobile client-list navigation at 375px.
- [x] Verify staff access-check failure presents retry and recovers after retry.
- [x] Resolve observed shared UI ref warnings by correcting preview helper configuration; remove duplicate assignment badge keys.
- [x] Add protected client actions and staff creation/review controls; verify create → submit → approve → client Done readback.
- [ ] Complete client actions: bilingual copy, due dates, type-specific completion, immediate updates, reminders and isolated-client permission tests.
- [x] Review uploaded Serawit Client Portal build brief.
- [x] Review all 12 stages against the current app; do not start rebuilding yet.
- [x] Review the firm-admin brief and reconcile it with the client-portal brief; no implementation yet.
- [ ] Verify invoice payment completion (blocked: Payments test connection expired).