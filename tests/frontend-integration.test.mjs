import { after, beforeEach, test } from 'node:test';
import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { createServer } from 'vite';

// Use the project's Vite transform without reading real credentials or starting an HTTP listener.
const vite = await createServer({
  configFile: false, envFile: false, logLevel: 'error',
  server: { middlewareMode: true, hmr: false, watch: null },
  optimizeDeps: { noDiscovery: true },
  resolve: { alias: { '@': resolve('src') } },
  define: { 'import.meta.env.VITE_ENABLE_SESSION_REFRESH': JSON.stringify('true') },
});
after(() => vite.close());
const load = (path) => vite.ssrLoadModule('/src/' + path);
const { httpClient, ApiError } = await load('shared/api/httpClient.ts');
const { api: platformApi } = await load('lib/platform/api.ts');
const { loadContent, loadFirms, loadLeads, loadPlans } = await load('lib/platform/catalog.ts');
const { persistPortalSession, getPortalToken, clearPortalSession } = await load('lib/portalSession.ts');
const { useAuthStore } = await load('features/auth/model/authStore.ts');
const { hasStaffAssurance, matchesPortal } = await load('features/auth/model/access.ts');
const { normalizeTenant } = await load('features/tenant/api/tenantService.ts');
const { readCheckoutStatus, startCheckout } = await load('features/billing/checkout.ts');
const { dashboardService } = await load('services/dashboardService.ts');
const { documentService } = await load('services/documentService.ts');
const { messageService } = await load('services/messageService.ts');
const { createQueryClient } = await load('app/queryClient.ts');

const staff = { id: 'staff1', tenant_id: 'firm1', user_type: 'staff', role: 'FIRM_ADMIN', aal: 'aal2' };
const client = { id: 'client1', tenant_id: 'firm2', user_type: 'client', role: 'CLIENT' };
const denied = () => Response.json({ error: 'Denied' }, { status: 401 });
const reply = (data) => Response.json({ success: true, data });
beforeEach(() => {
  const items = new Map();
  globalThis.window = Object.assign(new EventTarget(), {
    location: { pathname: '/app', hostname: 'localhost', search: '' },
  });
  globalThis.localStorage = {
    getItem: (key) => items.get(key) ?? null,
    setItem: (key, value) => items.set(key, value),
    removeItem: (key) => items.delete(key),
  };
  globalThis.fetch = () => { throw new Error('Unexpected request'); };
  useAuthStore.getState().clearSession();
  persistPortalSession('staff-token', staff);
  persistPortalSession('client-token', client);
});

test('platform errors preserve actionable messages without disclosing internal failures', async () => {
  for (const [status, data, message] of [
    [401, { message: 'Invalid platform credentials' }, 'Invalid platform credentials'],
    [400, { message: ['Email required', 'Password required'] }, 'Email required Password required'],
    [403, { error: 'Access denied' }, 'Access denied'],
    [404, { message: 'Cannot GET /api/platform/admin/metrics/overview' }, 'This feature is unavailable on the connected platform server.'],
    [500, { message: 'Internal database error' }, 'The platform service is temporarily unavailable. Please try again.'],
  ]) {
    globalThis.fetch = async () => Response.json(data, { status });
    await assert.rejects(platformApi('/auth/login'), { status, message });
  }
});

test('platform content supports both server formats and rejects malformed lists before rendering', async () => {
  const body = [{ name: 'Business', slug: 'business' }];
  globalThis.fetch = async () => reply([{ key: 'practiceAreas', body, published: true }]);
  const content = await loadContent();
  assert.equal(content.readOnly, true);
  assert.deepEqual(content.entries.find(e => e.key === 'practiceAreas').published, body);
  const legacy = { entries: [], icons: ['star'], lastRelease: null };
  globalThis.fetch = async () => Response.json(legacy);
  assert.deepEqual(await loadContent(), legacy);
  globalThis.fetch = async () => reply(null);
  await assert.rejects(loadContent(), /invalid website list/);
});

