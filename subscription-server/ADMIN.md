# Local platform administration

The platform UI uses the gateway at `/api/platform`. The subscription server owns admin accounts, the directory, plans, subscriptions, CRM records, content, audit events and affiliate commissions. The user service owns portal tenants and staff membership.

## Local setup

Run these commands from the repository root for a fresh development database. The local subscription container uses the internal PostgreSQL hostname. Review the Prisma schema changes before applying them to an existing database. The commands omit data-loss acceptance.

```powershell
npm.cmd run backend:up
docker compose -f subscription-server/docker-compose.yml up -d --build --wait subscription-server
docker exec serawit_subscription_server node node_modules/prisma/build/index.js db push --skip-generate
docker exec serawit_subscription_server node dist/prisma/seed.js
docker exec serawit_subscription_server node dist/prisma/demo.js --local-demo
```

Open [Platform admin](http://127.0.0.1:5173/platform/login). The default local UI origin is `http://127.0.0.1:5173`. Override `PLATFORM_UI_ORIGIN` if the frontend runs elsewhere. Rebuild the user service when deploying changes to the signed directory endpoint.

The base seed uses `SEED_ADMIN_PASSWORD` for a new platform admin. The demo seed uses `SEED_SALES_PASSWORD` for the new sales account or generates an undisclosed random password. Rerunning either seed preserves existing passwords and changes to existing records. The demo data uses reserved IDs and example.test addresses. It includes three firms, six firm users, two demo plans in addition to the base plan, three subscriptions, two unpaid invoices, six leads, three tickets, a sales partner with two referrals, and the initial website sections. No paid invoices, actual Stripe transfers, staff sign-ins or email deliveries are generated.

Sales partners can apply from `/platform/sales/register`. Applications are stored as pending records and do not create a login or affiliate profile until an administrator approves them from **Sales team → Pending applications**. Rejected applications can submit again with the same email. The local demo seed includes `sales.applicant@example.test` as a pending application for testing this queue.

## Platform email and Stripe

Configure providers in the ignored `subscription-server/.env`. Keep private keys, SMTP passwords and signing secrets out of frontend variables. After changing provider settings, recreate the subscription service from the repository root.

```powershell
docker compose -f subscription-server/docker-compose.yml up -d --no-build --force-recreate --wait subscription-server
```

- Set `SMTP_ENABLED=true`, `SMTP_HOST`, `SMTP_PORT`, `SMTP_SECURE`, `SMTP_USER`, `SMTP_PASS` and `MAIL_FROM` for authenticated SMTP. Set `PLATFORM_UI_ORIGIN` to a reachable HTTPS frontend address for remote invitations. A loopback URL only works on the development computer.
- Invitations report whether SMTP accepted the message. Disabled SMTP, reserved demo addresses and failed deliveries leave a private copyable link. Resending immediately invalidates the old link. SMTP acceptance does not guarantee inbox delivery.
- Use a Stripe test secret in `STRIPE_SECRET_KEY` for development. Platform Settings displays the configured mode. Local plans stay local until an administrator chooses **Add to Stripe** on Plans. Checkout requires a synced price for the selected billing interval.
- Configure a Stripe endpoint or local forwarding to `POST /api/platform/webhooks/stripe` on the gateway. Use the signing secret issued for that endpoint and mode in `STRIPE_PLATFORM_WEBHOOK_SECRET`. A secret from a separate billing endpoint cannot verify these events. Configuration indicators do not confirm event delivery.
- Check sanitized subscription service errors with `docker logs --since 10m serawit_subscription_server`. Do not share invitation URLs, access tokens or provider credentials.

## Operational boundaries

- Platform team invitations are single-use links valid for seven days. Share each link privately with its intended recipient. A new link invalidates the previous one.
- Adding a firm directory row does not create a staff account. Workspace creation preserves the tenant ID returned by the user service. Invite staff through the protected membership flow separately.
- Portal import is an explicit operation. It requires the private service network and a shared configured `CONTROL_PLANE_WEBHOOK_SECRET`. Tenant ID and workspace linkage come from the signed service integration.
- Keep plans with invoice or subscription history. Archive a plan or suspend a firm to retain linked records.
- The dashboard can record or void an unpaid manual invoice. Only verified payment events record settlement. Configure Stripe credentials and webhook verification before testing checkout. Live payouts require Stripe Connect. Support messages are retained when SMTP is disabled.
- Use the development seed only on a local development database. Production requires managed migrations and separate credentials.

## Verification

With the local database URL configured for the subscription server, run these from the repository root.

```powershell
npm.cmd run test:frontend
npm.cmd run typecheck
npm.cmd --prefix subscription-server run prisma:generate
npm.cmd --prefix subscription-server run build
npm.cmd --prefix subscription-server test
npm.cmd --prefix subscription-server run test:admin
npm.cmd --prefix backend-microservices test -- --runTestsByPath apps/user-service/src/tenants/platform-directory.controller.spec.ts apps/user-service/src/tenants/subscription-sync.controller.spec.ts
```

The admin workflow test creates temporary data inside a rolled-back transaction. It exercises HTTP controllers with a local PostgreSQL connection and disables mail, Stripe and portal connections. It does not test live provider delivery or concurrency between independent transactions.
