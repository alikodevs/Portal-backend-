# From firm registration to the first Stripe payment

SerawitLaw uses assisted onboarding. The public sign-up form starts a conversation with the platform team. A firm can have a subscription before any of its staff can sign in.

## 1. Register the firm and create its workspace

```mermaid
flowchart TD
    S["Optional sales applicant<br/>/platform/sales/register"] --> R{"Platform Admin reviews<br/>/platform/sales"}
    R -->|Approved| A["Sales partner shares referral link"]
    R -->|Rejected| X["Sales application ends"]
    A --> F["Firm owner requests a demo or founding place"]
    D["Direct visitor<br/>/sign-up"] --> F
    F --> L["Platform Admin reviews the lead<br/>/platform/leads"]
    L --> C["Create firm from lead<br/>Trial begins"]
    M["Platform Admin adds firm directly<br/>/platform/firms"] --> P
    C --> P["Open firm details"]
    P --> W["Set up in portal<br/>Create and link tenant workspace"]
    P --> B["Platform Admin or Finance<br/>Manage subscription plan and seats"]
    B --> H["If using subscription checkout<br/>Firm owner pays SerawitLaw"]
    W --> I["Authorized onboarding team<br/>Arrange first Firm Admin access separately"]
    I --> V["Firm Admin signs in to the correct tenant<br/>Complete staff MFA"]
```

- **Sales is optional.** When a referred lead converts, its referral follows the firm. Approval of the salesperson grants no access to the firm's workspace.
- **Platform billing is separate.** The platform can manage a plan manually or send a subscription checkout link when platform Stripe is enabled. Paying for SerawitLaw does not connect the firm's own Stripe account.
- **Check the handoff.** In firm details, **Set up in portal** requires a working portal connection. Confirm the workspace ID appears. An existing workspace should be linked through the import process to avoid a duplicate.
- **First administrator access is a separate step.** The platform workspace action creates the tenant without a staff login. The onboarding team must ensure the first administrator has a working staff account and membership in that tenant. An owner email in the directory is insufficient. For invitations, use the matching verified email and an unexpired, single-use link. Share the link directly if email delivery is unavailable.

## 2. Connect the firm's own Stripe account

```mermaid
flowchart TD
    O["Server operator<br/>Configure public HTTPS origin and worker"]
    K["Firm Stripe owner<br/>Authorize a restricted TEST key"]
    U["Firm Admin or tenant Super Admin<br/>Verified staff sign-in"]
    U --> P["Settings → Integrations → Stripe payments"]
    P --> E["Select TEST and enroll a separate payment authenticator"]
    E --> C["Enter restricted key and fresh payment code<br/>Connect account"]
    K --> C
    O --> C
    C --> T["Billing service validates account and mode"]
    T --> W["Register unique webhook for this firm and mode"]
    W --> A["Encrypt credentials and signing secret<br/>Show ACTIVE"]
    A --> Q["Admin uses a fresh code<br/>Test connection"]
```

1. **Server operator** sets `STRIPE_WEBHOOK_ORIGIN` to one public HTTPS origin for the deployment and runs the billing worker. The prepared local launcher sets this automatically. A new tunnel hostname requires updating existing connections through **Rotate credentials**. On a VPS, use a stable hostname.
2. **Firm Stripe owner** authorizes a restricted `rk_test_` key in the firm's Stripe sandbox. The matching `pk_test_` key is optional. Keep the restricted key out of chat, tickets and screenshots.
3. **Firm Admin or Super Admin** needs server-verified staff MFA and a qualifying membership in this specific tenant. Open `/app/settings`, select **Integrations → Stripe payments**, and check that both the checkout environment and account selection show **TEST**. The server controls the checkout environment.
4. **Each administrator** confirms their staff password to enroll the separate payment authenticator, verifies it and waits for a fresh six-digit code. Keep the original staff authenticator entry.
5. **Billing service** creates the endpoint at `https://<host>/webhooks/stripe/<unique-token>` during connection. The form does not require a manually created endpoint or webhook signing secret.
6. **Firm administrator** checks the account ID, **ACTIVE** status and webhook hostname. **Test connection** checks account identity and endpoint configuration. Verify delivery with a test invoice.

## 3. Prove the complete payment flow

```mermaid
sequenceDiagram
    participant Staff as Authorized billing staff
    participant Client as Test client
    participant Stripe as Stripe Checkout
    participant API as Billing service
    participant Worker as Payment worker
    Staff->>Client: Issue a test invoice
    Client->>Stripe: Pay in TEST mode
    Stripe-->>Client: Return to portal
    Stripe->>API: Send signed event to firm endpoint
    API->>API: Resolve tenant and verify signature
    API->>Worker: Queue verified event
    Worker->>Stripe: Verify payment details
    Stripe-->>Worker: Confirm successful payment
    Worker->>Worker: Record payment atomically once
    Staff->>API: Check event and invoice
    API-->>Staff: PROCESSED, PAID, one payment, zero balance
```

For a full invoice payment, confirm the event, payment count and balance. A browser return or successful webhook HTTP response alone cannot settle an invoice. If the event is delayed, check delivery and worker status before asking a client to pay again.

## Role reference

| Role | Responsibility and limits |
| --- | --- |
| Server or VPS operator | Operates the shared HTTPS address, gateway, encryption keys and workers. |
| Platform Owner, Platform Admin and authorized Admin | Review sales applications, manage leads and firms, link workspaces and manage subscription billing according to permissions. Platform authority alone gives no access to a firm's Stripe credentials. |
| Sales or affiliate partner | Refers firms and tracks their referrals and commissions. |
| Platform Finance | Manages platform plans and subscription billing. |
| Platform Support | Helps with access and support tickets. Has no firm Stripe setup permission. |
| Platform Content | Manages public website content. Has no payment setup step. |
| Firm owner and Stripe account owner | Request onboarding, pay the platform subscription when applicable, authorize the firm's Stripe account and manage its payout details. These responsibilities may belong to different people. |
| Firm Admin or Super Admin | Connects, tests, rotates and disconnects Stripe for a tenant where they have the required membership and verification. |
| Billing staff | Issue and review client invoices with the necessary permissions. Billing access alone cannot connect Stripe. |
| Attorney, paralegal, intake specialist, case manager and other staff | Carry out assigned work within their permissions. No Stripe configuration step. |
| Client | Pays the firm's invoice and checks payment status in the client portal. |

## Before accepting live payments

Use the [tenant Stripe onboarding guide](tenant-stripe-onboarding.md) for restricted-key permissions, deployment steps and recovery. The Cedar sandbox accepts TEST connections only. For a production deployment, verify the firm's Stripe account and bank destination, use a stable HTTPS address and repeat connection checks with the firm's live credentials. Changing the form dropdown alone cannot activate live checkout.
