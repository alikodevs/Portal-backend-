import { settleHosted } from './hosted-settlement';

function fixture() {
  const config = { id: 'config', tenant_id: 'tenant', mode: 'TEST', connection_type: 'CONNECT' };
  const event = {
    id: 'event',
    event_type: 'invoice_payment.paid',
    object_id: 'inpay_one',
    tenant_id: 'tenant',
    config_id: 'config',
  };
  const row = {
    id: 'attempt',
    hosted_invoice_id: 'in_one',
    hosted_state: 'ISSUED',
    amount_minor: '10000',
    customer_id: 'cus_one',
  };
  const query = jest.fn().mockResolvedValue({ rows: [row] });
  const store = { run: async (_tenant: string, fn: any) => fn({ query }) };
  const invoice: any = {
    id: 'in_one',
    metadata: { operationId: 'attempt' },
    customer: 'cus_one',
    total: 10000,
    status: 'open',
    currency: 'usd',
    livemode: false,
    collection_method: 'send_invoice',
  };
  const payment: any = {
    id: 'inpay_one',
    invoice: 'in_one',
    status: 'paid',
    livemode: false,
    amount_paid: 2500,
    currency: 'usd',
    payment: { type: 'payment_intent', payment_intent: 'pi_one' },
  };
  const intent: any = {
    id: 'pi_one',
    customer: 'cus_one',
    status: 'succeeded',
    livemode: false,
    amount_received: 2500,
    currency: 'usd',
    latest_charge: 'ch_one',
  };
  const charge: any = {
    id: 'ch_one',
    customer: 'cus_one',
    payment_intent: 'pi_one',
    amount_captured: 2500,
    currency: 'usd',
    amount_refunded: 0,
    disputed: false,
    paid: true,
    livemode: false,
  };
  const credit = { id: 'cn_one', invoice: 'in_one', customer: 'cus_one', currency: 'usd', livemode: false };
  const stripe = {
    creditNotes: { retrieve: async () => credit },
    invoicePayments: { retrieve: async () => payment, list: () => [payment] },
    invoices: { retrieve: async () => invoice },
    paymentIntents: { retrieve: async () => intent },
    charges: { retrieve: async () => charge },
  };
  return {
    run: () => settleHosted(store as any, config as any, stripe as any, event),
    event,
    row,
    query,
    invoice,
    payment,
    intent,
    charge,
    credit,
  };
}
describe('connected invoice settlement', () => {
  it('04 - rejects an allocation when the charge belongs to a different Stripe customer', async () => {
    const invoice = fixture();
    invoice.charge.customer = 'cus_other';
    await expect(invoice.run()).rejects.toThrow('Charge requires review');
  });
  it('rejects a mismatched credit before changing collection or payment state', async () => {
    for (const change of [
      { id: 'cn_other' },
      { customer: 'cus_other' },
      { currency: 'eur' },
      { livemode: true },
    ]) {
      const f = fixture();
      Object.assign(f.event, { event_type: 'credit_note.voided', object_id: 'cn_one' });
      Object.assign(f.credit, change);
      await expect(f.run()).rejects.toThrow();
      expect(f.query.mock.calls.some(([sql]) => /UPDATE|settle_hosted_invoice/.test(sql))).toBe(false);
    }
  });
  it.each(['pre_payment_credit_notes_amount', 'post_payment_credit_notes_amount'])(
    'holds a paid invoice for review when %s arrives before the credit event',
    async (field) => {
      const f = fixture();
      Object.assign(f.event, { event_type: 'invoice.paid', object_id: 'in_one' });
      Object.assign(f.invoice, { status: 'paid', [field]: 1000 });
      await f.run();
      expect(f.query).toHaveBeenLastCalledWith(expect.stringContaining("hosted_state='REVIEW'"), [
        'attempt',
        'config',
        'tenant',
        'event',
      ]);
      expect(f.query.mock.calls.some(([sql]) => sql.includes('settle_hosted_invoice'))).toBe(false);
    },
  );
  it.each(['invoice.paid', 'invoice_payment.paid'])('uses the verified allocation for %s', async (type) => {
    const f = fixture();
    f.event.event_type = type;
    if (type === 'invoice.paid') f.event.object_id = 'in_one';
    await f.run();
    expect(f.query).toHaveBeenLastCalledWith(expect.stringContaining('settle_hosted_invoice'), [
      'event',
      'attempt',
      'inpay_one',
      'pi_one',
      2500,
    ]);
  });
  it('does not post credits, out-of-band payments or a void as Stripe payments', async () => {
    for (const reason of ['credit', 'manual', 'void']) {
      const f = fixture();
      f.event.event_type = reason === 'void' ? 'invoice.voided' : 'invoice.paid';
      f.event.object_id = 'in_one';
      if (reason === 'void') f.invoice.status = 'void';
      else f.payment.payment.type = 'payment_record';
      await f.run();
      expect(f.query.mock.calls.some(([sql]) => sql.includes('settle_hosted_invoice'))).toBe(false);
      expect(f.query).toHaveBeenLastCalledWith(expect.stringContaining("hosted_state='REVIEW'"), [
        'attempt',
        'config',
        'tenant',
        'event',
      ]);
    }
  });
  it('rejects cross-firm data, unissued drafts, refunds and inconsistent allocations', async () => {
    for (const change of [
      { event: { tenant_id: 'other' } },
      { row: { hosted_state: 'DRAFT' } },
      { invoice: { customer: 'cus_other' } },
      { invoice: { total: 9000 } },
      { invoice: { livemode: true } },
      { payment: { currency: 'eur' } },
      { payment: { invoice: 'in_other' } },
      { intent: { amount_received: 2300 } },
      { intent: { amount_received: undefined } },
      { intent: { status: 'processing' } },
      { charge: { amount_refunded: 200 } },
      { charge: { disputed: true } },
      { charge: { disputed: undefined } },
      { charge: { amount_captured: undefined } },
    ]) {
      const f = fixture();
      for (const [key, value] of Object.entries(change)) Object.assign(f[key as keyof typeof f], value);
      await expect(f.run()).rejects.toThrow();
      expect(f.query.mock.calls.some(([sql]) => sql.includes('settle_hosted_invoice'))).toBe(false);
    }
  });
});
