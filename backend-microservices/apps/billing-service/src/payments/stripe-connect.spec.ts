import Stripe from 'stripe';
import { Logger } from '@nestjs/common';
import { FirmConnect, connectAvailability, connectClient } from './stripe-connect';
import { Config, StripeStore } from './stripe-store';
import { StripeWebhookController } from './stripe-webhook.controller';
import { StripeService } from './stripe.service';
import { StripeSettingsController } from './stripe-settings.controller';

const original = { ...process.env };
const secret = 'whsec_unit_connect';
const config = (tenant: string) =>
  ({
    tenant_id: tenant,
    id: 'config-' + tenant,
    account_id: 'acct_' + tenant,
    status: 'ACTIVE',
    mode: 'TEST',
    connection_type: 'CONNECT',
    version: 1,
  }) as Config;
const member = { tenant_id: 'Abel', user_id: 'admin', confirmed: true, email: 'admin@example.test' };
const account = {
  id: 'acct_Abel',
  livemode: false,
  identity: { country: 'US' },
  configuration: {
    merchant: {
      capabilities: {
        card_payments: { status: 'active' },
        stripe_balance: { payouts: { status: 'pending' } },
      },
    },
  },
};

describe('firm Stripe Connect sandbox', () => {
  const query = jest.fn();
  const store = {
    platformClient: () => connectClient(),
    run: jest.fn((_tenant, fn) => fn({ query })),
    config: jest.fn(),
    route: jest.fn(),
  };
  const accounts = { create: jest.fn(), retrieve: jest.fn() };
  const sessions = { create: jest.fn() };
  const accountLinks = { create: jest.fn() };
  const connect = new FirmConnect(
    store as any,
    { v2: { core: { accounts, accountLinks } }, accountSessions: sessions } as any,
  );
  beforeEach(() => {
    jest.clearAllMocks();
    Object.assign(process.env, {
      STRIPE_MODE: 'TEST',
      STRIPE_CONNECT_SECRET_KEY: 'sk_test_example',
      STRIPE_CONNECT_PUBLISHABLE_KEY: 'pk_test_example',
      STRIPE_WEBHOOK_ORIGIN: 'https://sandbox.example.com',
      STRIPE_CONNECT_WEBHOOK_SECRET: secret,
      STRIPE_LOCAL_TENANT_IDS: 'Abel,Cedar',
    });
    query.mockResolvedValue({ rows: [], rowCount: 1 });
    store.config.mockResolvedValue(config('Abel'));
    store.route.mockResolvedValue({ mode: 'TEST', tenant_id: 'Abel', config_id: 'config-Abel' });
    accounts.create.mockResolvedValue(account);
    accounts.retrieve.mockResolvedValue(account);
    sessions.create.mockResolvedValue({ account: account.id, livemode: false, client_secret: 'ephemeral' });
  });
  afterEach(() => {
    process.env = { ...original };
    jest.restoreAllMocks();
  });

  it.each([
    { configurations: ['customer', 'merchant'] },
    { configurations: ['merchant'] },
  ])('matches all applied configurations for hosted onboarding: $configurations', async ({ configurations }) => {
    process.env.FRONTEND_URL = 'https://portal.example.test';
    store.config.mockResolvedValue({ ...config('Abel'), status: 'PENDING' });
    accounts.retrieve.mockResolvedValue({ ...account, applied_configurations: configurations, metadata: { tenantId: 'Abel' } });
    const url = 'https://accounts.stripe.com/r/example#private';
    accountLinks.create.mockResolvedValue({ account: account.id, livemode: false, url });
    await expect(connect.hostedOnboarding('Abel')).resolves.toEqual({ url });
    expect(accounts.create).not.toHaveBeenCalled();
    expect(accountLinks.create).toHaveBeenCalledWith({
      account: account.id,
      use_case: { type: 'account_onboarding', account_onboarding: {
        configurations,
        return_url: 'https://portal.example.test/app/settings?tab=integrations&stripeOnboarding=return',
        refresh_url: 'https://portal.example.test/app/settings?tab=integrations&stripeOnboarding=expired',
      } },
    });
    await expect(connect.hostedOnboarding('Cedar')).rejects.toThrow();
    accounts.retrieve.mockResolvedValueOnce({ ...account, metadata: { tenantId: 'Cedar' } });
    await expect(connect.hostedOnboarding('Abel')).rejects.toThrow();
    accounts.retrieve.mockResolvedValueOnce({ ...account, metadata: { tenantId: 'Abel' }, applied_configurations: ['customer'] });
    await expect(connect.hostedOnboarding('Abel')).rejects.toThrow('merchant');
    expect(accountLinks.create).toHaveBeenCalledTimes(1);
    for (const override of [{ account: 'acct_Cedar' }, { livemode: true }, { url: 'https://connect.stripe.com.example.org/' }]) {
      accountLinks.create.mockResolvedValueOnce({ account: account.id, livemode: false, url, ...override });
      await expect(connect.hostedOnboarding('Abel')).rejects.toThrow();
    }
  });

  it('requires a signed-in staff administrator and a fresh payment factor before hosted onboarding', async () => {
    const controller = new StripeSettingsController(store as any);
    const user = { id: 'admin', tenant_id: 'Abel', user_type: 'staff', aal: 'aal2' };
    query.mockResolvedValue({ rows: [member] });
    await expect(controller.hosted({ user: { ...user, aal: 'aal1' } }, { code: '123456' })).rejects.toThrow();
    await expect(controller.hosted({ user }, {})).rejects.toThrow('fresh authenticator');
    expect(store.config).not.toHaveBeenCalled();
    expect(accountLinks.create).not.toHaveBeenCalled();
  });

  it('creates one merchant, resumes it and requests only approved components', async () => {
    const result = await connect.session(member);
    expect(result.clientSecret).toBe('ephemeral');
    expect(query).toHaveBeenCalledWith(expect.stringContaining('INSERT INTO stripe_routes'), [
      'connect:TEST:acct_Abel',
      'Abel',
      expect.any(String),
    ]);
    expect(accounts.create).toHaveBeenCalledWith(
      expect.objectContaining({
        dashboard: 'full',
        identity: { country: 'us' },
        contact_email: member.email,
      }),
      { idempotencyKey: 'firm-connect-test-Abel' },
    );
    query.mockResolvedValueOnce({}).mockResolvedValueOnce({ rows: [config('Abel')] });
    await connect.session(member);
    expect(accounts.create).toHaveBeenCalledTimes(1);
    expect(sessions.create).toHaveBeenCalledWith({
      account: account.id,
      components: {
        account_onboarding: { enabled: true },
        notification_banner: { enabled: true },
        account_management: { enabled: true },
      },
    });
    expect(JSON.stringify(query.mock.calls)).not.toContain('ephemeral');
    expect(JSON.stringify(query.mock.calls)).not.toContain(result.grant);
  });

  it('refuses a new Account Session if payment enrollment was revoked while provisioning', async () => {
    query
      .mockResolvedValueOnce({})
      .mockResolvedValueOnce({ rows: [config('Abel')] })
      .mockResolvedValueOnce({ rowCount: 0 });
    await expect(connect.session(member)).rejects.toThrow('payment verification');
    expect(sessions.create).not.toHaveBeenCalled();
  });

  it('logs only the operation, safe Stripe fields and trace on account session failure', async () => {
    const warn = jest.spyOn(Logger.prototype, 'warn').mockImplementation(() => {});
    sessions.create.mockRejectedValueOnce({
      type: 'StripeInvalidRequestError', requestId: 'req_123', statusCode: 400,
      code: 'parameter_missing',
      message: 'private error', raw: { client_secret: 'hidden' },
    });
    await expect(connect.session(member)).rejects.toThrow('Could not verify');
    expect(warn.mock.calls[0][0]).toEqual({
      tenant: 'Abel', trace: expect.any(String), stage: 'session.create_failed',
      type: 'StripeInvalidRequestError', requestId: 'req_123', httpStatus: 400,
      code: 'parameter_missing',
    });
    expect(JSON.stringify(warn.mock.calls)).not.toMatch(/private error|hidden|example.test|fixture/);
  });

  it('accepts only bounded browser load diagnostics from a verified firm admin', async () => {
    const controller = new StripeSettingsController(store as any);
    const user = { id: 'admin', tenant_id: 'Abel', user_type: 'staff', aal: 'aal2' };
    const trace = '10000000-0000-4000-8000-000000000001';
    const event = { trace, component: 'account-onboarding', type: 'authentication_error', message: 'private' };
    const log = jest.spyOn(Logger.prototype, 'log').mockImplementation(() => {});
    query.mockResolvedValue({ rows: [member] });
    await expect(controller.loadError({ user }, event)).resolves.toEqual({ received: true });
    expect(log.mock.calls[0][0]).toEqual({ tenant: 'Abel', trace, stage: 'browser.account-onboarding.authentication_error' });
    for (const invalid of [{ trace: 'private' }, { type: 'private' }, { component: 'private' }]) {
      await expect(controller.loadError({ user }, { ...event, ...invalid })).rejects.toThrow('Invalid Connect diagnostic');
    }
    await expect(controller.loadError({ user: { ...user, aal: 'aal1' } }, event)).rejects.toThrow();
    expect(log).toHaveBeenCalledTimes(1);
    expect(query.mock.calls.every(([sql]) => sql.trim().startsWith('SELECT'))).toBe(true);
    expect(sessions.create).not.toHaveBeenCalled();
  });

  it('rejects expired grants, missing payment verification, existing legacy accounts and LIVE keys', async () => {
    await expect(connect.session(member, 'a'.repeat(64))).rejects.toThrow('fresh payment code');
    await expect(connect.session({ ...member, confirmed: false })).rejects.toThrow();
    query.mockResolvedValueOnce({}).mockResolvedValueOnce({ rows: [{ connection_type: 'KEY' }] });
    await expect(connect.session(member)).rejects.toThrow('already has');
    process.env.STRIPE_CONNECT_SECRET_KEY = 'sk_live_example';
    expect(connectAvailability().available).toBe(false);
    expect(() => new FirmConnect(store as any)).toThrow();
    expect(accounts.create).not.toHaveBeenCalled();
    expect(sessions.create).not.toHaveBeenCalled();
  });

  it('enforces staff AAL2, membership and fresh MFA before issuing a session', async () => {
    const controller = new StripeSettingsController(store as any);
    const user = { id: 'admin', tenant_id: 'Abel', user_type: 'staff', aal: 'aal2' };
    for (const change of [{ aal: 'aal1' }, { user_type: 'client' }, {}])
      await expect(
        controller.session({ user: { ...user, ...change } }, { grant: 'a'.repeat(64) }),
      ).rejects.toThrow();
    query.mockResolvedValue({ rows: [member] });
    await expect(controller.session({ user }, {})).rejects.toThrow('fresh authenticator');
    expect(store.run.mock.calls.every(([tenant]) => tenant === 'Abel')).toBe(true);
  });

  it('checks capabilities separately and fails closed without verified identity or event configuration', async () => {
    await expect(connect.refresh(config('Abel'))).resolves.toMatchObject({
      status: 'ACTIVE',
      payouts: 'pending',
    });
    await expect(connect.refresh(config('Cedar'))).rejects.toThrow();
    accounts.retrieve.mockResolvedValueOnce({ ...account, configuration: {} });
    await expect(connect.refresh(config('Abel'))).resolves.toMatchObject({ status: 'PENDING' });
    delete process.env.STRIPE_CONNECT_WEBHOOK_SECRET;
    await expect(connect.refresh(config('Abel'))).resolves.toMatchObject({ status: 'PENDING' });
  });

  it('groups requirements by responsibility without returning identity fields or private references', async () => {
    const item = {
      awaiting_action_from: 'user', minimum_deadline: { status: 'past_due' },
      description: 'person.address.line1', reference: { type: 'person', resource: 'private-person' },
    };
    accounts.retrieve.mockResolvedValueOnce({
      ...account,
      requirements: { entries: [
        item, { ...item, description: 'person.address.city' },
        { ...item, description: 'person.phone', minimum_deadline: { status: 'currently_due' } },
        { ...item, awaiting_action_from: 'stripe' },
        { ...item, minimum_deadline: { status: 'eventually_due' } },
        { ...item, description: 'private unknown', reference: { inquiry: 'private-inquiry' } },
      ] },
    });
    const result = await connect.refresh(config('Abel'));
    expect(result).toMatchObject({
      version: 2,
      checklist: {
        due: 4, overdue: 3, reviewing: 1, later: 1,
        categories: { address: 2, contact: 1, other: 1 },
      },
    });
    expect(JSON.stringify(result)).not.toMatch(/private|person\./);
  });

  it('distinguishes an empty checklist from unavailable Stripe requirements', async () => {
    expect((await connect.refresh(config('Abel'))).checklist).toBeNull();
    accounts.retrieve.mockResolvedValueOnce({ ...account, requirements: { entries: [] } });
    expect((await connect.refresh(config('Abel'))).checklist).toEqual({
      due: 0, overdue: 0, reviewing: 0, later: 0, categories: {},
    });
  });

  it('binds the SDK to the server-selected merchant on every request, with no application fee', async () => {
    const db = new StripeStore();
    jest.spyOn(db, 'config').mockImplementation(async (tenant) => config(tenant));
    const service = new StripeService(db);
    jest
      .spyOn(FirmConnect.prototype, 'refresh')
      .mockResolvedValue({ status: 'ACTIVE', card: 'active', payouts: 'active', requirements: null });
    for (const tenant of ['Abel', 'Cedar']) {
      const client = await db.client(tenant);
      expect((client.stripe as any).getApiField('stripeAccount')).toBe('acct_' + tenant);
      const create = jest
        .spyOn(client.stripe.checkout.sessions, 'create')
        .mockResolvedValue({ id: 'cs_test', status: 'open', url: 'https://checkout.stripe.com/test' } as any);
      jest.spyOn(db, 'client').mockResolvedValue(client);
      jest.spyOn(db, 'run').mockResolvedValue({
        id: 'attempt',
        rowCount: 1,
        metadata: { channel: 'checkout' },
        amount_minor: 10000,
        currency: 'usd',
      });
      await service.createCheckoutSession({
        amountCents: 10000,
        metadata: { tenantId: tenant, invoiceId: 'inv' },
        description: 'Consultation',
        successUrl: 'https://example.test',
        cancelUrl: 'https://example.test',
      });
      expect(create.mock.calls[0][0]).not.toHaveProperty('payment_intent_data');
      expect(create.mock.calls[0][0]?.line_items?.[0].price_data?.unit_amount).toBe(10000);
      (db.client as jest.Mock).mockRestore();
    }
    await db.onModuleDestroy();
  });

  it('routes verified events only by the signed account and rejects other modes, secrets and firms', async () => {
    const controller = new StripeWebhookController(store as any);
    function send(accountId = account.id, livemode = false, signingKey = secret) {
      const payload = JSON.stringify({
        account: accountId,
        livemode,
        id: 'evt_1',
        type: 'checkout.session.completed',
        data: { object: { id: 'cs_one', metadata: { tenantId: 'Cedar' } } },
      });
      return controller.receive(
        'connect',
        Stripe.webhooks.generateTestHeaderString({ payload, secret: signingKey }),
        { rawBody: Buffer.from(payload) },
      );
    }
    await expect(send(account.id, true)).rejects.toThrow();
    await expect(send(account.id, false, 'whsec_wrong')).rejects.toThrow();
    await expect(send('')).rejects.toThrow();
    expect(store.route).not.toHaveBeenCalled();
    await expect(send('acct_Cedar')).rejects.toThrow();
    expect(store.run).not.toHaveBeenCalled();
    await expect(send()).resolves.toEqual({ received: true });
    expect(store.route).toHaveBeenCalledWith('connect:TEST:acct_Abel');
    expect(query).toHaveBeenCalledWith(expect.stringContaining('ON CONFLICT'), [
      'Abel',
      'config-Abel',
      'evt_1',
      'checkout.session.completed',
      'cs_one',
    ]);
  });
});