test('platform lists map the subscription server shape including absent firm and owner names', async () => {
  globalThis.fetch = async () => reply([{ name: 'Test', users: [], _count: { users: 0 },
    subscriptions: [{ status: 'ACTIVE', plan: { billingInterval: 'month', monthlyPrice: '29.99' } }] }]);
  const firms = await loadFirms({ q: 'test', pageSize: 25, sort: 'recent' });
  assert.equal(firms.items.find(f => f.name === 'Test').mrr, 2999);
  globalThis.fetch = async () => reply([{ id: 'a', fullName: 'Example', firmName: null, email: 'example@example.org', status: 'NEW' }]);
  const leads = await loadLeads('Example', '');
  assert.equal(leads.items.find(l => l.id === 'a').stage, 'NEW');
  assert.equal(leads.items[0].firmName, 'Example');
  globalThis.fetch = async () => reply([{ name: 'Standard', monthlyPrice: '299' }]);
  const plans = await loadPlans();
  assert.equal(plans.catalog[0].monthlyPrice, '299');
  assert.deepEqual(plans.items, []);
});

test('a public request never inherits staff credentials or a private tenant', async () => {
  window.location.search = '?tenant=other';
  globalThis.fetch = async (_, init) => {
    assert.equal(init.headers.get('authorization'), null);
    assert.equal(init.headers.get('x-tenant-id'), null);
    assert.equal(init.headers.get('x-tenant-slug'), 'other');
    assert.equal(init.credentials, 'omit');
    return denied();
  };
  await assert.rejects(httpClient.post('/example', {}, { access: 'public' }), { status: 401 });
  assert.equal(getPortalToken('firm'), 'staff-token');
});

test('five concurrent unauthorized responses share a single bounded refresh', async () => {
  let refreshes = 0;
  let requests = 0;
  globalThis.fetch = async (url, init) => {
    if (url.endsWith('/auth/refresh')) {
      refreshes++;
      return reply({ token: 'renewed', user: staff });
    }
    requests++;
    assert.equal(init.headers.get('x-tenant-id'), 'firm1');
    return init.headers.get('authorization') === 'Bearer renewed' ? reply(1) : denied();
  };
  const values = await Promise.all(Array.from({ length: 5 }, () => httpClient.get('/matters')));
  assert.deepEqual(values, [1, 1, 1, 1, 1]);
  assert.equal(requests, 10);
  assert.equal(refreshes, 1);
  assert.equal(getPortalToken('client'), 'client-token');
});

test('a refresh cannot switch accounts or restore a signed-out identity', async () => {
  for (const remove of [false, true]) {
    persistPortalSession('staff-token', staff);
    globalThis.fetch = async (url) => {
      if (!url.endsWith('/auth/refresh')) return denied();
      if (remove) clearPortalSession('firm');
      return reply({ token: 'new', user: remove ? staff : { ...staff, id: 'other' } });
    };
    await assert.rejects(httpClient.get('/matters'), { status: 401 });
    assert.equal(getPortalToken('firm'), null);
    assert.equal(getPortalToken('client'), 'client-token');
  }
});

test('a late profile response cannot undo logout', async () => {
  let finish;
  globalThis.fetch = (url) => url.endsWith('/auth/me')
    ? new Promise((resolve) => { finish = resolve; })
    : Promise.resolve(reply({}));
  const pending = useAuthStore.getState().initAuth();
  await useAuthStore.getState().signOut();
  finish(reply({ user: staff }));
  await pending;
  assert.equal(useAuthStore.getState().status, 'signed_out');
  assert.equal(getPortalToken('firm'), null);
});

test('staff membership takes precedence and a profile edit cannot grant assurance', async () => {
  assert.equal(matchesPortal({ ...staff, role: 'CLIENT' }, 'client'), false);
  assert.equal(hasStaffAssurance({ ...staff, tenant_id: null }), false);
  assert.equal(hasStaffAssurance(staff), true);
  globalThis.fetch = async () => reply({ user: { ...staff, aal: 'aal1' } });
  await useAuthStore.getState().initAuth();
  useAuthStore.getState().setUser({ ...staff, role: 'SUPER_ADMIN' });
  assert.equal(useAuthStore.getState().staffVerified, false);
  assert.equal(useAuthStore.getState().user.role, 'FIRM_ADMIN');
});

test('tenant data is checked before caching, and malformed branding falls back safely', () => {
  const data = { id: 'firm1', name: 'Firm', branding: '{' };
  assert.throws(() => normalizeTenant(data, 'firm2'));
  assert.equal(normalizeTenant(data, 'firm1').branding, null);
});

