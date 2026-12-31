import { ConflictException, ServiceUnavailableException } from '@nestjs/common';
import type { Invoice, Payment } from '@prisma/client/billing';
import type Stripe from 'stripe';
import { remainingCents } from '../payments/settlement.service';
import { mode, type StripeStore } from '../payments/stripe-store';
import { connectAvailability } from '../payments/stripe-connect';
import { verifyHosted, type HostedAttempt } from './hosted-invoices';
import { verifyAllocation } from './hosted-settlement';

type Ledger = Invoice & { payments: Payment[] };
type Review = HostedAttempt & { status: string; currency: string };

function mismatch(): never {
  throw new ConflictException(
    'Stripe and the payment ledger do not agree. The invoice remains under review.',
  );
}

async function checkEvidence(stripe: Stripe, row: Review, invoice: Ledger, paid: boolean) {
  const id = row.hosted_invoice_id!;
  const remote = await stripe.invoices.retrieve(id);
  verifyHosted(remote, row);
  const balance = remainingCents(invoice);
  if (
    (paid ? balance !== 0 : balance <= 0) ||
    remote.status !== (paid ? 'paid' : 'open') ||
    remote.amount_due !== remote.total ||
    remote.amount_remaining !== balance ||
    remote.amount_paid !== remote.total - balance
  )
    mismatch();

  let voided = false;
  for await (const credit of stripe.creditNotes.list({ invoice: id, limit: 100 })) {
    if (
      credit.invoice !== id ||
      credit.livemode !== false ||
      credit.customer !== row.customer_id ||
      credit.currency !== 'usd' ||
      credit.status !== 'void' ||
      credit.type !== 'pre_payment'
    )
      throw new ConflictException('Check the active credit notes in Stripe before releasing this invoice.');
    voided = true;
  }
  if (
    !voided ||
    remote.pre_payment_credit_notes_amount !== 0 ||
    remote.post_payment_credit_notes_amount !== 0
  )
    throw new ConflictException('Stripe must confirm that the credit was voided before release.');

  const posted = new Map<string, number>();
  for (const payment of invoice.payments) {
    if (payment.status !== 'SUCCESS' || payment.provider !== 'STRIPE') continue;
    const ref = payment.providerPaymentId;
    if (!ref || posted.has(ref) || payment.invoiceId !== invoice.id || payment.tenantId !== invoice.tenantId)
      mismatch();
    posted.set(ref, Math.round(Number(payment.amount) * 100));
  }
  let total = 0;
  for await (const allocation of stripe.invoicePayments.list({ invoice: id, status: 'paid', limit: 100 })) {
    const verified = await verifyAllocation(stripe, row, allocation);
    if (!verified || posted.get(allocation.id) !== verified.amount) mismatch();
    posted.delete(allocation.id);
    total += verified.amount;
  }
  if (posted.size || total !== remote.amount_paid) mismatch();
}

export async function resolveHostedReview(store: StripeStore, invoice: Ledger, actor: string) {
  const tenant = invoice.tenantId;
  const setup = connectAvailability();
  if (mode() !== 'TEST' || !setup.available || !setup.webhookReady)
    throw new ServiceUnavailableException('Configure Stripe Connect TEST and its webhook before review.');
  const { config, stripe } = await store.client(tenant, 'TEST');
  if (
    config.tenant_id !== tenant ||
    config.connection_type !== 'CONNECT' ||
    config.mode !== 'TEST' ||
    config.status !== 'ACTIVE' ||
    !invoice.stripeInvoiceId ||
    invoice.stripeCheckoutSessionId ||
    invoice.currency.toLowerCase() !== 'usd'
  )
    mismatch();

  const row = await store.run(
    tenant,
    async (db) =>
      (
        await db.query<Review>(
          `SELECT a.*,c.customer_id FROM stripe_attempts a JOIN stripe_invoice_customers c
       ON c.config_id=a.config_id AND c.tenant_id=a.tenant_id AND c.client_id=$5
     WHERE a.tenant_id=$1 AND a.config_id=$2 AND a.resource=$3
       AND a.hosted_invoice_id=$4 AND a.hosted_state='REVIEW'`,
          [tenant, config.id, 'invoice/' + invoice.id, invoice.stripeInvoiceId, invoice.clientId],
        )
      ).rows[0],
  );
  const paid = invoice.status === 'PAID';
  const state = paid ? 'PAID' : 'ISSUED';
  if (
    !row ||
    row.metadata.invoiceId !== invoice.id ||
    row.metadata.clientId !== invoice.clientId ||
    !row.metadata.reviewEvent ||
    row.metadata.reviewFrom !== state ||
    row.currency !== 'usd' ||
    row.status !== (paid ? 'PAID' : 'OPEN') ||
    (!paid && !['DUE', 'OVERDUE'].includes(invoice.status))
  )
    mismatch();

  try {
    await checkEvidence(stripe, row, invoice, paid);
  } catch (error) {
    if (error instanceof ConflictException) throw error;
    throw new ConflictException(
      'Unable to verify the Stripe payments. Check for refunds or disputes and retry.',
    );
  }

  // Do not hold a database lock during Stripe requests or clear a newer review.
  await store.run(tenant, async (db) => {
    const result = await db.query(
      `UPDATE stripe_attempts a SET hosted_state=$1, metadata=a.metadata - 'reviewEvent' - 'reviewFrom'
       FROM tenant_stripe_configs c
       WHERE a.id=$2 AND a.tenant_id=$3 AND a.config_id=$4 AND a.hosted_state='REVIEW'
         AND a.metadata->>'reviewEvent'=$5 AND a.metadata->>'reviewFrom'=$1
         AND c.id=a.config_id AND c.tenant_id=a.tenant_id AND c.account_id=$6
         AND c.mode='TEST' AND c.status='ACTIVE' AND c.connection_type='CONNECT'`,
      [state, row.id, tenant, config.id, row.metadata.reviewEvent, config.account_id],
    );
    if (result.rowCount !== 1)
      throw new ConflictException('Review changed. Refresh the invoice and check again.');
    await db.query('INSERT INTO stripe_audit(tenant_id,actor,action) VALUES($1,$2,$3)', [
      tenant,
      actor,
      'invoice-review-resolved:' + invoice.id + ':' + state,
    ]);
  });
  return { state };
}
