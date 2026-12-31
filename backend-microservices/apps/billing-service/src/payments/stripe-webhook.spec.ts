import Stripe from 'stripe';
import { StripeWebhookController } from './stripe-webhook.controller';

describe('tenant webhook ingress', () => {
  const token = 'f'.repeat(64);
  const secret = 'whsec_unit_a';
  const payload = JSON.stringify({
    id: 'evt',
    type: 'invoice.paid',
    livemode: false,
    data: { object: { id: 'in_1', metadata: { tenantId: 'B' } } },
  });
  const rawBody = Buffer.from(payload);
  const sign = (key = secret, timestamp = Math.floor(Date.now() / 1000)) =>
    Stripe.webhooks.generateTestHeaderString({ payload, secret: key, timestamp });
  const query = jest.fn();
  const store = { route: jest.fn(), read: jest.fn(), run: jest.fn() };
  const controller = new StripeWebhookController(store as any);
  beforeEach(() => {
    jest.clearAllMocks();
    store.route.mockResolvedValue({ tenant_id: 'A', config_id: 'own', secret_ref: 'ref', mode: 'TEST' });
    store.read.mockReturnValue(secret);
    store.run.mockImplementation((tenant, fn) => fn({ query }));
  });
  it('persists only the verified routing context and object reference', async () => {
    await expect(controller.receive(token, sign(), { rawBody })).resolves.toEqual({ received: true });
    expect(store.read).toHaveBeenCalledWith('A', 'TEST/webhook/' + token, 'ref');
    expect(query).toHaveBeenCalledWith(expect.stringContaining('ON CONFLICT'), [
      'A',
      'own',
      'evt',
      'invoice.paid',
      'in_1',
    ]);
  });
  it('rejects cross-account, expired, missing and mutated signatures', async () => {
    for (const sig of [sign('whsec_other'), sign(secret, 1000), ''])
      await expect(controller.receive(token, sig, { rawBody })).rejects.toThrow();
    await expect(
      controller.receive(token, sign(), { rawBody: Buffer.from(payload + ' ') }),
    ).rejects.toThrow();
    expect(store.run).not.toHaveBeenCalled();
  });
  it('rejects unknown tokens without loading secrets', async () => {
    store.route.mockResolvedValueOnce(undefined);
    await expect(controller.receive(token, sign(), { rawBody })).rejects.toThrow();
    expect(store.read).not.toHaveBeenCalled();
  });
  it('rejects environment mismatches', async () => {
    store.route.mockResolvedValueOnce({ mode: 'LIVE' });
    await expect(controller.receive(token, sign(), { rawBody })).rejects.toThrow();
    expect(store.run).not.toHaveBeenCalled();
  });
  it('never acknowledges a failed database commit', async () => {
    store.run.mockRejectedValueOnce(new Error('offline'));
    await expect(controller.receive(token, sign(), { rawBody })).rejects.toThrow('offline');
  });
});
