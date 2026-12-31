/* Local TEST only. Real PostgreSQL and signed webhook handling, simulated Stripe and practice transport.
 * The entire run is rolled back. No credentials from the payment provider are required. */
const assert = require('node:assert/strict');
const { randomBytes, randomUUID } = require('node:crypto');
const { readFileSync } = require('node:fs');
const { parse } = require('dotenv');
const { Client } = require('pg');
const { withStripeEvents } = require('./stripe-cli-sandbox.cjs');
const { FirmConnect } = require('../apps/billing-service/src/payments/stripe-connect');
const {
  StripeSettingsController,
} = require('../apps/billing-service/src/payments/stripe-settings.controller');
const { authenticator } = require('otplib');
const { StripeService } = require('../apps/billing-service/src/payments/stripe.service');
const { StripeJobs } = require('../apps/billing-service/src/payments/stripe.jobs');
const { SettlementService } = require('../apps/billing-service/src/payments/settlement.service');
const { StripeWebhookController } = require('../apps/billing-service/src/payments/stripe-webhook.controller');
const { BookingController } = require('../apps/practice-service/src/intakes/booking.controller');
const local = parse(readFileSync('.secrets/stripe-local.env'));
const db = new Client({
  host: '127.0.0.1',
  port: 56458,
  database: 'serawitlaw_shared',
  user: 'postgres',
  password: local.LOCAL_DB_PASSWORD,
});
const query = (sql, params) => db.query(sql, params);
const firms = [randomUUID(), randomUUID()];
const signingKey = 'whsec_' + randomBytes(32).toString('hex');
Object.assign(process.env, {
  STRIPE_MODE: 'TEST',
  STRIPE_TEST_ONLY: 'true',
  STRIPE_LOCAL_TENANT_IDS: firms.join(','),
  STRIPE_CONNECT_SECRET_KEY: 'rk_test_fixture',
  STRIPE_CONNECT_PUBLISHABLE_KEY: 'pk_test_fixture',
  STRIPE_CONNECT_WEBHOOK_SECRET: signingKey,
  STRIPE_WEBHOOK_ORIGIN: 'https://sandbox.example.test',
  INTERNAL_SERVICE_KEY: randomBytes(32).toString('hex'),
});

const merchants = new Map();
const store = {
  async run(tenant, work) {
    assert.ok(firms.includes(tenant));
    await query("SELECT set_config('app.tenant_id',$1,true)", [tenant]);
    await query('SAVEPOINT merchant_operation');
    try {
      const value = await work(db);
      await query('RELEASE SAVEPOINT merchant_operation');
      return value;
    } catch (error) {
      await query('ROLLBACK TO merchant_operation');
      throw error;
    }
  },
  async route(token) {
    return (await query('SELECT * FROM resolve_stripe_route($1)', [token])).rows[0];
  },
  async config(tenant) {
    return this.run(
      tenant,
      async (c) => (await c.query("SELECT * FROM tenant_stripe_configs WHERE mode='TEST'")).rows[0],
    );
  },
  async client(tenant) {
    const config = await this.config(tenant);
    assert.equal(config.tenant_id, tenant);
    const stripe = merchants.get(config.account_id);
    assert.ok(stripe);
    return { config, stripe };
  },
};
const webhook = new StripeWebhookController(store);
async function deliver(send, account, session, type, eventId = randomUUID(), key = signingKey) {
  const payload = JSON.stringify({
    id: eventId,
    type,
    account,
    livemode: false,
    data: { object: { id: session.id } },
  });
  await send(webhook, payload, key);
  const route = await store.route('connect:TEST:' + account);
  return store.run(
    route.tenant_id,
    async (c) => (await c.query('SELECT * FROM webhook_events WHERE event_id=$1', [eventId])).rows[0],
  );
}

