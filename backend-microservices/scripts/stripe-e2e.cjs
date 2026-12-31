// Opt-in integration test. Always runs against fresh disposable databases.
require('reflect-metadata');
const assert = require('node:assert/strict');
const { setTimeout: sleep } = require('node:timers/promises');
const { readFileSync } = require('node:fs');
const Stripe = require('stripe');
const { authenticator } = require('otplib');
const { database, tunnel } = require('./stripe-e2e-runtime.cjs');
const cleanup = [];

async function services(key) {
  const { Test } = require('@nestjs/testing');
  const { APP_GUARD, APP_INTERCEPTOR } = require('@nestjs/core');
  const { ValidationPipe } = require('@nestjs/common');
  const { ScheduleModule } = require('@nestjs/schedule');
  const { AuthModule, JwtAuthGuard, PermissionsGuard } = require('@workspace/auth');
  const { SchedulerModule } = require('@workspace/scheduler');
  const { EventBusService } = require('@workspace/event-bus');
  const { AuthController } = require('../apps/user-service/src/auth/auth.controller');
  const { PrismaService: UserDb } = require('../apps/user-service/src/prisma/prisma.service');
  const {
    PrismaService,
    BillingContext,
    BillingMembership,
  } = require('../apps/billing-service/src/prisma/prisma.service');
  const {
    StripeSettingsController,
  } = require('../apps/billing-service/src/payments/stripe-settings.controller');
  const {
    StripeWebhookController,
  } = require('../apps/billing-service/src/payments/stripe-webhook.controller');
  const { StripeStore } = require('../apps/billing-service/src/payments/stripe-store');
  const { StripeService } = require('../apps/billing-service/src/payments/stripe.service');
  const { SettlementService } = require('../apps/billing-service/src/payments/settlement.service');
  const { PaymentsController } = require('../apps/billing-service/src/payments/payments.controller');
  const { StripeJobs } = require('../apps/billing-service/src/payments/stripe.jobs');
  // A standard sandbox key is accepted only by this isolated test instance.
  class SandboxSettings extends StripeSettingsController {
    acceptsKey(mode, candidate) {
      return (
        mode === 'TEST' &&
        candidate === key &&
        (super.acceptsKey(mode, candidate) || candidate.startsWith('sk_test_'))
      );
    }
  }
  const module = await Test.createTestingModule({
    imports: [AuthModule, SchedulerModule, ScheduleModule.forRoot()],
    controllers: [AuthController, SandboxSettings, StripeWebhookController, PaymentsController],
    providers: [
      UserDb,
      PrismaService,
      StripeStore,
      StripeService,
      SettlementService,
      StripeJobs,
      { provide: EventBusService, useValue: {} },
      { provide: APP_GUARD, useClass: JwtAuthGuard },
      { provide: APP_GUARD, useClass: BillingMembership },
      { provide: APP_GUARD, useClass: PermissionsGuard },
      { provide: APP_INTERCEPTOR, useClass: BillingContext },
    ],
  }).compile();
  const app = module.createNestApplication({ rawBody: true });
  cleanup.push(() => app.close());
  app.useGlobalPipes(new ValidationPipe({ whitelist: true, transform: true }));
  await app.listen(0, '127.0.0.1');
  return { url: await app.getUrl(), store: app.get(StripeStore) };
}

