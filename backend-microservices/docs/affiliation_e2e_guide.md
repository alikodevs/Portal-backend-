# Sales Affiliation, Referral & Stripe Split Payout Guide

---

## Part 1: Plain-English End-to-End Flow

### 1. Admin Sets Commission Rules & Adds a Sales Rep
1. **Set Global Default Rate**: The Platform Admin sets a default commission percentage (e.g., **15%**).
2. **Add a Sales Rep**: The Admin creates a user with the **`SALES`** role (e.g., *Alex*).
   - The system generates a unique referral code (`SERA-7F3K`) and shareable link (`.../signup?ref=SERA-7F3K`).
   - The Admin can override Alex's rate (e.g., **20%**) and choose the payout mode:
     - **Instant Split**: Alex's share is transferred automatically the moment a firm pays.
     - **Admin Approval**: Commissions wait as `PENDING` until an Admin clicks **Approve & Pay**.

### 2. Sales Rep Connects Their Bank Account
1. Alex logs in and clicks **Connect Payout Account**.
2. Stripe opens a secure hosted onboarding page where Alex verifies identity and links a bank account.
3. Once verified, Alex's account is marked ready to receive payouts.

### 3. A Law Firm Signs Up via Referral
1. *Addis Law Firm* submits a lead or signs up using `SERA-7F3K`.
2. The system permanently links *Addis Law Firm* to Alex.
3. Alex's dashboard immediately displays *Addis Law Firm*, their active plan (**Pro Plan — \$299/month**), and Alex's **auto-calculated monthly commission** (\$299 × 20% = **\$59.80/month**).

### 4. Subscription Payment & Automatic Split
When *Addis Law Firm* pays **\$299.00**:
- **Alex's Commission (20%)**: **\$59.80**
- **Platform Share (80%)**: **\$239.20**
- If **Instant Split** is enabled and Alex's bank is connected, Stripe immediately transfers **\$59.80** to Alex and marks the commission `PAID`. Otherwise, it stays `PENDING` for Admin approval.

### 5. Real-Time Notifications & Refund Protection
- **Alerts**: Alex receives a live dashboard notification, a mobile/web push notification, and an email.
- **Refunds**: If *Addis Law Firm* is refunded, the Admin reverses the commission and Stripe pulls back the \$59.80 transfer (`REVERSED`).

---

## Part 2: Technical Architecture & Breakdown

### End-to-End Sequence Diagram

```mermaid
sequenceDiagram
    participant Admin as Platform Admin
    participant Rep as Sales Rep (SALES)
    participant Firm as Law Firm
    participant User as user-service (3001)
    participant Stripe as Stripe Connect API
    participant MQ as RabbitMQ (serawitlaw.events)
    participant Comms as communication-service (3003)

    Admin->>User: PUT /api/platform/admin/affiliates/settings/commission
    Admin->>User: POST /api/platform/admin/affiliates (role: SALES)
    Rep->>User: POST /api/platform/sales/stripe/connect
    User->>Stripe: accounts.create(express) + accountLinks.create()
    Stripe-->>Rep: Hosted Onboarding URL

    Firm->>User: POST /api/platform/public/leads { referral_code }
    User->>User: Create PlatformLead + ReferralAttribution (LEAD_SUBMITTED)
    Firm->>User: POST /api/platform/firms { referral_code }
    User->>User: Create PlatformFirm + ReferralAttribution (SIGNED_UP)

    Rep->>User: GET /api/platform/sales/referrals
    User-->>Rep: Auto-calculated monthlyPrice * commissionRate

    Admin->>User: POST /api/platform/admin/subscriptions/record-payment
    User->>User: Compute commissionAmount = grossAmount * rate / 100
    alt payoutMode == INSTANT_SPLIT & stripeOnboardingComplete
        User->>Stripe: transfers.create(destination: stripeAccountId)
        Stripe-->>User: transferId -> AffiliateCommission (PAID)
    else ADMIN_APPROVAL
        User->>User: AffiliateCommission (PENDING)
    end
    User->>MQ: Publish affiliate.commission_earned
    MQ->>Comms: Emit Socket.IO + FCM Push + Nodemailer Email
```

