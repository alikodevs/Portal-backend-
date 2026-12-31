// Exercise the installed CLI and the actual Connect handler against loopback fixtures only.
const assert = require('node:assert/strict');
const { spawn } = require('node:child_process');
const { randomBytes } = require('node:crypto');
const { once } = require('node:events');
const { createServer } = require('node:http');
const { setTimeout: delay } = require('node:timers/promises');
const { WebSocketServer } = require('ws');
const Stripe = require('stripe');
const { localListener } = require('./stripe-local-listener');
const { connectAvailability } = require('../apps/billing-service/src/payments/stripe-connect');
async function withStripeEvents(secret, run) {
  if (!process.argv.includes('--cli') && require.main !== module) {
    return run((handler, payload, key) =>
      handler.receive('connect', Stripe.webhooks.generateTestHeaderString({ payload, secret: key }), {
        rawBody: Buffer.from(payload),
      }),
    );
  }
  const apiKey = process.env.STRIPE_CONNECT_SECRET_KEY;
  assert.equal(process.env.STRIPE_MODE, 'TEST');
  assert.ok(/^rk_test_/.test(apiKey) && /^whsec_[a-zA-Z0-9]{24,}$/.test(secret), 'Invalid local test fixture');
  process.env.NODE_ENV = 'development';
  process.env.STRIPE_WEBHOOK_ORIGIN = '';
  process.env.STRIPE_CONNECT_WEBHOOK_SECRET = '';
  let pending;
  let socket, child, origin;
  const server = createServer(async (req, res) => {
    if (req.url === '/v1/stripecli/sessions' && req.headers.authorization === 'Bearer ' + apiKey) {
      res.setHeader('Content-Type', 'application/json');
      res.end(
        JSON.stringify({
          websocket_id: 'ws_sample',
          websocket_url: origin.replace('http:', 'ws:') + '/events',
          websocket_authorization: 'fixture',
          websocket_authorized_feature: 'webhooks',
          secret,
        }),
      );
      return;
    }
    if (req.url !== '/webhooks/stripe/connect' || req.method !== 'POST') {
      res.writeHead(404).end();
      return;
    }
    const chunks = [];
    for await (const chunk of req) chunks.push(chunk);
    const rawBody = Buffer.concat(chunks);
    if (!pending || pending.payload !== rawBody.toString('utf8')) {
      res.writeHead(400).end();
      return;
    }
    const request = pending;
    try {
      await request.handler.receive('connect', req.headers['stripe-signature'], { rawBody });
      res.statusCode = 200;
    } catch (error) {
      res.statusCode = error.getStatus?.() || 500;
      request.error = error;
    }
    request.status = res.statusCode;
    res.end();
  });
  const sockets = new WebSocketServer({ server, path: '/events' });
  sockets.on('connection', (connection) => {
    socket = connection;
  });
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  origin = 'http://127.0.0.1:' + server.address().port;
  const listener = localListener((cmd, args, opts) => {
    assert.ok(opts.env.STRIPE_API_KEY === apiKey);
    assert.ok(
      opts.env.USERPROFILE !== process.env.USERPROFILE || !process.env.USERPROFILE,
      'The CLI must use a dedicated sandbox profile',
    );
    const redirect = args.map((arg) => arg.replace('http://127.0.0.1:15600/', origin + '/'));
    assert.ok(redirect.includes(origin + '/webhooks/stripe/connect'));
    Object.assign(opts.env, {
      HTTPS_PROXY: 'http://127.0.0.1:1',
      HTTP_PROXY: 'http://127.0.0.1:1',
      NO_PROXY: '127.0.0.1',
    });
    child = spawn(cmd, [...redirect, '--api-base', origin], opts);
    return child;
  });
  async function waitFor(check, description) {
    for (let i = 0; i < 150; i++) {
      if (check()) return;
      if (child.exitCode !== null || child.signalCode) break;
      await delay(100);
    }
    throw Error(
      'Local Stripe CLI check failed at ' + description + '. Inspect the CLI installation and version.',
    );
  }
  try {
    listener.sync();
    await waitFor(() => socket && connectAvailability().webhookReady, 'listener startup');
    return await run(async (handler, payload, key) => {
      assert.ok(!pending, 'Send one fixture at a time');
      const request = (pending = { handler, payload });
      const { id, type } = JSON.parse(payload);
      const signature = Stripe.webhooks.generateTestHeaderString({ payload, secret: key });
      try {
        socket.send(
          JSON.stringify({
            type: 'webhook_event',
            endpoint: { api_version: null, application: 'ca_sample' },
            webhook_conversation_id: id,
            event_payload: payload,
            http_headers: { 'Stripe-Signature': signature, 'Content-Type': 'application/json' },
          }),
        );
        await waitFor(() => request.status, type);
        if (request.error) throw request.error;
        assert.equal(request.status, 200);
      } finally {
        pending = undefined;
      }
    });
  } finally {
    listener.close();
    for (const connection of sockets.clients) connection.terminate();
    sockets.close();
    server.close();
    server.closeAllConnections();
  }
}

