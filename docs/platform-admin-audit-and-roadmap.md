# Platform admin audit and implementation plan

**SerawitLaw · 21 December 2026 · `portal-transformation` · Working tree based on `9f1f369`**

**Start with accurate lists and safe account actions.** The most visible missing controls are on Leads, Subscriptions, Team and Sales. The most consequential gaps are inconsistent overdue counts, lost sales attribution, incomplete recovery after payment events, and confusion between a directory entry and real workspace access.

This is a planning document. It covers the platform operator experience under `/platform`, including personal sales, public intake and downstream tenant synchronization. Firm administration and client case management are separate products in this review. All three local plans stay local. No provider writes, emails, payments, production tests or business-record edits were performed for this audit.

[Evidence](#1-what-was-verified) · [Feature inventory](#2-feature-inventory) · [List design](#3-pagination-sorting-and-state) · [Business rules](#4-business-rules-and-failure-recovery) · [Roles](#5-roles-and-access) · [Delivery plan](#6-delivery-plan) · [Acceptance tests](#7-acceptance-tests) · [Source map](#8-source-map)

## 1. What was verified

I followed all 18 page components from [the route definitions](../src/app/routes/platformRoutes.tsx) through the API clients, gateway, NestJS controllers, guards, Prisma schema and relevant workers. I compared the older [Express routes](../backend/src/routes/platformRoutes.js) for coverage. The local [Compose override](../backend-microservices/docker-compose.subscription.yml) sends platform traffic to `subscription-server`. An older handler or a demo response alone does not establish functionality in this deployment.

I signed in locally as `PLATFORM_ADMIN` and issued 14 list requests through the gateway with `page=1&pageSize=1`. All returned HTTP 200. Six honored pagination and returned different record IDs on page 2. The other eight need distinct treatment, including a small lookup and a board. Results below are a snapshot of local development data. Sales-only behavior and the other role paths were reviewed in code. I did not exercise every screen in a browser or execute writes.

| Resource under `/api/platform/admin` | Rows received | Total reported | Finding |
|---|---:|---:|---|
| `firms` | 1 | 5 | Paged. Name ordering also matched the local sample. |
| `users` | 1 | 7 | Paged with deterministic creation time and ID ordering. |
| `billing/invoices` | 1 | 2 | Paged. The overdue filter disagrees with Overview. |
| `leads` | 1 | 6 | Standard endpoint supports paging. The screen bypasses it. |
| `support` | 1 | 4 | Paged, fixed update order. |
| `audit` | 1 | 26 | Paged, fixed creation order. |
| `leads?board=true` | 6 | 6 | All six returned with `pageSize: 1` in the response. |
| `billing/subscriptions` | 3 | — | Unpaged array. |
| `plans` | 3 | — | Full catalog in both `items` and `data`, with a legacy `count`. |
| `team` | 4 | — | Unpaged array. |
| `team/directory` | 2 | — | Active-person lookup, unpaged. |
| `affiliates` | 2 | — | Unpaged `data` with a legacy `count`. |
| `commissions` | 0 | — | Empty sample. Code confirms an unrestricted list query. |
| `content/releases` | 1 | — | Single release in sample. Code confirms an unrestricted history query. |

**Why pagination seems absent.** Five pages render the shared [Pagination component](../src/components/platform/ui.tsx#L153). Firms requests 25 rows, Users, Invoices and Support request 30, and Audit requests 50. Every local result set fits on one page, so the component renders only a count. None of those screens offers page-size selection. Firms alone offers a user-facing list sort. Its revenue sort fetches every matching firm and subscription, then sorts and slices in server memory.

**Four issues to reproduce first**

| Finding | How to reproduce | Expected result after repair |
|---|---|---|
| Overdue mismatch, observed locally | Compare `metrics/overview` with `billing/invoices?status=OVERDUE`. The overview counted **1** and the invoice filter returned **0**. | Both use the same due-date rule, clock and status mapping. The same invoice is reachable from the count. |
| Lead list bypasses paging | Switch the board to List. [loadLeads](../src/lib/platform/catalog.ts) sends `board=true` for both. [The controller](../subscription-server/src/admin/crm.controller.ts#L131) skips the database range. | List requests a bounded page. Board has independent column totals and continuation. |
| Drill-down loses context | Overview passes `?stage=WON` but Leads reads only `view`. Overview counts HIGH and URGENT tickets together but links to URGENT only. Audit links start with `/firms`, `/leads` or `/support` outside the platform route. | Every count opens the exact matching records. Audit links resolve under `/platform`. Back restores the originating list. |
| Referral can disappear | Sales generates `/signup?ref=…`. The static redirect goes to `/sign-up`, an assisted setup page. The public lead form does not send `referral_code`, which the server expects. | A valid test referral survives navigation, reaches one lead and remains attached after conversion. |

The last two findings follow from the source paths. Their impact depends on the role and records involved.

## 2. Feature inventory

**Reading the table.** Existing behavior is separated from proposed work. “Delete” means permanent deletion. Archive, revoke, suspend, void and reverse each have different business consequences. Present the actual action by name. Do not add generic delete buttons to financial or audit history.

| Area | Available today | Missing or inconsistent | Recommended action and retention |
|---|---|---|---|
| Login and invite acceptance | Password, optional authenticator challenge, expiring single-use invitation, logout and version checks | No self-service recovery or session inventory. UI password hint and server minimum differ. | Align validation and error copy. Add verified recovery, session list and revoke. Record sensitive changes. |
| Overview | Current revenue, plan mix, firm counts, leads, support, overdue invoices, trials and activity | Revenue history is always `[]` and change is `null`. “Updated” uses render time. Some links disagree with totals. | Fix links first. Show data timestamp, snapshot recurring revenue monthly, add date and plan filters. Keep this view read-only. |
| Firms | Create, edit, inspect, change status, import, provision and conditionally delete | Delete is buried in Status. Confirmation implies linked invoices and subscriptions will be removed, while the API blocks them. Status can diverge from subscription state. | Offer a visible actions menu, deletion eligibility and blockers. Suspend or archive linked firms. Permit permanent removal only for unused, unlinked records. |
| Firm detail and workspace | Tabs for users, billing, support and activity. Links to source leads. Portal link and setup. | Fetches all related rows on open. Activity stops at 50. No synchronization history or license rotation action despite an API route. | Load tab data on demand, expose last successful sync, failures and restricted retry. Decide whether license rotation is operationally needed before exposing it. |
| Firm users | Global search, role and status filters, paged directory. Add, change role, toggle status and remove inside a firm. | Global list has no direct edit. API can edit name, email and bar number but the tab exposes only role and status. No last-owner check in member handlers. | Reuse one editor from both locations. Add explicit owner transfer, seat impact and separate directory removal from workspace revocation. |
| Subscriptions | Status tabs, manual setup and changes, cancel at period end, undo scheduled cancellation, Stripe checkout and portal links | No pagination or search. Finance can open Billing but the linked firm detail requires firm access. Immediate cancellation API lacks a corresponding cancel-dialog action. | Provide a permission-scoped billing detail view with history, pause/resume rules, renewal queue and cancellation preview. Retain terminated subscriptions. |
| Invoices | Paginated search, status filters, manual unpaid invoice creation and void in firm detail. API also accepts `UNCOLLECTIBLE`. | No global row actions or standalone detail, inconsistent overdue logic, no draft corrections or aging report. | Add authorized detail and void/write-off with reason. Edit drafts only. Correct issued records through linked adjustments. Preserve all settled invoices. |
| Plans | Create, full editor, status, display order, seat limits, archive, guarded delete, explicit Stripe sync | No search or user-selected sort. Coming-soon plans can show a sync button that the API rejects. Display copy and operational entitlements are distinct fields. | Add filters, versioned pricing, entitlement review and affected-firm preview. Delete only unused, unlinked plans. Keep sync explicit. |
| Leads | Public and manual creation, board/list, detail, stage, owner, follow-up, notes, conversion and deletion of unconverted records | Contact edits accepted by API lack a full editor. Loss reason is UI-only. No duplicate resolution. Deleting a lead can cascade notes and detach an attribution. | Add edit contact, merge preview, assignment, due queue and archive/restore. Restrict deletion to disposable unlinked entries. Preserve won and attributed records. |
| Support | Create, list, assign, change priority, category and status, add private notes, reply | Subject edit exists in API only. No requester correction or firm relink. Replies conflate disabled mail, demo addresses and failures. No inbound threading or SLA tracking. | Add a metadata editor, save delivery outcome, retry safely, close/reopen and archive. Retain messages. Allow controlled redaction with reason. |
| Sales administration | Partner list, rates, defaults, payout mode, suspension, approval, payment and reversal | No paged history, partner detail, attribution investigation or correction queue. Team invitation and direct affiliate creation are different paths. | Make invitation the standard path. Add partner detail, effective-dated rates, disputes and reconciliation. Suspend partners and reverse transfers with provider evidence. |
| Personal sales | Profile, code regeneration, referral link, referrals, commission history and Connect onboarding | Fetches all commissions then displays only eight. No route to older records. Secondary request failures can look empty. | Page both lists, show individual errors, status history and dispute requests. Keep financial edits restricted to authorized operators. |
| Website | Edit structured sections and list items, discard drafts, publish, release history and restore to drafts | Entire release history returned. Restore can replace drafts. No conflict detection or release comparison. | Add diffs, draft conflict checks, preview, optional reviewer approval and scheduled publication. Keep prior releases immutable. |
| Team | Invite, resend, role changes, disable/reactivate, reset two-step verification | Pending invitations lack an explicit revoke action. Some protected-account actions remain visible. Re-enabling a salesperson can leave the partner suspended. | Add invitation expiry and delivery filters, revoke/reissue, profile correction and a deliberate partner reactivation step. Deactivate established accounts. |
| Audit | Search, area and period filters, page navigation | No event detail or sort controls. Delete events drop entity IDs. Some actions share broad entity labels. Sales routes fall outside the generic interceptor. | Capture stable target IDs, actor, outcome, reason and safe field differences. Restore navigation and add scoped export. Keep events append-only. |
| Settings and personal profile | Profile, password, two-step setup, trial and founding defaults, notification recipients and provider flags | No settings revision history, dependency validation or delivery diagnostics. Configuration flags cannot prove delivery. | Add impact preview, versioned changes, rollback by new revision and a provider health panel. Keep secrets server-side. |

## 3. Pagination, sorting and state

### One list contract

Use the existing `Page<T>` shape and TanStack Query. Extend the shared pagination control and introduce a small URL-state hook. Keep domain rules in each feature. No new global state library is needed.

**Proposed request** for the second page of open support tickets

```http
GET /api/platform/admin/support?status=OPEN&page=2&pageSize=25&sort=updatedAt&direction=desc
```

**Proposed response** for the last page of 26 matching records, showing only example fields

```json
{
  "items": [{ "id": "ticket-26", "subject": "Workspace setup" }],
  "total": 26,
  "page": 2,
  "pageSize": 25,
  "sort": "updatedAt",
  "direction": "desc"
}
```

1. **Validate once on the server.** Use one-based pages, default size 25, UI choices 10, 25, 50 and 100. Accept integer API sizes from 1 through 100 for normal lists. Reject invalid directions, fields and filters with a field-level 400. The existing shared parser accepts 200 and Users accepts 100. Migrate the 200-firm ticket picker to searchable lookup before lowering that limit.
2. **Scope before counting.** Apply permissions, tenant or sales identity, filters and search to one predicate. Use it for both count and page. Apply field allowlists and a stable ID tie-breaker in the database before limiting. Define nulls last for optional dates, numeric order for money, and explicit severity order for priority. Return no hidden columns or cross-account totals.
3. **Choose the right navigation.** Use offset pages for admin lists with exact totals. Use per-stage continuation for boards and older/newer cursors for long conversations. Show counts per column independent of loaded cards. Keep a short dashboard preview only with a working “View all” link. Do not paginate fixed settings or the current page of a chart.
4. **Make state predictable.** Keep filters, tab, sort, direction, page and size in the URL. Avoid sensitive query text in URLs and telemetry. Keep sensitive searches in session-scoped state. Debounce free text, reset to page 1 on changed criteria, preserve Back navigation, and cancel obsolete requests. Scope cache keys by platform identity, resource, parent ID and normalized query. Clear private caches when identity changes.
5. **Make partial loading visible.** Distinguish first load, refreshing, empty database, no matches, request failure and lost permission. Disable actions bound to stale placeholder rows. Preserve focus, use native buttons in sortable headers with `aria-sort`, and support keyboard and narrow-screen navigation.
6. **Refresh related data.** A member change refreshes the firm, directory, seat counts and firms list. A lead conversion refreshes leads, firms, referral stats and Overview. A billing change refreshes invoices, subscriptions, firm totals, plan counts and Overview. Refresh audit views after writes. Recover the preceding page after removing its last item. Roll back failed board moves.
7. **Migrate without breaking callers.** Keep current arrays and `data` responses for old callers during migration. Introduce an explicit paged request for those endpoints, adapt the UI and demo fixtures, update Postman and contract tests, then retire compatibility after usage checks. Do not silently cap legacy results or return duplicate `items` and `data` indefinitely.

### Module-specific list work

The first sort in each row is the proposed default. Each sortable field should support both directions where meaningful.

| List | Search and filters | Sort fields | Delivery detail |
|---|---|---|---|
| Firms | Name, owner, status, plan, linked, trial ending | Created ↓, name, seats, monthly recurring revenue (MRR), trial end | Preserve existing `recent`, `name` and `mrr` links. Use a database aggregate or maintained summary for revenue. |
| Users and firm members | Name, email, firm, role, status | Created ↓, name, firm, role, last active | Share the directory query and add a firm filter. Retain an explicit ID tie-breaker. |
| Subscriptions | Firm, plan, status, interval, provider, scheduled cancellation | Renewal ↑, firm, seats, MRR, start | Add page and search to the array endpoint. Return plan and firm summaries only. |
| Invoices | Number, firm, provider, status, overdue, date range | Issued ↓, due, amount, paid date | Reuse the same scoped endpoint on the firm tab and Billing. |
| Leads | Name, firm, email, stage, kind, owner, due date, source | Created ↓, next action, firm, stage | List drops `board=true`. Board loads the first 20 per stage with independent “Load more”. |
| Support | Ticket number, subject, requester, firm, priority, category, assignee | Updated ↓, priority, created, ticket number | Visible priority filter. Use a searchable firm picker. Fetch older messages separately. |
| Partners and referrals | Partner, status, code, conversion date, payout readiness | Created ↓, partner, rate, referral count, conversion date | Keep partner totals independent of the current page. Sales scope comes from the session. |
| Commissions | Partner where authorized, firm, invoice, status, period | Created ↓, amount, status, paid date | Separate admin and personal queries. Link the eight-row preview to the full ledger. |
| Team and invitations | Name, email, role, status, two-step state, expiry | Name ↑, role, expiry, last login | Server-paged table. Use a minimal, eligible-assignee lookup for pickers. |
| Plans and releases | Plan name, code, state, sync status. Release author, note, date | Display order ↑, price, seats. Release date ↓, author | Keep a small catalog readable. Separate public display order from admin sorting. Page release history. |
| Audit, activity and delivery logs | Entity ID, actor, action, result, dates, service | Timestamp ↓, actor, action, attempts | Add a scoped activity query instead of a hard cap of 50. Use a cursor or snapshot for high-write histories. |

**Performance checks.** Measure queries against synthetic 50,000-row tables outside the working database. Start with plans for indexes on status plus date plus ID, firm plus date plus ID, and affiliate plus date plus ID where justified. Inspect query plans before adding indexes. Verify that payload size scales with page size, that detail tabs do not preload every child, and that summaries include all filtered rows. A proposed initial target is p95 below 500 ms for a 25-row request on a documented staging dataset. Measure the baseline before committing to a service target.

## 4. Business rules and failure recovery

### A. Firm onboarding, access and seats

- The platform directory, protected workspace membership and financial subscription have separate owners. Label each clearly. A directory edit must never grant or revoke workspace access by implication. Preserve the verified tenant ID as `firm_id` for suite records. Preserve server-verified membership, staff precedence, AAL2, database permissions and ethical walls for workspace and document access.
- Offer a checklist from lead conversion through firm creation, owner confirmation, workspace provisioning, membership invitation, plan selection and first successful sync. Existing conversion already runs in a transaction and attaches referral records. Preserve that behavior.
- Prevent demotion, disabling or removal of the last active directory owner until a replacement is selected. Update the primary contact and directory owner together. Do not transfer a protected staff membership through this editor. Staff invitations must remain expiring, single-use and bound to the matching verified email.
- The current member-create operation reports excess seats after creation. Apply one policy to creation, reactivation, bulk import and seat reductions. I recommend warning on directory overages. Require a documented override for additional billable seats, and never silently change a subscription.
- Define how administrative suspension interacts with payment and license updates. A later payment must not accidentally lift a manual restriction. Show **requested**, **applied** and **failed** changes separately. Sync has retry logs but no operator view. Reconcile against the preserved tenant ID, reject stale updates and retry only the latest valid state.

### B. Billing and entitlement consistency

- Use the shared `overdueWhere()` rule for counts and invoice lists. Combine it with text search using an explicit AND so the two OR expressions cannot replace each other. Show overdue as a derived flag, retain the underlying invoice state and agree on a due-date cutoff.
- Define the difference between a firm trial and a subscription trial. Cover trial expiry, grace period, pause, resume, scheduled cancellation, immediate cancellation and renewal. Block conflicting active subscriptions transactionally. Keep the existing scheduled cancellation worker and test competing requests.
- Define a typed set of enabled modules independently of marketing bullets. The plan editor writes `displayFeatures` while sync and license verification read `features`. Add a separate entitlement editor with a change preview and verify what the tenant receives.
- Keep the local plans unsynced unless the operator explicitly requests sync. The local API reported Stripe test mode, no webhook signing configuration and zero synced prices. Do not describe settlement as automatic in this state. Require verified provider events and the protected atomic settlement path. Browser returns, manual controls and test fixtures never establish payment.
- Match invoices to the provider subscription ID and customer. The paid handler currently picks the first eligible subscription for a customer. Handle out-of-order events, price changes, trial changes, failed collections, partial and full refunds, disputes, and duplicate events. Route unmatched events to reconciliation.
- The paid-invoice transaction commits before commission creation and tenant delivery. A retry can hit the duplicate claim and skip unfinished work. Persist pending follow-up work in the same transaction as settlement. Retry each step independently with a unique business key, preserve existing Stripe idempotency keys and reconcile provider transfers before retrying ambiguous failures. Grant no duplicate entitlement or commission.

### C. Sales, leads and customer support

- Generate a referral link to the assisted intake flow. Carry a validated code through redirects, submit it to the public lead endpoint and persist attribution once. Define expiry and conflicting-code behavior. Preserve historical attribution after regeneration and reject inactive partners. Add an audited correction process.
- Enforce a nonblank loss reason server-side, clear stale loss data on reopening and flag duplicates before conversion. Allow viewing related submissions. Preserve notes and attribution during merges. Make follow-up dates visible in an overdue queue.
- Align the configured commission default across invitations, role changes and direct partner creation. Separate disabling an account from suspending payouts. Require explicit approval to resume a suspended partner. Preserve the rate applied when each commission was earned.
- Support replies currently receive only `emailed`. Return and store the delivery outcome, timestamp, attempt count and safe failure category. Show **saved**, **accepted by mail server**, **skipped** or **failed** accurately. A retry must reuse the original message. Internal notes never go to the requester. Add inbound reply matching and reopening rules as a later enhancement.

### D. Administration and accountability

- Use server-provided allowed actions and blockers for row menus. Confirm destructive actions with the record name, linked counts and consequence. Recheck permissions and dependencies inside the write. Return a clear conflict on stale edits. Preserve form input on failure.
- Preserve the existing protected-account and self-edit checks. For pending team invites, expose revocation that invalidates the token immediately and a distinct reissue path. Warn before sending links that only resolve on localhost. Never place invitation URLs, secrets or message bodies in audit summaries.
- Write critical audit records together with the business change or through durable transactional delivery. The current interceptor writes after successful handlers. Preserve deleted IDs and useful safe labels. Cover sales actions, access changes, provider events and worker outcomes. Show the actor as system, customer or administrator accurately.
- Use version checks for concurrent settings and draft edits. Show a release diff and identify unsaved drafts before restore. Permission to edit website content and permission to publish should be independently configurable if review is required.

## 5. Roles and access

These seven platform roles come from the current permission guard. Firm-level administrators and clients must not inherit platform permissions. Keep the server authoritative. The frontend currently falls back to a separate role map. Publish a tested capability projection in `/auth/me` for navigation, and return record-specific blockers where state limits an action.

| Role | Current scope | Change to prioritize |
|---|---|---|
| `PLATFORM_ADMIN` | Platform operations, Team and Settings | Hide actions against protected accounts that the API rejects. Preserve owner-only promotion rules. |
| `OWNER` | Broad control including owner management | Require explicit confirmation and recent verification for ownership, payout and recovery operations. |
| `ADMIN` | Operational modules, sales administration, audit, no team management or settings writes | Review the separate direct affiliate creation endpoint against the invitation-only onboarding decision. |
| `FINANCE` | Billing and Plans, settings read through billing permission | Give access to billing detail without opening unrelated firm, ticket or lead data. Review which settings are necessary. |
| `SUPPORT` | Ticket actions and firm-user directory | Provide a minimal firm summary and lookup for ticket work. Hide links to restricted full firm detail. |
| `CONTENT` | Content editing, publishing and history | Make personal settings discoverable. Optionally split publishing approval. |
| `SALES` | Own referrals, commissions, payout setup and plan read permission | Keep partner scope server-derived. Resolve the plan-read permission versus the billing-only Plans route. |

**Session and role safeguards**

- Keep the database-backed active-user, version and role checks already in `SessionGuard`. The client stores a bearer token in session storage and also uses credentialed requests. Document the actual session contract. Distinguish an unavailable `/auth/me` response from an expired session and offer retry on outages.
- Personal Settings is reachable as an authenticated route but the sidebar item requires `billing:read`. Expose account security to all roles. Restrict platform defaults separately. The UI understands `mustEnable2fa` but the current session projection does not supply it. Define the platform enrollment policy and enforce it on the server before relying on a UI gate.
- Review overlapping `/api/platform/firms`, `/api/platform/billing/*` and `/api/platform/admin/*` handlers. Consolidate shared rules for plan eligibility, seats, allowed return destinations and privileges. Inventory consumers before retiring any route. Keep platform identity separate from staff and client sessions.

## 6. Delivery plan

Work is ordered by dependency and impact. **P0** addresses correctness and release risks, **P1** completes routine operator workflows, and **P2** adds productivity and reporting. These are recommended priorities. External payment operations remain gated independently of UI releases.

| Order | Work package | Primary owners | Dependency and exit condition |
|---|---|---|---|
| 1 · P0 | Fix overdue rules, stage and priority links, audit routes, deletion warnings and permission dead ends. Add regression fixtures. | Frontend, API, QA | Start immediately. Every affected counter opens matching records and protected actions display the correct outcome. |
| 2 · P0 | Preserve referral attribution, protect the last owner, align account and partner states, define suspension precedence and durable payment follow-up. | API, data, product | Agree on lifecycle decisions below. Prove retry, concurrency and denial cases before enabling affected provider operations. |
| 3 · P1 | Build shared list validation, sorting, URL state, accessible pager, query keys and paged response adapters. Pilot with Leads list and Subscriptions. | Frontend, API | Migrate the firm picker first. A 26-row fixture shows 25 plus 1, including stable ties, Back and error recovery. |
| 4 · P1 | Roll out lists to Firms, Users, Billing, Support, Audit, Team, Sales, releases and firm tabs. Add column loading to the lead board. | Frontend, API, data | Requires package 3. All large collections are bounded. Counts cover the entire authorized set. Legacy response consumers pass contract tests. |
| 5 · P1 | Complete shared editors, revoke and restore flows, archive controls, cancellation and invoice details, onboarding and sync diagnostics. | Frontend, API, QA | Requires applicable rules from packages 1–2. Every mutation is permission-tested, audited and reflected across affected views. |
| 6 · P2 | Deliver the ranked enhancements below. Measure response time, error rates, unresolved sync failures and operator task completion. | Product, engineering, operations | Ship incrementally after core workflows pass. Compare results against the baseline collected in staging. |

### Recommended additions in priority order

1. **Needs attention queue.** Combine expiring trials, past-due invoices, overdue follow-ups, unassigned tickets, failed deliveries and stalled commissions. Each item has an owner, age, last outcome and a link to the filtered source.
2. **Onboarding checklist and integration health.** Track provisioning, email delivery, entitlement sync, last verified webhook and retry status. Distinguish disabled, configured, verified, delayed and failed. Expose safe diagnostics without credentials.
3. **Saved views and deliberate bulk actions.** Start with “My open tickets”, “Renewals this month” and “Unassigned leads”. Permit bulk assignment or archive with preview, per-row results and permission checks. Exclude bulk payments and permanent deletion.
4. **Revenue and conversion history.** Add monthly snapshots, cohort conversion, trial-to-paid rate, churn, seat utilization and commission reconciliation. Show the start of reliable history. Never synthesize past revenue from current prices.
5. **Scoped exports and review workflows.** Export the authorized filtered set with field minimization and audit records. Add optional second approval for sensitive payouts, pricing or publishing once the reviewer roles are agreed.

### Decisions to record before implementation

| Decision | Proposed default |
|---|---|
| Who can permanently delete records? | Dedicated permission, dependency check, confirmation and recorded reason. Archive by default. Decide retention periods with the business owner. |
| What happens at a seat limit or expired trial? | Preview impact and show a remediation queue. Require explicit policy before enabling automatic charges or access changes. |
| How are competing referrals handled? | Preserve the first validated attribution until an authorized, documented correction. Decide expiry, self-referrals and refund adjustments before automation. |
| What does a payment restore? | Restore only billing-related restrictions after verified settlement. Preserve administrative suspension until explicitly lifted. |
| How much detail can Finance and Support see? | Dedicated minimal projections for their work. Keep unrelated client, case and document information outside platform administration. |

## 7. Acceptance tests

Use an isolated development database and deterministic synthetic records. Mock outbound mail and transfers. Use the existing rollback harness as a starting point. Verify role denials against the server as well as UI visibility.

- [ ] **Pagination and sorting.** Test 0, 1, 25, 26, 51 and 101 records with tied timestamps, duplicate names and missing dates. Traverse both directions. Every authorized ID appears once on a static dataset. Unknown sorts and out-of-range sizes fail predictably.
- [ ] **Navigation and state.** Open a filtered result from Overview, change sort, open detail, return, refresh and share the safe URL. Filters and page persist. Changing criteria resets page one. Removing the last row on page two returns to page one. No prior account data flashes after sign-in.
- [ ] **Lead board.** Load more records in one stage without resetting another. Move a card across stages, force a failed update and verify counts and cards roll back. A lost lead requires a reason. Concurrent conversion produces exactly one firm.
- [ ] **Users and invitations.** Reject last-owner removal and competing transfers. Exercise revoke, resend, expiry, mismatched identity, reuse, SMTP failure and disabled users. Confirm that directory-only changes leave protected workspace membership unchanged.
- [ ] **Billing.** Compare dashboard and invoice IDs at the due-date boundary. Test discounts, seat changes, trial expiry, cancellation undo and intentional suspension. Reject unverified settlement, duplicate effects and a browser redirect as payment proof.
- [ ] **Sales.** Follow a referral from public landing to conversion and a verified test event. Inject failure after the invoice commits, then retry. Exactly one commission and one applicable transfer remain. Confirm a second partner sees none of the first partner’s records or counts.
- [ ] **Support and publishing.** Confirm internal notes produce no email. Delivery retries create no duplicate messages. Concurrent content edits surface a conflict. Restore changes drafts only, with a deliberate publish step.
- [ ] **Audit and sync.** Trace a rejected action, a deletion, a status change, a sales action and a retry. Preserve safe IDs and outcomes. An old failed delivery cannot overwrite a newer tenant state. Confirm no secrets are included.
- [ ] **Release quality.** Run frontend type checks, focused lint, frontend integration tests, subscription-server tests and rollback integration. Add browser coverage for all seven roles, keyboard navigation, mobile widths, latency and provider outages. Check the query plans and report measured p95 before declaring the list rollout complete.

## 8. Source map

| Evidence | Repository paths |
|---|---|
| UI coverage and state | [Pages](../src/pages/platform/) · [Navigation](../src/components/layout/PlatformShell.tsx) · [API and page type](../src/lib/platform/api.ts) · [Catalog adapters](../src/lib/platform/catalog.ts) · [Demo adapter](../src/demo/platformDemoApi.ts) |
| Roles and access | [Frontend permissions](../src/lib/platform/auth.tsx) · [Server grants](../subscription-server/src/common/guards/permissions.guard.ts) · [Session checks](../subscription-server/src/admin/session.guard.ts) · [Auth and invites](../subscription-server/src/auth/auth.controller.ts) · [Team](../subscription-server/src/admin/team.controller.ts) |
| Lists, metrics and billing | [Paging, audit and overdue rule](../subscription-server/src/admin/common.ts) · [Metrics](../subscription-server/src/firms/metrics.controller.ts) · [Admin billing](../subscription-server/src/admin/billing.controller.ts) · [Alternate billing](../subscription-server/src/billing/billing.controller.ts) · [Webhooks](../subscription-server/src/billing/webhook.controller.ts) |
| Firms and tenant integration | [Firms](../subscription-server/src/admin/firms.controller.ts) · [Users](../subscription-server/src/firms/directory.controller.ts) · [Provisioning](../subscription-server/src/admin/portal.controller.ts) · [Sync sender](../subscription-server/src/sync/tenant-sync.service.ts) · [Tenant receiver](../backend-microservices/apps/user-service/src/tenants/subscription-sync.controller.ts) |
| CRM and sales | [Signup routes](../src/app/routes/publicRoutes.tsx) · [Lead form](../src/lib/marketing/leads.ts) · [CRM](../subscription-server/src/admin/crm.controller.ts) · [Affiliate flows](../subscription-server/src/affiliates/affiliates.controller.ts) · [Commission service](../subscription-server/src/affiliates/commission.service.ts) · [Sales plan](sales-integration-plan.md) |
| Publishing, data and tests | [Content](../subscription-server/src/admin/content.controller.ts) · [Settings and audit](../subscription-server/src/admin/settings.controller.ts) · [Database relations](../subscription-server/prisma/schema.prisma) · [Admin integration tests](../subscription-server/test/admin.integration.cjs) · [Frontend tests](../tests/frontend-integration.test.mjs) · [Local setup](../subscription-server/ADMIN.md) |
