import type Stripe from 'stripe';
import type { Config, StripeStore } from '../payments/stripe-store';
import { hasCredits, verifyHosted, type HostedAttempt } from './hosted-invoices';

type EventRef = { id: string; event_type: string; object_id: string; config_id: string; tenant_id: string };
const creditEvents = ['credit_note.created', 'credit_note.updated', 'credit_note.voided'];
export const hostedEvents = [
  'invoice_payment.paid',
  'invoice.paid',
  'invoice.voided',
  'invoice.marked_uncollectible',
  ...creditEvents,
];

export async function settleHosted(store: StripeStore, config: Config, stripe: Stripe, event: EventRef) {
  if (
    config.mode !== 'TEST' ||
    config.connection_type !== 'CONNECT' ||
    event.config_id !== config.id ||
    event.tenant_id !== config.tenant_id
  )
    throw new Error('Invoice account mismatch');
  const single =
    event.event_type === 'invoice_payment.paid'
      ? await stripe.invoicePayments.retrieve(event.object_id)
      : undefined;
  if (
    single &&
    (single.id !== event.object_id || single.livemode !== false || typeof single.invoice !== 'string')
  )
    throw new Error('Allocation mismatch');
  const credit = creditEvents.includes(event.event_type)
    ? await stripe.creditNotes.retrieve(event.object_id)
    : undefined;
  if (
    credit &&
    (credit.id !== event.object_id || credit.livemode !== false || typeof credit.invoice !== 'string')
  )
    throw new Error('Credit note mismatch');
  const id = String(single?.invoice ?? credit?.invoice ?? event.object_id);
  const row = await store.run(
    config.tenant_id,
    async (db) =>
      (
        await db.query<HostedAttempt>(
          `SELECT a.*,c.customer_id FROM stripe_attempts a JOIN stripe_invoice_customers c
      ON a.config_id=c.config_id AND c.client_id=(a.metadata->>'clientId')::uuid
     WHERE a.config_id=$1 AND a.hosted_invoice_id=$2`,
          [config.id, id],
        )
      ).rows[0],
  );
  if (!row) return; // Ignore invoices created by the firm outside the portal.
  if (row.hosted_invoice_id !== id) throw new Error('Event belongs to another invoice');
  if (credit && (credit.customer !== row.customer_id || credit.currency !== 'usd'))
    throw new Error('Credit note customer or currency mismatch');
  const invoice = await stripe.invoices.retrieve(id);
  verifyHosted(invoice, row);
  // Keep adjustments separate from the payment ledger, even after full payment.
  // A voided credit requires review too. Only staff can reconcile a previous adjustment.
  const hold = async () => {
    await store.run(config.tenant_id, (db) =>
      db.query(
        `UPDATE stripe_attempts SET hosted_state='REVIEW',
           metadata=metadata || jsonb_build_object('reviewEvent',$4::text,'reviewFrom',
             CASE WHEN hosted_state='REVIEW' THEN metadata->>'reviewFrom' ELSE hosted_state END)
         WHERE id=$1 AND config_id=$2 AND tenant_id=$3`,
        [row.id, config.id, config.tenant_id, event.id],
      ),
    );
  };
  if (credit || hasCredits(invoice) || invoice.status === 'void' || invoice.status === 'uncollectible')
    return hold();
  if (row.hosted_state === 'REVIEW') return;
  if (!['ISSUED', 'PAID'].includes(row.hosted_state)) throw new Error('Invoice not issued');
  if (!['open', 'paid'].includes(invoice.status || '')) throw new Error('Unexpected invoice status');
  const allocations = single
    ? [single]
    : stripe.invoicePayments.list({ invoice: id, status: 'paid', limit: 100 });
  let verifiedTotal = 0;
  let manualPayment = false;
  for await (const allocation of allocations) {
    const verified = await verifyAllocation(stripe, row, allocation);
    if (!verified) {
      manualPayment = true;
      continue;
    }
    await store.run(config.tenant_id, (db) =>
      db.query('SELECT settle_hosted_invoice($1,$2,$3,$4,$5)', [
        event.id,
        row.id,
        allocation.id,
        verified.intentId,
        verified.amount,
      ]),
    );
    verifiedTotal += verified.amount;
  }
  // A paid Stripe invoice can reflect manual collection or a customer credit.
  // Only a full invoice snapshot represents the complete allocation list.
  if (manualPayment || (!single && invoice.status === 'paid' && verifiedTotal !== Number(row.amount_minor)))
    await hold();
}

export async function verifyAllocation(
  stripe: Stripe,
  row: HostedAttempt,
  allocation: Stripe.InvoicePayment,
) {
  const amount = allocation.amount_paid;
  if (
    allocation.invoice !== row.hosted_invoice_id ||
    allocation.livemode !== false ||
    allocation.currency !== 'usd' ||
    allocation.status !== 'paid' ||
    !amount ||
    amount <= 0 ||
    !Number.isSafeInteger(amount)
  )
    throw new Error('Invalid allocation');
  // Credits and out-of-band records never represent a successful Stripe card payment.
  if (allocation.payment.type !== 'payment_intent') return null;
  const intentId = allocation.payment.payment_intent;
  if (typeof intentId !== 'string') throw new Error('Missing PaymentIntent');
  const intent = await stripe.paymentIntents.retrieve(intentId);
  if (
    intent.id !== intentId ||
    intent.status !== 'succeeded' ||
    intent.customer !== row.customer_id ||
    intent.currency !== allocation.currency ||
    intent.livemode !== false ||
    !Number.isSafeInteger(intent.amount_received) ||
    intent.amount_received < amount ||
    typeof intent.latest_charge !== 'string'
  )
    throw new Error('Payment verification failed');
  const charge = await stripe.charges.retrieve(intent.latest_charge);
  if (
    charge.id !== intent.latest_charge ||
    charge.payment_intent !== intent.id ||
    charge.customer !== row.customer_id ||
    charge.livemode !== false ||
    charge.paid !== true ||
    charge.amount_refunded !== 0 ||
    charge.disputed !== false ||
    charge.currency !== 'usd' ||
    !Number.isSafeInteger(charge.amount_captured) ||
    charge.amount_captured < amount
  )
    throw new Error('Charge requires review');
  return { intentId, amount };
}
