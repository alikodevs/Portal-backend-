import { subscriptionCheckout } from './subscription-checkout';
import { WebhookController } from './webhook.controller';

const input = {
  email: 'finance@example.test',
  name: 'Firm',
  priceId: 'price_one',
  successUrl: 'https://example.test/success',
  cancelUrl: 'https://example.test/cancel',
  metadata: { firmId: 'firm', planId: 'plan' },
};
const original = { ...process.env };
function setup() {
  let operation: any;
  let customer: string | null = null;
  const db: any = {
    $transaction: async (fn: any) => fn(db),
    $queryRaw: async (query: TemplateStringsArray, ...args: string[]) => {
      if (query.join('').includes('FOR UPDATE')) return [{ stripe_customer_id: customer }];
      operation ??= { id: 'abc12345', mode: 'test', fingerprint: args[2] };
      return [{ ...operation }];
    },
    platformSubscription: { count: jest.fn().mockResolvedValue(0) },
    platformFirm: {
      updateMany: async ({ data }: any) => {
        customer = data.stripeCustomerId;
        return { count: 1 };
      },
    },
    $executeRaw: async (_query: unknown, session: string) => {
      operation.session_id = session;
      return 1;
    },
  };
  const session = {
    id: 'cs_subscription',
    livemode: false,
    mode: 'subscription',
    status: 'open',
    customer: 'cus_1',
    metadata: { ...input.metadata, operationId: 'abc12345' },
    url: 'https://example.test/checkout',
  };
  const stripe: any = {
    customers: { create: jest.fn().mockResolvedValue({ id: 'cus_1' }) },
    checkout: {
      sessions: {
        create: jest.fn().mockResolvedValue(session),
        retrieve: jest.fn().mockResolvedValue(session),
      },
    },
  };
  return {
    db,
    stripe,
    session,
    run: (params = input) => subscriptionCheckout(db, stripe, params),
    expire: () => {
      operation.stale = true;
    },
  };
}
describe('platform subscription operations', () => {
  beforeEach(() =>
    Object.assign(process.env, {
      STRIPE_SECRET_KEY: 'sk_test_' + 'a'.repeat(24),
      STRIPE_PLATFORM_MODE: 'TEST',
      STRIPE_PLATFORM_TOKEN: 'a'.repeat(64),
      STRIPE_PLATFORM_WEBHOOK_SECRET: 'whsec_' + 'b'.repeat(22),
    }),
  );
  afterEach(() => {
    process.env = { ...original };
  });
  it('uses one operation for parallel requests and reuses the stored session', async () => {
    const { run, stripe } = setup();
    const [one, two] = await Promise.all([run(), run()]);
    expect(one).toEqual(two);
    for (const fn of [stripe.customers.create, stripe.checkout.sessions.create]) {
      expect(new Set(fn.mock.calls.map((call: any) => call[1].idempotencyKey)).size).toBe(1);
    }
    stripe.checkout.sessions.create.mockClear();
    await expect(run()).resolves.toEqual(one);
    await expect(run({ ...input, priceId: 'price_two' })).rejects.toThrow('different');
    expect(stripe.checkout.sessions.create).not.toHaveBeenCalled();
  });
  it.each([
    { id: 'cs_other' },
    { livemode: true },
    { metadata: { ...input.metadata, firmId: 'other', operationId: 'abc12345' } },
    { metadata: { ...input.metadata, planId: 'other', operationId: 'abc12345' } },
  ])('05 - refuses a subscription retry with mismatched session ownership %j', async (change) => {
    const { run, session } = setup();
    await run();
    Object.assign(session, change);
    await expect(run()).rejects.toThrow('Checkout ownership mismatch');
  });
  it('retries ambiguous timeouts with the same keys and stops when the key could expire', async () => {
    const { run, stripe, expire } = setup();
    stripe.customers.create.mockRejectedValueOnce(new Error('offline'));
    await expect(run()).rejects.toThrow('offline');
    stripe.checkout.sessions.create.mockRejectedValueOnce(new Error('timeout'));
    await expect(run()).rejects.toThrow('timeout');
    expect(stripe.customers.create.mock.calls[0][1]).toEqual(stripe.customers.create.mock.calls[1][1]);
    expire();
    await expect(run()).rejects.toThrow('Review');
    expect(stripe.checkout.sessions.create).toHaveBeenCalledTimes(1);
  });
  it('rejects active subscriptions, mismatched modes and unsigned setup', async () => {
    const { run, db, stripe } = setup();
    db.platformSubscription.count.mockResolvedValue(1);
    await expect(run()).rejects.toThrow('already');
    process.env.STRIPE_PLATFORM_MODE = 'LIVE';
    await expect(run()).rejects.toThrow('matching');
    process.env.STRIPE_PLATFORM_MODE = 'TEST';
    delete process.env.STRIPE_PLATFORM_WEBHOOK_SECRET;
    await expect(run()).rejects.toThrow('webhook');
    expect(stripe.customers.create).not.toHaveBeenCalled();
  });
  it('does not grant subscriptions for connected events or standalone payments', async () => {
    const db = { processedEvent: { findUnique: jest.fn() } };
    const worker = new WebhookController(db as any, {} as any, {} as any, {} as any);
    const event = {
      id: 'evt',
      type: 'invoice.paid',
      data: { object: { customer: 'cus_1', amount_paid: 1234 } },
    };
    await expect(worker.apply({ ...event, account: 'acct_other' } as any)).rejects.toThrow('Connected');
    await expect(worker.apply(event as any)).resolves.toMatchObject({ ignored: true });
  });
});
