import { sandboxTenants } from './stripe-local-tenants';

describe('Stripe local tenant scope', () => {
  const first = { id: 'a', subdomain: 'first' };
  const second = { id: 'b', subdomain: 'second' };
  const testOnly = async () => false;

  it('preserves single-firm startup', async () => {
    const sandbox = await sandboxTenants([first], undefined, testOnly);
    expect(sandbox.firms).toEqual([first]);
  });

  it('keeps the configured default and accepts registered TEST routes for both firms', async () => {
    const sandbox = await sandboxTenants([second, first], 'a, b', testOnly);
    expect(sandbox.firms).toEqual([first, second]);
    for (const tenant of sandbox.firms) {
      expect(sandbox.allows({ tenant_id: tenant.id, mode: 'TEST' })).toBe(true);
      expect(sandbox.allows({ tenant_id: tenant.id, mode: 'LIVE' })).toBe(false);
    }
    expect(sandbox.allows({ tenant_id: 'unknown', mode: 'TEST' })).toBe(false);
    expect(sandbox.allows(undefined)).toBe(false);
  });

  it.each([undefined, 'a', 'a,a', 'a,x'])('rejects an invalid multi-firm list %s', async (ids) => {
    await expect(sandboxTenants([first, second], ids, testOnly)).rejects.toThrow();
  });

  it('rejects a LIVE configuration even for the second firm', async () => {
    await expect(sandboxTenants([first, second], 'a,b', async (id) => id === 'b')).rejects.toThrow('live');
  });
});