async function test() {
  if (!process.env.STRIPE_E2E_ENV)
    throw Error('Provide STRIPE_E2E_ENV pointing at a private test credentials file');
  const { STRIPE_KEY: pk, STRIPE_SECRET: key } = require('dotenv').parse(
    readFileSync(process.env.STRIPE_E2E_ENV),
  );
  if (!/^pk_test_\w+$/.test(pk) || !/^[rs]k_test_\w+$/.test(key))
    throw Error('Only Stripe test credentials accepted');
  const stripe = new Stripe(key, { timeout: 15000, maxNetworkRetries: 1 });
  const { db, tenant, other, invoice, login } = await database(cleanup);
  const { url, store } = await services(key);
  const base = '/api/payments/stripe/';
  let token;
  async function api(path, body, expected = body ? 201 : 200) {
    const endpoint = path.startsWith('/') ? path : base + path;
    const res = await fetch(url + endpoint, {
      method: body ? 'POST' : 'GET',
      headers: { 'content-type': 'application/json', ...(token && { authorization: 'Bearer ' + token }) },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(60000),
    });
    const data = await res.json();
    if (res.status !== expected) {
      const reason = String(data.message)
        .replace(/(?:[prs]k_(?:live|test)|whsec)_\w+/g, '[redacted]')
        .slice(0, 110);
      throw Error(endpoint + ' HTTP ' + res.status + ' ' + reason);
    }
    return data;
  }
  token = (await api('/api/auth/login', login)).token;
  await api('settings', undefined, 403);
  const staff = await api('/api/auth/mfa/enroll', {});
  token = (await api('/api/auth/mfa/verify', { code: authenticator.generate(staff.key) })).token;
  const payment = new URL((await api('enroll', { password: login.password })).uri).searchParams.get('secret');
  let step;
  async function factor() {
    const now = Date.now();
    if (Math.floor(now / 30000) === step || now % 30000 > 26000) await sleep(31000 - (now % 30000));
    step = Math.floor(Date.now() / 30000);
    return { mode: 'TEST', code: authenticator.generate(payment) };
  }
  await api('confirm-enrollment', await factor());
  console.log('Staff login, AAL1 denial, staff AAL2 and payment MFA confirmed');
  const expose = await tunnel(cleanup, url);
  const before = await api('settings');
  assert(before.webhookReady && before.enrolled && before.data.length === 0);
  let removed = false;
  cleanup.push(async () => {
    const config = await store.config(tenant);
    if (removed || !config?.endpoint_id) return;
    const endpoint = await stripe.webhookEndpoints.retrieve(config.endpoint_id);
    if (endpoint.livemode || endpoint.metadata.config !== config.id) throw Error('Unexpected endpoint owner');
    await stripe.webhookEndpoints.del(config.endpoint_id);
    console.log('Temporary Stripe endpoint removed after interruption');
  });
  console.log('Connecting test account with a fresh payment code');
  const connected = await api('connect', { ...(await factor()), key, publishableKey: pk });
  assert(connected.status === 'ACTIVE');
  const config = await store.config(tenant);
  expose(config.token);
  const after = await api('settings');
  assert(
    after.data.length === 1 && after.data[0].status === 'ACTIVE' && !JSON.stringify(after).includes(key),
  );
  assert(config.key_ref !== key && config.publishable_key === pk && !(await store.config(other)));
  const hook = after.data[0].url;
  assert(hook === process.env.STRIPE_WEBHOOK_ORIGIN + '/webhooks/stripe/' + config.token);
  const invalid = await fetch(hook, {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'stripe-signature': 'invalid' },
    body: '{}',
  });
  assert.equal(invalid.status, 400);
  assert.equal((await api('events')).data.length, 0);
  console.log('Registered, encrypted and masked. Cross-tenant read and invalid signature blocked');
  assert((await api('test', await factor())).status === 'ACTIVE');
  console.log('Tenant connection test passed');
  const intent = await api('create-payment-intent', { invoice_id: invoice });
  assert(intent.amount === 1 && intent.currency === 'usd');
  const id = intent.paymentIntentId;
  const initial = await stripe.paymentIntents.retrieve(id);
  assert(!initial.livemode && initial.amount === 100 && initial.status === 'requires_payment_method');
  const confirmed = await stripe.paymentIntents.confirm(id, {
    payment_method: 'pm_card_visa',
    return_url: 'https://example.invalid/return',
  });
  assert(!confirmed.livemode && confirmed.status === 'succeeded');
  console.log('Stripe test PaymentIntent succeeded for USD 1.00. Waiting for signed delivery and worker');
  let processed;
  for (let i = 0; i < 45; i++) {
    const r = (
      await db.query(
        "SELECT status,attempts FROM webhook_events WHERE object_id=$1 AND event_type='payment_intent.succeeded'",
        [id],
      )
    ).rows[0];
    if (r?.status === 'PROCESSED') {
      processed = true;
      break;
    }
    if (i % 5 === 0) console.log('Event status', r?.status || 'pending delivery');
    await sleep(2000);
  }
  assert(processed, 'Stripe event not processed');
  const ledger = (
    await db.query('SELECT status FROM invoices WHERE tenant_id=$1 AND id=$2', [tenant, invoice])
  ).rows[0];
  assert.equal(ledger.status, 'PAID');
  assert.equal(
    (
      await db.query(
        "SELECT id FROM payments WHERE tenant_id=$1 AND invoice_id=$2 AND amount=1 AND provider_payment_id=$3 AND status='SUCCESS'",
        [tenant, invoice, id],
      )
    ).rowCount,
    1,
  );
  assert.equal(
    (
      await db.query(
        "SELECT id FROM billing_outbox_events WHERE tenant_id=$1 AND event_type='payment.succeeded'",
        [tenant],
      )
    ).rowCount,
    1,
  );
  assert(
    (await api('events')).data.some(
      (e) => e.event_type === 'payment_intent.succeeded' && e.status === 'PROCESSED',
    ),
  );
  console.log('Webhook processed. PAID invoice, one successful payment, one outbox event.');
  const result = await api('reconciliation', await factor());
  assert(!result.discrepancies.includes(id));
  assert((await api('reconciliation')).data.length === 1);
  console.log('Test payment reconciled');
  assert((await api('disconnect', await factor())).status === 'DISCONNECTED');
  removed = true;
  assert((await api('settings')).data[0].status === 'DISCONNECTED');
  assert(!(await store.route(config.token)));
  console.log('Disconnected and removed the temporary endpoint and route.');
}

test()
  .catch((e) => {
    console.error(
      'Test failure:',
      e.type || e.name,
      e.code || '',
      e.statusCode || '',
      e.type?.startsWith('Stripe')
        ? e.param || ''
        : e.message.replace(/(?:[prs]k_(?:live|test)|whsec)_\w+/g, '[redacted]').slice(0, 240),
    );
    process.exitCode = 1;
  })
  .finally(async () => {
    for (const close of cleanup.reverse()) {
      try {
        await close();
      } catch (e) {
        console.error('Cleanup failure', e.name, e.code);
        process.exitCode = 1;
      }
    }
    console.log('Cleanup finished');
  });
