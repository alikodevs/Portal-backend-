# SerawitLaw gateway collection

Import [the collection](SerawitLaw_Gateway.postman_collection.json) and [the local environment](SerawitLaw_Gateway_Local.postman_environment.json) in Postman. The collection targets the microservices gateway on port 3000. The existing [Express suite](../README.md) remains separate on port 5000.

## Start here

1. Select **SerawitLaw | Gateway Local** and set `baseUrl` to `http://localhost:3000/api`.
2. Open **02 CLIENT → Start here**. Send **Check gateway health**, then **Resolve firm by slug**. The second request saves `tenantId`.
3. Fill in the credentials for one role and send its password login. The login saves a token only when the returned role matches the folder. Platform Admin uses the cookie jar and its two-factor login.
4. Keep `allowWrites=false` while browsing. Set it to `true` for one test workflow at a time, then reset it to `false`.

## Four role folders

| Folder | Credentials | Scope |
| --- | --- | --- |
| 00 SUPER ADMIN | `superAdminEmail`, `superAdminPassword` | Tenant administration, provisioning and guarded demo seeding |
| 01 FIRM ADMIN | `firmAdminEmail`, `firmAdminPassword` | Firm operations, staff, cases, documents and billing |
| 02 CLIENT | `clientEmail`, `clientPassword` | Client portal plus public registration, intake, booking and checkout |
| 03 PLATFORM ADMIN | `platformEmail`, `platformPassword` | Platform session, firms, plans, sales, support, website, callbacks and team |

The demo seed creates a firm administrator only. The collection uses the Firm Admin token to represent firm workspace requests. The API still enforces individual permissions, ownership and tenant boundaries.

## Workflow notes

- Use a test database and send mutations individually. The collection includes deletion, email, payment, reminder and publishing requests.
- Requests that create records save IDs such as `clientId`, `matterId`, `appointmentId`, `documentId`, `threadId` and `invoiceId`.
- Public registration, intake, booking and Stripe requests are grouped under Client and do not use the Client bearer token.
- Use future appointment times and separate unpaid invoices for destructive billing tests.
- Platform Admin requests require `LEGACY_MONOLITH_URL`, the platform cookie jar and the platform admin header on mutations.
- Signed Stripe and subscription callbacks require exact raw event bodies and fresh signatures. The collection does not generate or store signing keys.

## Maintenance

Run from `backend-microservices` after dependencies and Prisma clients are available.

```sh
node ../postman/gateway/generate.cjs
node ../postman/gateway/generate.cjs --check
node ../postman/gateway/verify.cjs
```

The offline verifier checks the four top-level folders, role logins, permission compatibility, route coverage, variables, script syntax and write controls. It does not contact a running API.
