type Tenant = { id: string; subdomain: string | null };
type SandboxTenant = { id: string; subdomain: string };
type Route = { mode: string; tenant_id: string };

// Bind the tunnel to explicitly approved tenant IDs. Never infer ownership from a slug.
export async function sandboxTenants(
  tenants: Tenant[],
  configuredIds: string | undefined,
  hasLiveConfig: (id: string) => Promise<boolean>,
) {
  const ids = configuredIds?.trim()
    ? configuredIds.split(',').map((id) => id.trim())
    : tenants.length === 1
      ? [tenants[0].id]
      : [];
  const byId = new Map(tenants.map((t) => [t.id, t]));
  if (!ids.length || ids.length !== tenants.length || new Set(ids).size !== ids.length) {
    throw Error('List each sandbox tenant once in STRIPE_LOCAL_TENANT_IDS before starting the tunnel');
  }
  const firms: SandboxTenant[] = [];
  for (const id of ids) {
    const tenant = byId.get(id);
    if (!tenant?.subdomain || !/^[a-z0-9_-]+$/.test(tenant.subdomain)) {
      throw Error('Unknown sandbox tenant or missing workspace slug');
    }
    if (await hasLiveConfig(id)) throw Error('A live configuration cannot run in the sandbox');
    firms.push({ id, subdomain: tenant.subdomain });
  }
  return {
    firms,
    allows: (route?: Route | null) => route?.mode === 'TEST' && byId.has(route.tenant_id),
  };
}
