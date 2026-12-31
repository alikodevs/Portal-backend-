/* Local-only integration check. Uses a real PostgreSQL transaction and an in-memory Stripe double.
   Run from backend-microservices with node -r ts-node/register/transpile-only -r tsconfig-paths/register scripts/stripe-invoice-sandbox.cjs */
const assert = require('node:assert/strict');
const { mock } = require('node:test');
const { randomBytes, randomUUID } = require('node:crypto');
const { readFileSync } = require('node:fs');
const { Client } = require('pg');
const { withStripeEvents } = require('./stripe-cli-sandbox.cjs');
const { authenticator } = require('otplib');
const { CheckoutController } = require('../apps/billing-service/src/invoices/checkout.controller');
const { StripeJobs } = require('../apps/billing-service/src/payments/stripe.jobs');
const { StripeWebhookController } = require('../apps/billing-service/src/payments/stripe-webhook.controller');
const { reconcile } = require('../apps/billing-service/src/payments/stripe-reconciliation');
const { HostedInvoices } = require('../apps/billing-service/src/invoices/hosted-invoices');
const env = require('dotenv').parse(readFileSync('.secrets/stripe-local.env'));
const tenants = [randomUUID(), randomUUID()];
const secret = 'whsec_' + randomBytes(32).toString('hex');
Object.assign(process.env, {
  STRIPE_MODE: 'TEST',
  STRIPE_TEST_ONLY: 'true',
  STRIPE_LOCAL_TENANT_IDS: tenants.join(','),
  STRIPE_CONNECT_SECRET_KEY: 'rk_test_fixture',
  STRIPE_CONNECT_PUBLISHABLE_KEY: 'pk_test_fixture',
  STRIPE_WEBHOOK_ORIGIN: 'https://sandbox.example.test',
  STRIPE_CONNECT_WEBHOOK_SECRET: secret,
});
const db = new Client({
  host: '127.0.0.1',
  port: 56458,
  database: 'serawitlaw_shared',
  user: 'postgres',
  password: env.LOCAL_DB_PASSWORD,
});
const query = (sql, values) => db.query(sql, values);
async function testFirm(tenant, index, send) {
  const actor = randomUUID();
  const paymentSecret = authenticator.generateSecret();
  const id = randomUUID(),
    client = randomUUID(),
    config = {
      tenant_id: tenant,
      id: randomUUID(),
      mode: 'TEST',
      status: 'ACTIVE',
      connection_type: 'CONNECT',
      account_id: 'acct_sample' + index,
    };
  await query("SELECT set_config('app.tenant_id',$1,true)", [tenant]);
  await query("INSERT INTO tenants(id,name,subdomain) VALUES($1,'Invoice fixture',$2)", [tenant, tenant]);
  await query("INSERT INTO profiles(id,tenant_id,email,role) VALUES($1,$2,$3,'FIRM_ADMIN')", [
    actor,
    tenant,
    actor + '@example.test',
  ]);
  await query(
    "INSERT INTO clients(id,tenant_id,email,full_name) VALUES($1,$2,'shared@example.test','Test client')",
    [client, tenant],
  );
  await query('INSERT INTO invoices(id,tenant_id,client_id,amount) VALUES($1,$2,$3,100)', [
    id,
    tenant,
    client,
  ]);
  await query(
    "INSERT INTO tenant_stripe_configs(id,tenant_id,account_id,key_ref,masked_key,status,mode,connection_type) VALUES($1,$2,$3,'','','ACTIVE','TEST','CONNECT')",
    [config.id, tenant, config.account_id],
  );
  await query('SET LOCAL ROLE stripe_runtime');
  await query("INSERT INTO stripe_mfa(tenant_id,user_id,secret_ref,confirmed) VALUES($1,$2,'fixture',true)", [
    tenant,
    actor,
  ]);
  const store = {
    read: () => paymentSecret,
    route: async (token) =>
      token === 'connect:TEST:' + config.account_id
        ? { tenant_id: tenant, mode: 'TEST', config_id: config.id }
        : undefined,
    config: async () => config,
    client: async () => ({ config, stripe }),
    run: async (t, fn) => {
      assert.equal(t, tenant);
      return fn(db);
    },
  };
  const invoice = {
    id,
    clientId: client,
    tenantId: tenant,
    status: 'DUE',
    amount: 100,
    payments: [],
    currency: 'USD',
  };
  let remote;
  let creditStatus = 'issued';
  let refunded = 0;
  let disputed = false;
  const allocations = [];
  const keys = new Set();
  let timeout = true;
  const stripe = {
    creditNotes: {
      retrieve: async (key) => ({
        id: key,
        object: 'credit_note',
        invoice: remote.id,
        customer: remote.customer,
        currency: 'usd',
        amount: 1000,
        livemode: false,
        status: creditStatus,
        type: 'pre_payment',
      }),
      list: async function* () {
        yield await stripe.creditNotes.retrieve('cn_' + index);
      },
    },
    customers: {
      create: async (_, opts) => {
        keys.add(opts.idempotencyKey);
        return { id: 'cus_' + index, livemode: false };
      },
    },
    invoices: {
      create: async (params, opts) => {
        keys.add(opts.idempotencyKey);
        remote = {
          ...params,
          id: 'in_' + index,
          object: 'invoice',
          status: 'draft',
          livemode: false,
          total: 10000,
          amount_due: 10000,
          amount_paid: 0,
          pre_payment_credit_notes_amount: 0,
          post_payment_credit_notes_amount: 0,
          amount_remaining: 10000,
          lines: { data: [{}] },
        };
        if (timeout) {
          timeout = false;
          throw new Error('timeout');
        }
        return remote;
      },
      retrieve: async () => remote,
      finalizeInvoice: async () =>
        Object.assign(remote, { status: 'open', hosted_invoice_url: 'https://invoice.stripe.com/test' }),
    },
    invoiceItems: {
      create: async (params, opts) => {
        assert.equal(params.invoice, remote.id);
        keys.add(opts.idempotencyKey);
      },
    },
    invoicePayments: {
      list: async function* () {
        yield* allocations;
      },
      retrieve: async (key) => ({
        id: key,
        invoice: remote.id,
        amount_paid: key.endsWith('1') ? 2500 : 7500,
        currency: 'usd',
        livemode: false,
        status: 'paid',
        payment: { type: 'payment_intent', payment_intent: 'pi_' + key.slice(-1) },
      }),
    },
    paymentIntents: {
      retrieve: async (key) => ({
        id: key,
        status: 'succeeded',
        amount_received: key === 'pi_1' ? 2500 : 7500,
        currency: 'usd',
        livemode: false,
        customer: remote.customer,
        latest_charge: 'ch_' + key,
      }),
    },
    charges: {
      retrieve: async (key) => ({
        id: key,
        paid: true,
        amount_captured: 10000,
        amount_refunded: refunded,
        disputed,
        currency: 'usd',
        payment_intent: key.slice(3),
        customer: remote.customer,
        livemode: false,
      }),
    },
  };
  const api = new HostedInvoices(
    { checkoutClient: async () => ({ config, stripe }), store },
    {
      invoice: {
        update: async ({ data }) => {
          await query('SET LOCAL ROLE portal_runtime');
          await query('UPDATE invoices SET stripe_invoice_id=$2 WHERE id=$1', [id, data.stripeInvoiceId]);
          await query('SET LOCAL ROLE stripe_runtime');
          Object.assign(invoice, data);
        },
      },
    },
  );
  await assert.rejects(api.draft(invoice), /Retry/);
  await api.draft(invoice);
  await api.draft(invoice);
  assert.equal(keys.size, 3);
  await assert.rejects(api.checkout(invoice), /not available/);
  await api.publish(invoice);
  assert.equal((await api.checkout(invoice)).url, remote.hosted_invoice_url);
  const webhook = new StripeWebhookController(store);
  const worker = new StripeJobs(store, {}, {});
  async function deliver(type, objectId) {
    const eventId = randomUUID();
    const payload = JSON.stringify({
      id: eventId,
      type,
      account: config.account_id,
      livemode: false,
      data: { object: { id: objectId } },
    });
    await send(webhook, payload, secret);
    const row = (await query('SELECT * FROM webhook_events WHERE event_id=$1', [eventId])).rows[0];
    await worker.consume(row);
    const done = (await query('SELECT status FROM webhook_events WHERE id=$1', [row.id])).rows[0];
    assert.equal(done.status, 'PROCESSED', type);
  }
  await deliver('invoice.payment_failed', remote.id);
  assert.equal((await api.checkout(invoice)).url, remote.hosted_invoice_url);
  await query('SAVEPOINT outside_payment');
  Object.assign(remote, { status: 'paid', amount_paid: 10000, amount_remaining: 0 });
  await deliver('invoice.paid', remote.id);
  await assert.rejects(api.checkout(invoice), /not available/);
  assert.deepEqual((await reconcile(store, tenant, 'TEST')).discrepancies, [remote.id]);
  await query('SET LOCAL ROLE portal_runtime');
  assert.equal((await query('SELECT id FROM payments WHERE invoice_id=$1', [id])).rowCount, 0);
  await query('ROLLBACK TO outside_payment');
  Object.assign(remote, { status: 'open', amount_paid: 0, amount_remaining: 10000 });
  await query('SAVEPOINT credit_before_payment');
  await deliver('credit_note.created', 'cn_' + index);
  await assert.rejects(api.checkout(invoice), /not available/);
  assert.deepEqual((await reconcile(store, tenant, 'TEST')).discrepancies, [remote.id]);
  const admin = { user_type: 'staff', aal: 'aal2', tenant_id: tenant, id: actor, role: 'FIRM_ADMIN' };
  const controller = new CheckoutController({ invoice: { findFirst: async () => invoice } }, { store });
  // Keep issuance and verification in the same TOTP step, including the replay check.
  // Only this serial fixture uses the clock override. Always restore it before the next event.
  const reviewTime = Date.now();
  const code = authenticator.clone({ epoch: reviewTime }).generate(paymentSecret);
  async function resolveReview(user = admin, submitted = code) {
    const clock = mock.method(Date, 'now', () => reviewTime);
    try {
      return await controller.resolveReview({ user }, id, { code: submitted });
    } finally {
      clock.mock.restore();
    }
  }
  await assert.rejects(resolveReview({ ...admin, user_type: 'client' }), /Forbidden/);
  await assert.rejects(resolveReview({ ...admin, aal: 'aal1' }), /Forbidden/);
  await assert.rejects(resolveReview({ ...admin, id: randomUUID() }), /Forbidden/);
  await assert.rejects(resolveReview(admin, ''), /authenticator/);
  await query('SAVEPOINT active_credit');
  await assert.rejects(resolveReview(), /credit/i);
  await query('ROLLBACK TO active_credit');
  creditStatus = 'void';
  await deliver('credit_note.voided', 'cn_' + index);
  assert.deepEqual(await resolveReview(admin, code), { state: 'ISSUED' });
  await assert.rejects(resolveReview(admin, code), /authenticator code/);
  assert.equal((await api.checkout(invoice)).url, remote.hosted_invoice_url);
  assert.deepEqual((await reconcile(store, tenant, 'TEST')).discrepancies, []);
  await query('ROLLBACK TO credit_before_payment');
  // The credit was voided while open. Later delivery can arrive after both payments.
  await query('SAVEPOINT duplicate');
  await assert.rejects(
    query(
      `INSERT INTO stripe_attempts(id,tenant_id,config_id,resource,metadata,amount_minor,currency)
   VALUES(gen_random_uuid(),$1,$2,$3,$4,10000,'usd')`,
      [tenant, config.id, 'invoice/' + id, { invoiceId: id, channel: 'checkout' }],
    ),
    /collection already reserved/,
  );
  await query('ROLLBACK TO duplicate');
  for (const part of [1, 1, 2, 2]) {
    if (part === 1) {
      await query('SAVEPOINT unverified');
      await assert.rejects(
        query('SELECT settle_hosted_invoice($1,$2,$3,$4,$5)', [
          randomUUID(),
          remote.metadata.operationId,
          'inpay_1',
          'pi_1',
          2500,
        ]),
        /no rows/,
      );
      await query('ROLLBACK TO unverified');
    }
    remote.amount_paid = part === 1 ? 2500 : 10000;
    remote.amount_remaining = remote.total - remote.amount_paid;
    remote.status = part === 1 ? 'open' : 'paid';
    await deliver('invoice_payment.paid', 'inpay_' + part);
    await query('SET LOCAL ROLE portal_runtime');
    const result = (await query('SELECT status FROM invoices WHERE id=$1', [id])).rows[0];
    assert.equal(result.status, part === 1 ? 'DUE' : 'PAID');
    const ledger = (
      await query('SELECT sum(amount) AS amount, count(*) AS n FROM payments WHERE invoice_id=$1', [id])
    ).rows[0];
    assert.equal(Number(ledger.amount), part === 1 ? 25 : 100);
    assert.equal(Number(ledger.n), part);
    await query('SET LOCAL ROLE stripe_runtime');
  }
  allocations.push(
    await stripe.invoicePayments.retrieve('inpay_1'),
    await stripe.invoicePayments.retrieve('inpay_2'),
  );
  await deliver('invoice.paid', remote.id);
  allocations.length = 0;
  await deliver('credit_note.updated', 'cn_' + index);
  await deliver('credit_note.created', 'cn_' + index);
  await deliver('invoice_payment.paid', 'inpay_2');
  assert.deepEqual((await reconcile(store, tenant, 'TEST')).discrepancies, [remote.id]);
  await query('SET LOCAL ROLE portal_runtime');
  const paid = (
    await query(
      'SELECT i.status, sum(p.amount) AS amount, count(*) AS n FROM invoices i JOIN payments p ON p.invoice_id=i.id WHERE i.id=$1 GROUP BY i.status',
      [id],
    )
  ).rows[0];
  assert.equal(paid.status, 'PAID');
  assert.equal(Number(paid.amount), 100);
  assert.equal(Number(paid.n), 2);
  invoice.status = paid.status;
  invoice.payments = (
    await query(
      `SELECT amount, status, provider, provider_payment_id AS "providerPaymentId",
       tenant_id AS "tenantId", invoice_id AS "invoiceId" FROM payments WHERE invoice_id=$1`,
      [id],
    )
  ).rows;
  await query('SET LOCAL ROLE stripe_runtime');
  await deliver('credit_note.voided', 'cn_' + index);
  async function stillHeld(reason) {
    await query('SAVEPOINT failed_check');
    await assert.rejects(resolveReview(), reason);
    assert.deepEqual((await reconcile(store, tenant, 'TEST')).discrepancies, [remote.id]);
    await query('ROLLBACK TO failed_check');
  }
  allocations.push(await stripe.invoicePayments.retrieve('inpay_1'));
  await stillHeld(/ledger/);
  allocations.push(await stripe.invoicePayments.retrieve('inpay_2'));
  refunded = 500;
  await stillHeld(/refunds/);
  refunded = 0;
  disputed = true;
  await stillHeld(/disputes/);
  disputed = false;
  const list = stripe.invoicePayments.list;
  stripe.invoicePayments.list = async function* () {
    yield* allocations;
    await deliver('credit_note.updated', 'cn_' + index);
  };
  await stillHeld(/Review changed/);
  stripe.invoicePayments.list = list;
  assert.deepEqual(await resolveReview(), { state: 'PAID' });
  assert.deepEqual((await reconcile(store, tenant, 'TEST')).discrepancies, []);
  await assert.rejects(api.checkout(invoice));
  const customers = (await query('SELECT customer_id FROM stripe_invoice_customers')).rows;
  assert.equal(customers.length, 1);
  assert.equal(customers[0].customer_id, 'cus_' + index);
  await query('RESET ROLE');
  const audit = await query('SELECT action FROM stripe_audit WHERE tenant_id=$1 AND actor=$2 AND action=$3', [
    tenant,
    actor,
    'invoice-review-resolved:' + id + ':PAID',
  ]);
  assert.equal(audit.rowCount, 1);
  const after = (
    await query('SELECT count(*) AS n, sum(amount) AS total FROM payments WHERE invoice_id=$1', [id])
  ).rows[0];
  assert.equal(Number(after.n), 2);
  assert.equal(Number(after.total), 100);
}
async function main() {
  await db.connect();
  try {
    await query('BEGIN');
    await query('SET LOCAL search_path TO app');
    assert.equal(tenants.length, 2);
    await withStripeEvents(secret, async (send) => {
      for (const [index, tenant] of tenants.entries()) await testFirm(tenant, index, send);
    });
    console.log(
      'Two firms passed invoice retries, isolation, publication, exclusive collection, allocation replay and audited review release.',
    );
  } finally {
    await query('ROLLBACK');
    await db.end();
    console.log('Test rows rolled back.');
  }
}
main().catch((error) => {
  console.error(error.code || error.name, error.message);
  process.exitCode = 1;
});
