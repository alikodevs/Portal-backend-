# Platform service and shared database

The Nx platform service handles firms, SaaS plans and subscriptions, administrator sessions, CRM, sales, commissions and support. The gateway forwards /api/platform to this service. The standalone subscription-server project is retained for rollback only.

All five Prisma clients target the app schema of serawitlaw_shared. The tenant UUID is tenants.id. A platform firm can exist before provisioning. Its separate "tenantId" value links it to a tenant once provisioned. A directory entry alone does not grant workspace access. Service-specific outbox and processed-event tables keep independent consumer histories.

Use [the migration and Stripe runbook](tenant-stripe.md) before starting this version. The migration container applies the SQL history. Do not push individual Prisma schemas into a shared schema.