async function runFirm(tenant, index, send) {
  const user = randomUUID(),
    clientId = randomUUID(),
    appointmentId = randomUUID();
  await query('RESET ROLE');
  await query('INSERT INTO tenants(id,name,subdomain) VALUES($1,$2,$3)', [
    tenant,
    'Fixture ' + index,
    tenant,
  ]);
  await query(
    "INSERT INTO clients(id,tenant_id,email,full_name) VALUES($1,$2,'client@example.test','Fixture')",
    [clientId, tenant],
  );
  await query("INSERT INTO profiles(id,tenant_id,email,role) VALUES($1,$2,$3,'FIRM_ADMIN')", [
    user,
    tenant,
    user + '@example.test',
  ]);
  await query('SET LOCAL ROLE stripe_runtime');
  await store.run(tenant, (c) =>
    c.query("INSERT INTO stripe_mfa(tenant_id,user_id,secret_ref,confirmed) VALUES($1,$2,'fixture',true)", [
      tenant,
      user,
    ]),
  );
  const account = 'acct_Sandbox' + index;
  let creations = 0;
  let cardStatus = 'active';
  const platform = {
    v2: {
      core: {
        accounts: {
          create: async () => {
            creations++;
            return { id: account, livemode: false };
          },
          retrieve: async (id) => ({
            id,
            livemode: false,
            identity: { country: 'us' },
            configuration: {
              merchant: {
                capabilities: {
                  card_payments: { status: cardStatus },
                  stripe_balance: { payouts: { status: 'active' } },
                },
              },
            },
          }),
        },
      },
    },
    accountSessions: {
      create: async (input) => ({ account: input.account, livemode: false, client_secret: 'ephemeral' }),
    },
  };
  const paymentSecret = authenticator.generateSecret();
  store.read = () => paymentSecret;
  store.platformClient = () => platform;
  const settings = new StripeSettingsController(store);
  const admin = { user: { id: user, tenant_id: tenant, user_type: 'staff', aal: 'aal2' } };
  const connect = new FirmConnect(store, platform);
  const member = { tenant_id: tenant, user_id: user, email: 'admin@example.test', confirmed: true };
  const session = await settings.session(admin, { code: authenticator.generate(paymentSecret) });
  assert.equal(session.clientSecret, 'ephemeral');
  await settings.session(admin, { grant: session.grant });
  await query('RESET ROLE');
  await query("UPDATE profiles SET role='STAFF' WHERE id=$1", [user]);
  await query('SET LOCAL ROLE stripe_runtime');
  await assert.rejects(settings.session(admin, { grant: session.grant }), /Forbidden/);
  await assert.rejects(connect.session(member, session.grant), /fresh payment code/);
  await assert.rejects(connect.session(member), /payment verification/);
  await query('RESET ROLE');
  await query("UPDATE profiles SET role='FIRM_ADMIN' WHERE id=$1", [user]);
  await query('SET LOCAL ROLE stripe_runtime');
  await assert.rejects(connect.session({ ...member, tenant_id: firms[1 - index] }, session.grant));
  await connect.session(member);
  await assert.rejects(connect.session(member, session.grant));
  assert.equal(creations, 1);

  const sessions = new Map();
  const refunds = [];
  const refundOverrides = new Map();
  const stripe = {
    checkout: {
      sessions: {
        create: async (params, options) => {
          assert.equal(params.line_items[0].price_data.unit_amount, 10000);
          assert.equal(params.payment_intent_data, undefined);
          assert.equal(options.idempotencyKey, params.metadata.attemptId);
          const id = 'cs_' + randomUUID();
          const resource = {
            id,
            mode: 'payment',
            currency: 'usd',
            amount_total: 10000,
            metadata: params.metadata,
            payment_status: 'unpaid',
            status: 'open',
            livemode: false,
            url: 'https://checkout.stripe.com/test',
          };
          sessions.set(id, resource);
          return resource;
        },
        retrieve: async (id) => {
          assert.ok(sessions.has(id));
          return sessions.get(id);
        },
      },
    },
    refunds: {
      retrieve: async (id) => ({
        id,
        object: 'refund',
        payment_intent: checkout.payment_intent,
        amount: 10000,
        currency: 'usd',
        status: 'succeeded',
        ...refundOverrides.get(id),
      }),
      list: async ({ payment_intent }) => ({
        data: refunds.length ? [{ payment_intent, amount: 10000, currency: 'usd', status: 'succeeded' }] : [],
      }),
      create: async (params, options) => {
        refunds.push(options.idempotencyKey);
        return { ...params, amount: 10000, currency: 'usd', status: 'pending' };
      },
    },
  };
  merchants.set(account, stripe);
  const service = new StripeService(store);
  const start = async (id) =>
    service.createCheckoutSession({
      amountCents: 10000,
      description: 'Consultation',
      successUrl: 'https://example.test/return',
      cancelUrl: 'https://example.test/cancel',
      metadata: { tenantId: tenant, appointmentId: id, kind: 'booking', clientId, amountCents: '10000' },
    });
  const capabilityWorker = new StripeJobs(store, {}, {});
  async function changeCardStatus(status) {
    cardStatus = status;
    const row = await deliver(send, account, { id: account }, 'account.updated');
    await capabilityWorker.consume(row);
    assert.equal(
      (await query('SELECT status FROM webhook_events WHERE id=$1', [row.id])).rows[0].status,
      'PROCESSED',
    );
    return (await store.config(tenant)).status;
  }
  assert.equal(await changeCardStatus('restricted'), 'PENDING');
  await assert.rejects(start(appointmentId), /not ready/);
  assert.equal(sessions.size, 0);
  assert.equal((await query('SELECT id FROM stripe_attempts WHERE tenant_id=$1', [tenant])).rowCount, 0);
  assert.equal(await changeCardStatus('active'), 'ACTIVE');
  const opened = await start(appointmentId);
  assert.equal((await start(appointmentId)).sessionId, opened.sessionId);
  assert.equal(sessions.size, 1);
  const checkout = sessions.get(opened.sessionId);
  const events = [];
  const appointment = {
    id: appointmentId,
    tenantId: tenant,
    clientId,
    status: 'REQUESTED',
    consultationFee: 100,
    paymentStatus: 'UNPAID',
    dateTime: new Date(),
    consultationType: 'PHONE',
  };
  const expiring = { ...appointment, id: randomUUID() };
  const appointments = new Map([appointment, expiring].map((item) => [item.id, item]));
  const practice = new BookingController({
    $transaction: async (fn) =>
      fn({
        $queryRaw: async () => [],
        appointment: {
          findFirst: async ({ where }) => {
            assert.equal(where.tenantId, tenant);
            return appointments.get(where.id);
          },
          update: async ({ where, data }) => Object.assign(appointments.get(where.id), data),
        },
        outboxEvent: { create: async ({ data }) => events.push(data) },
      }),
  });
  const settlement = new SettlementService({}, service);
  let interrupt = true;
  settlement.practice = async (action, body) => {
    assert.equal(action, 'settle');
    if (interrupt) {
      interrupt = false;
      throw Error('simulated interruption after ledger commit');
    }
    return practice.settle(process.env.INTERNAL_SERVICE_KEY, body);
  };
  const worker = new StripeJobs(store, {}, settlement);
  const consume = async (row) => {
    await worker.consume({ id: row.id, tenant_id: row.tenant_id });
    return (await query('SELECT status FROM webhook_events WHERE id=$1', [row.id])).rows[0].status;
  };
  const completed = 'checkout.session.completed';
  const eventId = randomUUID();
  await assert.rejects(deliver(send, account, checkout, completed, eventId, 'whsec_bad'), /signature/);
  const initial = await deliver(send, account, checkout, completed, eventId);
  assert.equal((await deliver(send, account, checkout, completed, eventId)).id, initial.id);
  assert.equal(await consume(initial), 'PROCESSED');
  assert.equal((await service.sessionStatus(tenant, checkout.id)).payment_status, 'unpaid');
  assert.equal(events.length, 0);
  Object.assign(checkout, {
    status: 'complete',
    payment_status: 'paid',
    payment_intent: 'pi_' + randomBytes(12).toString('hex'),
  });
  const delayed = await deliver(send, account, checkout, 'checkout.session.async_payment_succeeded');
  assert.equal(await consume(delayed), 'RETRY_PENDING');
  assert.equal(
    (await query('SELECT status FROM stripe_attempts WHERE session_id=$1', [checkout.id])).rows[0].status,
    'SETTLED',
  );
  assert.equal(appointment.status, 'REQUESTED');
  assert.equal(await consume(delayed), 'PROCESSED');
  assert.equal(await consume(await deliver(send, account, checkout, completed)), 'PROCESSED');
  assert.equal(events.length, 1);
  assert.equal(appointment.status, 'CONFIRMED');
  assert.equal((await service.sessionStatus(tenant, checkout.id)).payment_status, 'paid');
  const unpaid = sessions.get((await start(expiring.id)).sessionId);
  unpaid.status = 'expired';
  unpaid.url = null;
  // 03: a retry before the expiry webhook must never return a dead Checkout link.
  await assert.rejects(start(expiring.id), /checkout.*unavailable/i);
  assert.equal(await consume(await deliver(send, account, unpaid, 'checkout.session.expired')), 'PROCESSED');
  assert.equal(expiring.status, 'CANCELLED');
  assert.equal(expiring.paymentStatus, 'UNPAID');
  assert.equal(events.length, 1);
  assert.equal((await service.sessionStatus(tenant, unpaid.id)).status, 'FAILED');
  await assert.rejects(service.refundAppointment(firms[1 - index], checkout.payment_intent, appointmentId));
  await assert.rejects(service.refundAppointment(tenant, checkout.payment_intent, randomUUID()));
  assert.equal(refunds.length, 0);
  assert.equal(
    (await service.refundAppointment(tenant, checkout.payment_intent, appointmentId)).status,
    'pending',
  );
  assert.equal(
    (await service.refundAppointment(tenant, checkout.payment_intent, appointmentId)).status,
    'succeeded',
  );
  assert.deepEqual(refunds, ['refund-' + appointmentId]);
  await query('SET LOCAL ROLE portal_runtime');
  await query(
    `INSERT INTO appointments(id,tenant_id,client_id,invoice_id,payment_id,application_type,
      appointment_type,date_time,consultation_fee,status,payment_status)
     SELECT $1,$2,$3,invoice_id,id,'NOT_SURE','CONSULT',now()+interval '2 days',100,'CANCELLED','REFUND_PENDING'
     FROM payments WHERE tenant_id=$2 AND id=$4`,
    [appointmentId, tenant, clientId, appointment.paymentId],
  );
  await query('SET LOCAL ROLE stripe_runtime');
  async function checkRefundState(payment, appointmentStatus) {
    await query('SET LOCAL ROLE portal_runtime');
    const result = await query(
      `SELECT p.status AS payment, a.status, a.payment_status FROM appointments a
       JOIN payments p ON p.id=a.payment_id AND p.tenant_id=a.tenant_id
       WHERE a.tenant_id=$1 AND a.id=$2`,
      [tenant, appointmentId],
    );
    assert.deepEqual(result.rows, [{ payment, status: 'CANCELLED', payment_status: appointmentStatus }]);
    await query('SET LOCAL ROLE stripe_runtime');
  }
  for (const invalid of [{ amount: 5000 }, { currency: 'eur' }, { payment_intent: 'pi_other' }, { status: 'pending' }, { status: 'failed' }]) {
    const id = 're_' + randomUUID();
    refundOverrides.set(id, invalid);
    assert.equal(await consume(await deliver(send, account, { id }, 'refund.updated')), 'PROCESSED');
    await checkRefundState('SUCCESS', 'REFUND_PENDING');
  }
  const refundId = 're_' + index;
  for (const type of ['refund.updated', 'refund.created']) {
    assert.equal(await consume(await deliver(send, account, { id: refundId }, type)), 'PROCESSED');
    await checkRefundState('REFUNDED', 'REFUNDED');
  }
  const refundHistory = await query(
    "SELECT status, amount_minor, currency FROM stripe_resources WHERE tenant_id=$1 AND kind='refund' AND object_id=$2",
    [tenant, refundId],
  );
  assert.deepEqual(refundHistory.rows, [{ status: 'succeeded', amount_minor: '10000', currency: 'usd' }]);
  await query('SET LOCAL ROLE portal_runtime');
  const ledger = await query('SELECT id,amount FROM payments WHERE tenant_id=$1', [tenant]);
  assert.equal(ledger.rowCount, 1);
  assert.equal(ledger.rows[0].id, appointment.paymentId);
  assert.equal(Number(ledger.rows[0].amount), 100);
  assert.equal((await query('SELECT * FROM billing_outbox_events WHERE tenant_id=$1', [tenant])).rowCount, 1);
  console.log(
    'Firm',
    index + 1,
    'verified renewal, delayed payment, recovery, replay, expiry and refund routing.',
  );
}

async function main() {
  await db.connect();
  try {
    await query('BEGIN');
    await query('SET LOCAL search_path=app');
    await withStripeEvents(signingKey, async (send) => {
      for (const [index, tenant] of firms.entries()) await runFirm(tenant, index, send);
    });
    assert.equal(merchants.size, 2);
  } finally {
    await query('ROLLBACK');
    await db.end();
    console.log('Local Connect test rows rolled back.');
  }
}
main().catch((error) => {
  console.error(error.code || error.name, error.message);
  process.exitCode = 1;
});
