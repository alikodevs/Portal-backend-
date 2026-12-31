import { StripeService } from './stripe.service';
import { StripeJobs } from './stripe.jobs';

describe('direct payment recovery', () => {
  const config = { id: 'config', tenant_id: 'firm', mode: 'TEST', account_id: 'acct_merchant' };
  const original = { ...config, amount_minor: 10000, currency: 'usd' };
  const env = { ...process.env };
  beforeEach(() => {
    process.env.STRIPE_MODE = 'TEST';
  });
  afterEach(() => {
    process.env = { ...env };
  });

  it('does not retry an unlinked payment after the safe retry window', async () => {
    const stripe = { checkout: { sessions: { create: jest.fn() } }, paymentIntents: { create: jest.fn() } };
    for (const channel of ['checkout', 'intent']) {
      const store = {
        client: async () => ({ config, stripe }),
        run: async () => ({ metadata: { channel }, stale: true, amount_minor: 10000, currency: 'usd' }),
      };
      const service = new StripeService(store as any);
      const metadata = { tenantId: 'firm', invoiceId: 'invoice' };
      const result =
        channel === 'checkout'
          ? service.createCheckoutSession({
              amountCents: 10000,
              description: 'Invoice',
              successUrl: 'https://example.test',
              cancelUrl: 'https://example.test',
              metadata,
            })
          : service.createPaymentIntent(10000, 'usd', metadata);
      await expect(result).rejects.toThrow('existing payment attempt');
    }
    expect(stripe.checkout.sessions.create).not.toHaveBeenCalled();
    expect(stripe.paymentIntents.create).not.toHaveBeenCalled();
  });

  it('rejects ambiguous, partial and wrong-account refunds without creating another refund', async () => {
    const refund = { status: 'succeeded', payment_intent: 'pi_firm', currency: 'usd', amount: 10000 };
    const refunds = { create: jest.fn(), list: jest.fn() };
    const store = { client: jest.fn(), run: jest.fn() };
    const run = () => new StripeService(store as any).refundAppointment('firm', 'pi_firm', 'booking');
    for (const rows of [[], [original, original], [{ ...original, mode: 'LIVE' }]]) {
      store.run.mockResolvedValue({ rows });
      await expect(run()).rejects.toThrow('matching appointment');
    }
    expect(store.client).not.toHaveBeenCalled();
    store.run.mockResolvedValue({ rows: [original] });
    store.client.mockResolvedValue({ config: { ...config, account_id: 'acct_other' }, stripe: { refunds } });
    await expect(run()).rejects.toThrow('Original payment');
    expect(refunds.list).not.toHaveBeenCalled();
    store.client.mockResolvedValue({ config: { ...config, mode: 'LIVE' }, stripe: { refunds } });
    await expect(run()).rejects.toThrow('Original payment');
    expect(refunds.list).not.toHaveBeenCalled();
    store.client.mockResolvedValue({ config, stripe: { refunds } });
    for (const data of [
      [refund, refund],
      [{ ...refund, amount: 100 }],
      [{ ...refund, status: 'failed' }],
      [{ ...refund, payment_intent: 'pi_other' }],
    ]) {
      refunds.list.mockResolvedValue({ data });
      await expect(run()).rejects.toThrow('review');
    }
    expect(refunds.create).not.toHaveBeenCalled();
  });

  it('does not persist another refund under the signed event reference', async () => {
    const run = jest.fn();
    const refunds = { retrieve: async () => ({ id: 're_other', object: 'refund', status: 'succeeded' }) };
    const store = { client: async () => ({ config, stripe: { refunds } }), run };
    const jobs = new StripeJobs(store as any, {} as any, {} as any);
    await expect(
      jobs['process']({
        tenant_id: 'firm',
        mode: 'TEST',
        config_id: 'config',
        object_id: 're_one',
        event_type: 'refund.updated',
      }),
    ).rejects.toThrow('resource');
    expect(run).not.toHaveBeenCalled();
  });

  it.each([
    ['amount', { amount_total: 100 }],
    ['currency', { currency: 'eur' }],
    ['mode', { livemode: true }],
    ['identity', { id: 'cs_other' }],
    ['purpose', { mode: 'subscription' }],
    ['attempt', { metadata: { attemptId: 'other' } }],
  ])('rejects a retrieved session with a mismatched %s before release or confirmation', async (_, change) => {
    const attempt = {
      id: 'one',
      currency: 'usd',
      amount_minor: 10000,
      metadata: { tenantId: 'firm', channel: 'checkout' },
    };
    const session = {
      id: 'cs_firm',
      currency: 'usd',
      amount_total: 10000,
      mode: 'payment',
      livemode: false,
      status: 'expired',
      payment_status: 'unpaid',
      metadata: { attemptId: 'one' },
      ...change,
    };
    const store = {
      client: async () => ({ config, stripe: { checkout: { sessions: { retrieve: async () => session } } } }),
      run: async () => attempt,
    };
    const settlement = { expire: jest.fn(), fulfill: jest.fn() };
    const jobs = new StripeJobs(store as any, {} as any, settlement as any);
    await expect(
      jobs['process']({
        tenant_id: 'firm',
        mode: 'TEST',
        config_id: 'config',
        object_id: 'cs_firm',
        event_type: 'checkout.session.expired',
      }),
    ).rejects.toThrow();
    expect(settlement.expire).not.toHaveBeenCalled();
    expect(settlement.fulfill).not.toHaveBeenCalled();
  });
});