### 1. Data Model Breakdown (`user-service`)
Defined in [apps/user-service/prisma/schema.prisma](file:///c:/Users/X1/pro/aliko/serawitlaw/backend-microservices/apps/user-service/prisma/schema.prisma):

| Model | Table | Key Columns & Purpose |
| :--- | :--- | :--- |
| `PlatformSetting` | `platform_settings` | Stores `affiliate_default_commission_rate` (`{ rate: 15 }`). |
| `AffiliatePartner` | `affiliate_partners` | Links 1:1 to `PlatformAdminUser` (`role: SALES`); stores `referralCode`, `commissionRate`, `status` (`ACTIVE`/`SUSPENDED`), `payoutMode` (`INSTANT_SPLIT`/`ADMIN_APPROVAL`), `stripeAccountId`, `stripeOnboardingComplete`. |
| `ReferralAttribution` | `referral_attributions` | Maps `referralCode` → `leadId` (`PlatformLead`) and `firmId` (`PlatformFirm`, unique so a firm can only be attributed once). |
| `AffiliateCommission` | `affiliate_commissions` | Ledger per `platformInvoiceId`: `grossAmount`, `commissionRate`, `commissionAmount`, `status` (`PENDING`/`APPROVED`/`PAID`/`REVERSED`), `stripeTransferId`, `stripePayoutId`, `payoutReference`, `paidAt`. |

### 2. RBAC & Security Breakdown (`libs/auth`)
Defined in [libs/auth/src/index.ts](file:///c:/Users/X1/pro/aliko/serawitlaw/backend-microservices/libs/auth/src/index.ts) and enforced globally via `JwtAuthGuard` + `PermissionsGuard`:

- **`SALES`**: `view_own_affiliates`, `manage_own_referrals`, `view_own_commissions`, `view_platform_plans`. All `/api/platform/sales/*` queries scope strictly by `req.user.id`. Attempting to call `/api/platform/admin/commissions/:id/approve` returns `403 Forbidden`.
- **`PLATFORM_ADMIN` / `SUPER_ADMIN`**: `manage_affiliates`, `approve_commissions`, `manage_platform_firms`.

### 3. API & Service Breakdown

#### `user-service` ([affiliates.controller.ts](file:///c:/Users/X1/pro/aliko/serawitlaw/backend-microservices/apps/user-service/src/affiliates/affiliates.controller.ts) & [platform.controller.ts](file:///c:/Users/X1/pro/aliko/serawitlaw/backend-microservices/apps/user-service/src/platform/platform.controller.ts))
- **Public**:
  - `GET /api/platform/public/referral/:code` — validates active referral code.
  - `POST /api/platform/public/leads` — captures `referral_code` into `ReferralAttribution`.
- **Sales Rep (`/api/platform/sales/*`)**:
  - `GET /me` — aggregates `estimatedMonthlyCommission` from active `PlatformSubscription.plan.monthlyPrice`, `totalEarnedCommission`, and `pendingCommission`.
  - `GET /referrals` — enriches each referred firm with `planName`, `monthlyPrice`, `commissionRate`, and `calculatedCommissionAmount`.
  - `GET /commissions` — returns the rep's commission ledger.
  - `POST /referral-code/regenerate` — rotates `SERA-*` code.
  - `POST /stripe/connect` & `GET /stripe/status` — manages Stripe Connect Express onboarding.
- **Admin (`/api/platform/admin/*`)**:
  - `PUT /affiliates/settings/commission` — sets global default commission %.
  - `GET / POST /affiliates`, `PATCH /affiliates/:id` — manages sales reps, rates, and payout modes.
  - `POST /subscriptions/record-payment` — records paid `PlatformInvoice`, calculates commission, runs `INSTANT_SPLIT` transfer if eligible, and publishes `affiliate.commission_earned`.
  - `PATCH /commissions/:id/approve`, `PATCH /commissions/:id/pay`, `POST /commissions/:id/reverse` — manages manual payout approval, Stripe transfer execution, and refund reversals.

#### Stripe Connect Integration ([stripe-connect.service.ts](file:///c:/Users/X1/pro/aliko/serawitlaw/backend-microservices/apps/user-service/src/affiliates/stripe-connect.service.ts))
- `createExpressAccount(email)` → `stripe.accounts.create({ type: 'express', capabilities: { transfers: { requested: true } } })`
- `createOnboardingLink(accountId, refreshUrl, returnUrl)` → `stripe.accountLinks.create({ type: 'account_onboarding' })`
- `getAccountStatus(accountId)` → checks `details_submitted && payouts_enabled`
- `createTransfer({ amountCents, destinationAccountId, transferGroup })` → `stripe.transfers.create(...)`
- `reverseTransfer(transferId)` → `stripe.transfers.createReversal(transferId)`

#### Event & Notification Delivery (`communication-service`)
- Contract: `DomainEvents.AFFILIATE_COMMISSION_EARNED` in [libs/contracts/src/index.ts](file:///c:/Users/X1/pro/aliko/serawitlaw/backend-microservices/libs/contracts/src/index.ts).
- Consumer: [events-consumer.service.ts](file:///c:/Users/X1/pro/aliko/serawitlaw/backend-microservices/apps/communication-service/src/events/events-consumer.service.ts) deduplicates via `ProcessedEvent` and dispatches:
  1. Socket.IO event `affiliate.commission_earned` to room `user:<salesRepUserId>`
  2. FCM push via `PushService.sendToUser(...)`
  3. Email via `MailService.sendEmail(...)`