test('the dashboard request sends the selected timeframe as a scalar', async () => {
  globalThis.fetch = async (url) => {
    assert.ok(url.endsWith('/dashboard/overview?timeframe=7d'));
    return reply({ timeframe: '7d' });
  };
  assert.equal((await dashboardService.getOverview('7d')).timeframe, '7d');
});

test('downloads use headers, uploads preserve multipart boundaries and accept gateway file metadata', async () => {
  globalThis.fetch = async (url, init) => {
    assert.ok(!url.includes('token'));
    assert.equal(init.headers.get('authorization'), 'Bearer staff-token');
    if (init.method === 'POST') {
      assert.ok(init.body instanceof FormData);
      assert.equal(init.headers.has('content-type'), false);
      return Response.json({ url: '/uploads/firm1/photo.png', fileName: 'photo.png' });
    }
    return new Response('document');
  };
  const file = await messageService.uploadAttachment(new File(['test'], 'photo.png', { type: 'image/png' }));
  assert.equal(file.attachment_url, '/uploads/firm1/photo.png');
  assert.equal(await (await documentService.getFile('doc')).text(), 'document');
  await assert.rejects(messageService.getAttachment('/uploads/other/x'));
  await assert.rejects(httpClient.get('https://external.invalid/'));
});

test('checkout reads the matching server record and never treats a return flag as settlement', async () => {
  let record = { id: 'a', status: 'DUE' };
  globalThis.fetch = async (_, init) => {
    assert.equal(init.method, 'GET');
    return reply(record);
  };
  assert.equal(await readCheckoutStatus('invoice', 'a'), false);
  record = { id: 'b', status: 'PAID' };
  assert.equal(await readCheckoutStatus('invoice', 'a'), false);
  record = { id: 'a', status: 'PAID' };
  assert.equal(await readCheckoutStatus('invoice', 'a'), true);
  record = { id: 'a', status: 'CONFIRMED', payment_status: 'PENDING' };
  assert.equal(await readCheckoutStatus('appointment', 'a'), false);
  record.payment_status = 'PAID';
  assert.equal(await readCheckoutStatus('appointment', 'a'), true);
  globalThis.fetch = async () => reply({ mode: 'offline' });
  await assert.rejects(startCheckout('appointment', 'a'));
});

test('query clients isolate sessions and do not retry permission errors or mutations', async () => {
  const a = createQueryClient();
  const b = createQueryClient();
  a.setQueryData(['documents'], ['private']);
  assert.equal(b.getQueryData(['documents']), undefined);
  assert.equal(a.getDefaultOptions().mutations.retry, false);
  let attempts = 0;
  await assert.rejects(a.fetchQuery({ queryKey: ['denied'], queryFn: () => {
    attempts++;
    throw new ApiError('Forbidden', 403);
  } }));
  assert.equal(attempts, 1);
  a.clear();
  b.clear();
});

test('admin paging validates URL criteria and the lead table sends bounded requests', async () => {
  const { readListQuery } = await load('lib/platform/usePlatformList.ts');
  const sorts = { createdAt: 'Received', fullName: 'Name' };
  const defaults = readListQuery(new URLSearchParams('page=-2&pageSize=900&sort=bad&direction=bad'), sorts, 'desc', '  Jones ');
  assert.deepEqual(defaults, { page: 1, pageSize: 25, sort: 'createdAt', direction: 'desc', q: 'Jones' });
  const params = new URLSearchParams('page=2&pageSize=10&sort=fullName&direction=asc');
  const query = readListQuery(params, sorts, 'desc', 'Jones');
  globalThis.fetch = async url => {
    const search = new URL(url, 'http://localhost').searchParams;
    assert.equal(search.has('board'), false);
    assert.equal(search.get('stage'), 'WON');
    for (const [key, value] of params) assert.equal(search.get(key), value);
    return Response.json({ items: [], page: 2, pageSize: 10, total: 10 });
  };
  await loadLeads('Jones', '', { ...query, stage: 'WON' });
});

test('marketing retains a valid referral within the session until cleared', async () => {
  const { captureReferral, currentReferral, clearReferral } = await load('lib/marketing/referral.ts');
  captureReferral('?ref=bad%20code');
  assert.equal(currentReferral(), undefined);
  captureReferral('?ref=sera-123');
  captureReferral('');
  assert.equal(currentReferral(), 'SERA-123');
  clearReferral();
  assert.equal(currentReferral(), undefined);
});
