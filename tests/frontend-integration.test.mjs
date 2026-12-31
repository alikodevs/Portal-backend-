import { after, beforeEach, test } from 'node:test';
import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { createServer } from 'vite';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { QueryClientProvider } from '@tanstack/react-query';

// Use the project's Vite transform without reading real credentials or starting an HTTP listener.
const vite = await createServer({
  configFile: false, envFile: false, logLevel: 'error',
  esbuild: { jsx: 'automatic' },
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
const { balanceByCurrency, money } = await load('features/billing/balance.ts');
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

test('firm Connect settings explain disabled payments and choose setup, resume or management', async () => {
  const { FirmConnect } = await load('components/payment/FirmConnect.tsx');
  const render = (props = {}) => renderToStaticMarkup(createElement(FirmConnect, {
    setup: { available: true, webhookReady: true }, enrolled: true, ...props,
  }));
  const disabled = render({ setup: { available: false, webhookReady: false } });
  assert.match(disabled, /sandbox keys/);
  assert.match(disabled, /signing secret/);
  assert.doesNotMatch(disabled, /Set up Stripe Connect/);
  const partial = render({setup:{available:false,webhookReady:false,
    checks:{publishableKey:true,serverKey:false,origin:true,signingSecret:false}}});
  assert.match(partial, /TEST server key for Connect/);
  assert.match(partial, /Signing secret for the connected-account webhook/);
  assert.doesNotMatch(partial, /TEST publishable key|Public HTTPS webhook address/);
  const local = render({setup:{localCli:true,available:false,webhookReady:false,
    checks:{publishableKey:true,serverKey:false,origin:false,signingSecret:false}}});
  assert.match(local, /Stripe CLI listener/);
  assert.doesNotMatch(local, /Public HTTPS webhook address|Signing secret for the connected-account webhook/);
  assert.doesNotMatch(render({ enrolled: false }), /Set up Stripe Connect/);
  assert.match(render(), /Set up Stripe Connect/);
  assert.match(render({account:{status:'PENDING'}}), /Resume onboarding/);
  assert.match(render({account:{status:'PENDING'}}), /value="hosted">Continue on Stripe/);
  assert.doesNotMatch(render({account:{status:'ACTIVE'}}), /Continue on Stripe/);
  assert.doesNotMatch(render({account:{status:'PENDING'}, enrolled:false}), /value="hosted"/);
  assert.match(render({account:{status:'ACTIVE'}}), /Manage Stripe account/);
  assert.doesNotMatch(render({account:{status:'DISCONNECTED'}}), /Resume onboarding/);
});
test('02 - losing webhook delivery disables payments but keeps an active firm in account management', async () => {
  const { FirmConnect } = await load('components/payment/FirmConnect.tsx');
  const settings = renderToStaticMarkup(createElement(FirmConnect, {
    setup: { available: true, webhookReady: false, localCli: true },
    account: { status: 'ACTIVE', card_status: 'active' },
    enrolled: true,
  }));
  assert.match(settings, /Online payments<\/dt><dd>Disabled/);
  assert.match(settings, /Manage Stripe account/);
  assert.doesNotMatch(settings, /Resume onboarding/);
});
test('the onboarding checklist separates action, review and future items and shows only known labels', async () => {
  const { StripeRequirements } = await load('components/payment/StripeRequirements.tsx');
  const render = checklist => renderToStaticMarkup(createElement(StripeRequirements, { checklist }));
  const due = render({
    due: 3, overdue: 2, reviewing: 1, later: 4,
    categories: { contact: 2, identity: 1, 'private-field': 99 },
  });
  assert.match(due, /3 items need your attention/);
  assert.match(due, /2 past due/);
  assert.match(due, /Email and phone/);
  assert.match(due, /Identity and documents/);
  assert.match(due, /Under review by Stripe · 1/);
  assert.match(due, /Due later · 4/);
  assert.doesNotMatch(due, /private-field|99/);
  const review = render({ due: 0, overdue: 0, reviewing: 2, later: 0, categories: {} });
  assert.match(review, /no items for you to complete/);
  assert.doesNotMatch(review, /active|Enabled|Open Stripe/);
});
test('only ending the staff session signs out of Stripe Connect', async () => {
  const { rememberConnectSession } = await load('lib/connectSession.ts');
  let logouts = 0;
  rememberConnectSession({ logout: async () => { logouts++; } });
  clearPortalSession('client');
  assert.equal(logouts, 0);
  clearPortalSession('firm');
  clearPortalSession('firm');
  assert.equal(logouts, 1);
});
test('client totals use remaining cents and keep currencies separate', () => {
  const totals = balanceByCurrency([
    { currency: 'USD', remaining_cents: 10000 },
    { currency: 'usd', remaining_cents: 0 },
    { currency: 'EUR', remaining_cents: 1125 },
  ]);
  assert.deepEqual([...totals], [['USD', 10000], ['EUR', 1125]]);
  assert.match(money(totals.get('USD'), 'USD'), /USD\s100\.00/);
  assert.equal(money(undefined, 'USD'), 'Balance unavailable');
});
test('01 - a negative remaining amount cannot reduce another invoice’s collectible balance', async () => {
  const { ClientBalance } = await load('features/billing/ClientBalance.tsx');
  const summary = renderToStaticMarkup(createElement(ClientBalance, { invoices: [
    { status: 'DUE', currency: 'usd', amount: 125, remaining_cents: 10000 },
    { status: 'OVERDUE', currency: 'USD', remaining_cents: -2500 },
    { status: 'DUE', currency: 'EUR', remaining_cents: 1250 },
  ] }));
  assert.match(summary, /Balance unavailable/);
  assert.doesNotMatch(summary, /USD\s75\.00/);
  assert.match(summary, /EUR\s12\.50/);
});
test('06 - a paid invoice under review remains visible without becoming collectible again', async () => {
  const { ClientBalance } = await load('features/billing/ClientBalance.tsx');
  const render = hosted_state => renderToStaticMarkup(createElement(ClientBalance, { invoices: [
    { status: 'PAID', hosted_state, currency: 'USD', amount: 100, remaining_cents: 0 },
  ] }));
  const held = render('REVIEW');
  assert.match(held, /1 invoice under review/);
  assert.doesNotMatch(held, /USD\s100\.00/);
  const released = render('PAID');
  assert.doesNotMatch(released, /under review/);
  assert.match(released, /USD\s0\.00/);
});
test('dashboard and payments show collectible balances separately from invoices under review', async () => {
  const { ClientBalance } = await load('features/billing/ClientBalance.tsx');
  const render = invoices => renderToStaticMarkup(createElement(ClientBalance, { invoices }));
  const credit = { status: 'DUE', hosted_state: 'REVIEW', currency: 'USD', remaining_cents: 10000 };
  const mixed = render([
    credit,
    { status: 'OVERDUE', currency: 'USD', amount: 125, remaining_cents: 10000 },
    { status: 'DUE', currency: 'EUR', remaining_cents: 1125 },
    { status: 'PAID', currency: 'USD', remaining_cents: 0 },
  ]);
  assert.match(mixed, /USD\s100\.00/);
  assert.match(mixed, /EUR\s11\.25/);
  assert.match(mixed, /1 invoice under review/);
  assert.doesNotMatch(render([credit]), /USD/);
  assert.match(render([]), /USD\s0\.00/);
  assert.match(render(undefined), /Balance unavailable/);
});
test('unconnected firms see one onboarding path and connected firms get scoped event history', async () => {
  const { StripeSettings } = await load('components/payment/StripeSettings.tsx');
  const client = createQueryClient();
  const key = ['firm-stripe', 'firm/admin'];
  const settings = { enrolled:true, mode:'TEST', testOnly:true, webhookReady:true,
    connect:{available:true,webhookReady:true}, data:[] };
  const render = () => renderToStaticMarkup(createElement(QueryClientProvider, {client},
    createElement(StripeSettings, {scope:'firm/admin', staffEmail:'signed-in@example.test'})));
  client.setQueryData([...key, 'settings'], {...settings, enrolled:false});
  const enrollment = render();
  assert.match(enrollment, /Confirm your staff password/);
  assert.match(enrollment, /signed-in@example.test/);
  assert.match(enrollment, /Show password/);
  assert.match(enrollment, /name="password"/);
  assert.match(enrollment, /Set up authenticator/);
  assert.doesNotMatch(enrollment, /Set up Stripe Connect|Verify payment authenticator|name="key"/);
  client.setQueryData([...key, 'settings'], settings);
  const onboarding = render();
  assert.doesNotMatch(onboarding, /name="password"|Set up authenticator/);
  assert.match(onboarding, /Set up Stripe Connect/);
  assert.match(onboarding, /Use an existing restricted key instead/);
  assert.doesNotMatch(onboarding, /name="key"|Webhook events/);
  client.setQueryData([...key, 'settings'], {...settings,
    data:[{mode:'TEST',account_id:'acct_test',connection_type:'CONNECT',status:'ACTIVE'}]});
  client.setQueryData([...key, 'TEST', 'events', 0], {data:[{id:'one',event_type:'invoice.paid',
    status:'PROCESSED',received_at:'2026-01-01T00:00:00Z'},
    {id:'two',event_type:'invoice.payment_failed',object_id:'in_retry',status:'PROCESSED',received_at:'2026-01-02T00:00:00Z'},
    {id:'three',event_type:'credit_note.created',object_id:'cn_review',status:'PROCESSED',received_at:'2026-01-03T00:00:00Z'}]});
  const active = render();
  assert.match(active, /Manage Stripe account/);
  assert.match(active, /invoice.paid/);
  assert.match(active, /in_retry/);
  assert.match(active, /cn_review/);
  assert.match(active, /Payment attempt failed/);
  assert.doesNotMatch(active, /name="key"/);
  client.clear();
});

test('staff verification replaces only a matching challenge and rechecks the server session', async () => {
  const pending = { ...staff, aal: 'aal1', mfa_challenge: true };
  globalThis.fetch = async () => Response.json({ user: pending });
  await useAuthStore.getState().initAuth();
  assert.equal(useAuthStore.getState().staffVerified, false);
  globalThis.fetch = async () => Response.json({ token: 'wrong', user: { ...staff, tenant_id: 'other' } });
  await assert.rejects(useAuthStore.getState().verifyStaff('000000'));
  assert.equal(getPortalToken('firm'), 'staff-token');
  const paths = [];
  globalThis.fetch = async (url, options) => {
    paths.push(new URL(url, 'http://localhost').pathname);
    if (url.endsWith('/mfa/verify')) return Response.json({ token: 'verified', user: staff });
    assert.equal(options.headers.get('authorization'), 'Bearer verified');
    return Response.json({ user: staff });
  };
  await useAuthStore.getState().verifyStaff('000000');
  assert.deepEqual(paths, ['/api/auth/mfa/verify', '/api/auth/me']);
  assert.equal(useAuthStore.getState().staffVerified, true);
  assert.equal(getPortalToken('client'), 'client-token');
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

test('staff draft and publish are separate actions and clients receive the hosted URL only through checkout', async () => {
  const { billingService } = await load('services/billingService.ts');
  const calls = [];
  globalThis.fetch = async (url, init) => {
    assert.equal(init.method, 'POST');
    calls.push(url.slice(url.indexOf('/invoices/')));
    if (url.endsWith('/checkout')) return Response.json({success:true,mode:'stripe',url:'https://invoice.stripe.com/i/test'});
    assert.deepEqual(JSON.parse(init.body), {});
    return Response.json({state: url.endsWith('/draft') ? 'DRAFT' : 'ISSUED'});
  };
  assert.equal((await billingService.hostedInvoice('one', 'draft')).state, 'DRAFT');
  assert.deepEqual(calls, ['/invoices/one/stripe/draft']);
  assert.equal((await billingService.hostedInvoice('one', 'publish')).state, 'ISSUED');
  assert.equal(await startCheckout('invoice','one'), 'https://invoice.stripe.com/i/test');
  assert.deepEqual(calls.slice(1), ['/invoices/one/stripe/publish','/invoices/one/checkout']);
});

test('only firm admins see the review form and the browser submits no payment status or amounts', async () => {
  const { InvoiceReview } = await load('components/billing/InvoiceReview.tsx');
  const { billingService } = await load('services/billingService.ts');
  const client = createQueryClient();
  const render = role => renderToStaticMarkup(createElement(QueryClientProvider, {client},
    createElement(InvoiceReview, {role, invoiceId: 'one', stripeId: 'in_review'})));
  for (const role of ['CLIENT', 'STAFF', 'BILLING_STAFF', 'SALES', undefined]) {
    assert.doesNotMatch(render(role), /name="code"/);
  }
  for (const role of ['FIRM_ADMIN', 'SUPER_ADMIN']) {
    const form = render(role);
    assert.match(form, /in_review/);
    assert.match(form, /name="code"/);
    assert.match(form, /Check and release/);
  }
  globalThis.fetch = async (url, init) => {
    assert.ok(url.endsWith('/invoices/one/stripe/resolve-review'));
    assert.equal(init.method, 'POST');
    assert.deepEqual(JSON.parse(init.body), {code:'123456'});
    return Response.json({state: 'PAID'});
  };
  assert.deepEqual(await billingService.resolveInvoiceReview('one', '123456'), {state:'PAID'});
  client.clear();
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
