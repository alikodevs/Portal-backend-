# Complete Serawit Legal Suite — remaining delivery

Use the uploaded merged v1.0 specification as the authoritative scope. Preserve records, memberships and legacy links. Keep staff and client dashboards separate.

## Already addressed in this pass
- Staff dashboard, legacy staff data policies and document storage now require authenticator verification and protected membership.
- Removed simulated card collection and false payment confirmations. Online booking is explicitly unavailable until hosted payments are restored.
- Seven access tests passed; signed-in staff verification gate and booking review were checked on desktop and 375px mobile with no runtime errors.

## Ordered implementation
1. **Finish security and payments:** invitation acceptance, permission matrix and ethical walls; verify authenticator enrollment and recovery end to end. Reconnect existing Payments, implement hosted appointment Checkout and verified receipts. Test no unauthorized staff access or forged paid state.
2. **Shared foundation:** map existing tenants to firms without losing data; add offices, teams, jurisdictions, courts, agencies and holidays. Build one shared configuration engine for practice areas, matter types, fields, stages, document checklists, intake, workflows and KPIs. Seed the specified practice packs and migrate existing cases safely.
3. **Both working dashboards:** corporate navigation and accessible shared cards/statuses; role-based staff Home and practice dashboards; lifecycle client Home, matter switcher and prioritized next action. Make every KPI open the matching filtered list.
4. **Intake and cases:** lead pipeline, reviewed conflict checks, client invitations, full matter workspace, bilingual short/full intake, client My Case and type-specific Action Center.
5. **Connected daily work:** jurisdiction-aware deadlines, workflow execution, document requests/review/versioning, agreement signatures and audit certificates, USCIS forms, separate internal/client messaging, scheduling and appointment management.
6. **Money and practice tools:** time/expenses, invoices, partial payments, payment plans with consent and retries, verified receipts, settlement statements, protected trust ledger and three-way reconciliation; immigration, injury and other practice tools.
7. **Final product checks:** profile/security/help, consent-aware notifications, Spanish, reports, portal visibility controls, platform administration, website controls and accessibility.

## Acceptance gates
After each stage, run focused behavior and ownership tests plus a signed-in staff-to-client readback using real test inputs. Remove temporary records when safe; retain audits.
Final acceptance includes firm/client row and file isolation, invitation plus MFA, I-485 workflow appearing in the portal, KPI/list agreement, WA/NY holiday deadlines, non-negative trust balances, verified Stripe receipts, full Spanish coverage, mobile/keyboard access and the specification's 50k-matter performance target.

## Dependencies and limits
- Existing Payments is disconnected; no payment completion can be claimed until reconnected and verified.
- Calendar/meeting and SMS delivery require connected providers and actual firm settings.
- Do not invent approved legal deadline rules, trust compliance settings, office hours or fee policies; use configurable drafts until the firm confirms them.
- Remaining stages are not final or verified yet; deliver only tested milestones, not placeholder success controls.

## Technical approach
Use additive migrations and backfills through Lovable Cloud. Retain legacy tenant keys while introducing validated firm ownership. Protected role membership and database policies remain authoritative. Keep one shared configuration model across both portals; hosted payment notifications alone establish payment success.