module.exports = { withStripeEvents };
if (require.main === module) {
  const {
    StripeWebhookController,
  } = require('../apps/billing-service/src/payments/stripe-webhook.controller');

  const fixture = () => randomBytes(20).toString('hex');
  const secret = 'whsec_' + fixture();
  const apiKey = 'rk_test_' + fixture();
  Object.assign(process.env, {
    NODE_ENV: 'development',
    STRIPE_MODE: 'TEST',
    STRIPE_TEST_ONLY: 'true',
    STRIPE_CONNECT_SECRET_KEY: apiKey,
    STRIPE_CONNECT_PUBLISHABLE_KEY: 'pk_test_' + fixture(),
    STRIPE_CONNECT_WEBHOOK_SECRET: '',
    STRIPE_WEBHOOK_ORIGIN: '',
    STRIPE_LOCAL_TENANT_IDS: 'abel,cedar',
  });

  const received = [];
  const handler = new StripeWebhookController({
    async route(token) {
      const tenant = ['abel', 'cedar', 'outside'].find((t) => token === 'connect:TEST:acct_' + t);
      return tenant && { tenant_id: tenant, config_id: 'config_' + tenant, mode: 'TEST' };
    },
    async config(tenant) {
      return {
        tenant_id: tenant,
        id: 'config_' + tenant,
        account_id: 'acct_' + tenant,
        connection_type: 'CONNECT',
      };
    },
    async run(tenant, work) {
      await work({ query: async (_sql, params) => received.push([tenant, ...params]) });
    },
  });

  async function main() {
    await withStripeEvents(secret, async (send) => {
      for (const [id, account, type, status] of [
        ['evt_1', 'abel', 'invoice.paid', 200],
        ['evt_2', 'cedar', 'invoice_payment.paid', 200],
        ['evt_3', 'outside', 'invoice.paid', 404],
        ['evt_4', 'abel', 'credit_note.created', 400],
      ]) {
        const payload = JSON.stringify({
          id,
          object: 'event',
          account: 'acct_' + account,
          type,
          livemode: false,
          data: { object: { id: 'obj_' + id, metadata: { tenantId: 'outside' } } },
        });
        const result = send(handler, payload, status === 400 ? 'whsec_invalid' : secret);
        if (status === 200) await result;
        else await assert.rejects(result, (e) => e.getStatus?.() === status);
      }
      assert.deepEqual(received, [
        ['abel', 'abel', 'config_abel', 'evt_1', 'invoice.paid', 'obj_evt_1'],
        ['cedar', 'cedar', 'config_cedar', 'evt_2', 'invoice_payment.paid', 'obj_evt_2'],
      ]);
      console.log(
        'Installed CLI forwarded signed invoice and partial payment fixtures. Invalid signatures and unrelated firms were rejected.',
      );
    });
  }
  main().catch((error) => {
    console.error(error.message);
    process.exitCode = 1;
  });
}
