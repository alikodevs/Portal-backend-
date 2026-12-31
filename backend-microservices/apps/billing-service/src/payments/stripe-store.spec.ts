import { StripeStore, mode } from './stripe-store';
import { StripeService } from './stripe.service';
import { StripeJobs } from './stripe.jobs';
import { StripeWebhookController } from './stripe-webhook.controller';
import Stripe from 'stripe';

function mockRun(query: jest.Mock) {
  return <T>(_tenant: string, work: (db: { query: jest.Mock }) => Promise<T>) => work({ query });
}

describe('merchant routing and reliability', () => {
  const env = { ...process.env };
  afterEach(() => {
    process.env = { ...env };
    jest.restoreAllMocks();
  });

  it('builds separate SDK clients for two tenants, two modes and rotated references', async () => {
    const store = new StripeStore();
    let version = 1;
    jest
      .spyOn(store, 'config')
      .mockImplementation(
        async (tenant, mode) =>
          ({ id: 'config', status: 'ACTIVE', key_ref: tenant + '/' + mode + '/' + version }) as any,
      );
    const secret = jest.spyOn(store, 'read').mockReturnValue('rk_test_local');
    const a = await store.client('a', 'TEST');
    const b = await store.client('b', 'TEST');
    await store.client('a', 'LIVE');
    version++;
    const next = await store.client('a', 'TEST');
    expect(a.stripe).not.toBe(b.stripe);
    expect(a.stripe).not.toBe(next.stripe);
    expect(secret.mock.calls.map((call) => call[2])).toEqual([
      'a/TEST/1',
      'b/TEST/1',
      'a/LIVE/1',
      'a/TEST/2',
    ]);
    await store.onModuleDestroy();
  });

  it('fails closed for an unknown environment', () => {
    process.env.STRIPE_MODE = 'bad';
    expect(mode).toThrow();
  });

  it('never uses a platform key when a merchant is disconnected', async () => {
    process.env.STRIPE_SECRET_KEY = 'sk_test_fake';
    const store = new StripeStore();
    jest.spyOn(store, 'config').mockResolvedValue(undefined);
    const read = jest.spyOn(store, 'read');
    await expect(store.client('a')).rejects.toThrow('unavailable');
    expect(read).not.toHaveBeenCalled();
    await store.onModuleDestroy();
  });

  it('only reads local checkout state after a browser redirect', async () => {
    const query = jest.fn().mockResolvedValue({ rows: [{ status: 'OPEN', result: null }] });
    const store = { config: async () => ({ id: 'a' }), run: mockRun(query) };
    const status = await new StripeService(store as any).sessionStatus('a', 'cs_1');
    expect(status.payment_status).toBe('unpaid');
    expect(query).toHaveBeenCalledWith(expect.stringMatching(/^SELECT/), ['cs_1', 'a']);
  });

  it('keeps platform events out of firm settlement', async () => {
    const token = 'a'.repeat(64),
      secret = 'whsec_local';
    process.env.STRIPE_PLATFORM_TOKEN = token;
    process.env.STRIPE_PLATFORM_WEBHOOK_SECRET = secret;
    process.env.STRIPE_PLATFORM_MODE = 'TEST';
    const store = { acceptPlatform: jest.fn(), route: jest.fn() };
    const payload = JSON.stringify({
      id: 'evt_1',
      livemode: false,
      type: 'invoice.paid',
      data: { object: { id: 'in_1' } },
    });
    const signature = Stripe.webhooks.generateTestHeaderString({ payload, secret });
    await new StripeWebhookController(store as any).receive(token, signature, {
      rawBody: Buffer.from(payload),
    });
    expect(store.acceptPlatform).toHaveBeenCalledWith('evt_1', false);
    expect(store.route).not.toHaveBeenCalled();
  });

  it.each([
    [1, 'RETRY_PENDING'],
    [8, 'DEAD_LETTER'],
  ])('handles a failed worker attempt %s', async (attempts, status) => {
    const query = jest.fn(async (sql: string) =>
      sql.includes('RETURNING w.') ? { rowCount: 1, rows: [{ attempts }] } : { rowCount: 1, rows: [] },
    );
    const store = {
      run: mockRun(query),
      client: jest.fn().mockRejectedValue(new Error('unavailable')),
    };
    await new StripeJobs(store as any, {} as any, {} as any).consume({ id: 'event', tenant_id: 'tenant' });
    expect(query).toHaveBeenCalledWith(expect.stringContaining('last_error'), ['event', status, attempts]);
  });
});
