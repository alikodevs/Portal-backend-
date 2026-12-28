# Sales integration plan

## Objective

Give platform sales representatives a secure workspace for referral attribution, conversion progress, commissions, and payout onboarding. The dashboard must only show records scoped by the authenticated sales identity.

## Current implementation

- `/platform` resolves to the sales dashboard for `SALES` users.
- `/platform/sales` is available to users with `view_own_affiliates`.
- The UI consumes the existing server endpoints `GET /api/platform/sales/me`, `GET /api/platform/sales/referrals`, `GET /api/platform/sales/commissions`, `GET /api/platform/sales/stripe/status`, `POST /api/platform/sales/referral-code/regenerate`, and `POST /api/platform/sales/stripe/connect`.
- Referral and commission data are read-only in the browser. Attribution and commission calculations remain server-owned.

## Delivery phases

1. **Contract hardening**
   - Publish typed OpenAPI or shared contract schemas for sales profile, referrals, commissions, and Stripe status.
   - Standardize response envelopes and timestamps.
   - Add correlation IDs and audit events for referral-code regeneration and payout onboarding.

2. **Dashboard state and permissions**
   - Keep TanStack Query keys scoped under `sales` and the authenticated platform session.
   - Invalidate profile, referral, and commission queries after mutations.
   - Enforce `view_own_affiliates`, `manage_own_referrals`, and `view_own_commissions` on the server. Never trust a representative ID from the browser.

3. **Referral attribution**
   - Preserve referral codes through public signup, lead creation, firm conversion, and subscription creation.
   - Make attribution idempotent for repeated signup or webhook delivery.
   - Show pending, converted, and inactive referrals with the source lead and firm status.

4. **Commission and payout lifecycle**
   - Create commissions from verified subscription/payment webhooks only.
   - Keep pending, approved, paid, and reversed states visible in the dashboard.
   - Complete Stripe Connect onboarding on the server and return only a short-lived onboarding URL.
   - Add admin approval and reversal workflows before enabling automatic transfers.

5. **Operational readiness**
   - Add backend contract tests for cross-user access, duplicate attribution, webhook idempotency, and payout permissions.
   - Add frontend tests for loading, empty, failed, suspended, and disconnected Stripe states.
   - Add monitoring for attribution failures, commission discrepancies, and failed payout transfers.

## Acceptance criteria

- A sales user cannot read another representative's referrals or commissions.
- A referral cannot become a commission from a browser return URL or client-supplied amount.
- The dashboard remains usable when Stripe is disconnected or the commission list is empty.
- All sales mutations are auditable and safe to retry.
