import { InvoiceSchedulerService } from './invoice-scheduler.service';

describe('invoice delivery', () => {
  const oldKey = process.env.INTERNAL_SERVICE_KEY;
  beforeAll(() => {
    process.env.INTERNAL_SERVICE_KEY = 'unit-test';
  });
  afterAll(() => {
    if (oldKey === undefined) delete process.env.INTERNAL_SERVICE_KEY;
    else process.env.INTERNAL_SERVICE_KEY = oldKey;
  });
  afterEach(() => jest.restoreAllMocks());

  function fixture(count = 1, hostedState?: string) {
    const paymentReminder = {
      findFirst: jest.fn().mockResolvedValue({
        id: 'r',
        clientId: 'c',
        invoice: {
          id: 'i',
          stripeInvoiceId: hostedState ? 'in_one' : null,
          tenantId: 't',
          clientId: 'c',
          currency: 'USD',
          amount: 100,
          status: 'DUE',
          payments: [{ amount: 25, status: 'SUCCESS' }],
        },
      }),
      updateMany: jest.fn().mockResolvedValue({ count }),
      update: jest.fn(),
    };
    const store = { run: async () => hostedState };
    return { paymentReminder, service: new InvoiceSchedulerService({} as any, { paymentReminder } as any, store as any) };
  }
  it('skips queued and manual reminders during invoice review', async () => {
    const http = jest.spyOn(global, 'fetch').mockResolvedValue(Response.json({ success: true }));
    for (const force of [false, true]) {
      const { paymentReminder, service } = fixture(1, 'REVIEW');
      await expect(service.send('t', 'r', force)).resolves.toMatchObject({ success: false });
      expect(paymentReminder.update.mock.calls[0][0].data.status).toBe('SKIPPED');
    }
    expect(http).not.toHaveBeenCalled();
    await expect(fixture(1, 'ISSUED').service.send('t', 'r')).resolves.toMatchObject({ success: true });
  });
  it('sends only the remaining balance and records successful delivery', async () => {
    const http = jest.spyOn(global, 'fetch').mockResolvedValue(Response.json({ success: true }));
    const { service, paymentReminder } = fixture();
    await service.send('t', 'r');
    expect(JSON.parse(String(http.mock.calls[0][1]?.body))).toMatchObject({ tenantId: 't', balance: 'USD 75.00' });
    expect(paymentReminder.update.mock.calls[0][0].data).toMatchObject({
      status: 'SENT',
      sentAt: expect.any(Date),
    });
  });
  it('does not send twice when a second worker loses the claim', async () => {
    const http = jest.spyOn(global, 'fetch');
    await fixture(0).service.send('t', 'r');
    expect(http).not.toHaveBeenCalled();
  });
  it('leaves failed mail available for an explicit retry', async () => {
    jest.spyOn(global, 'fetch').mockRejectedValue(new Error('offline'));
    const { service, paymentReminder } = fixture();
    await expect(service.send('t', 'r')).resolves.toMatchObject({ success: false });
    expect(paymentReminder.update.mock.calls[0][0].data).toEqual({ status: 'FAILED' });
  });
});
