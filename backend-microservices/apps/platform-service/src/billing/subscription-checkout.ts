import { BadRequestException, ConflictException } from '@nestjs/common';
import { createHash } from 'node:crypto';
import type Stripe from 'stripe';
import { PrismaService } from '../prisma/prisma.service';
import { stripeMode, stripeWebhookSecret } from '../common/stripe-config';

type Checkout = {
  email: string;
  name: string;
  priceId: string;
  successUrl: string;
  cancelUrl: string;
  seats?: number;
  trialDays?: number;
  coupon?: string;
  metadata: Record<string, string> & { firmId: string; planId: string };
};
type Operation = { id: string; session_id: string | null; fingerprint: string; mode: string; stale: boolean };

export async function subscriptionCheckout(db: PrismaService, stripe: Stripe, input: Checkout) {
  const mode = stripeMode();
  if (!mode || !stripeWebhookSecret() || mode !== (process.env.STRIPE_PLATFORM_MODE || 'TEST').toLowerCase())
    throw new BadRequestException('Configure matching platform Stripe keys and a subscription webhook.');
  const firmId = input.metadata.firmId;
  const fingerprint = createHash('sha256').update(JSON.stringify(input)).digest('hex');
  // Commit the operation before any Stripe call. A retry after a crash must reuse its keys.
  const { operation, customerId } = await db.$transaction(async (tx) => {
    const [firm] = await tx.$queryRaw<{ stripe_customer_id: string | null }[]>`
      SELECT stripe_customer_id FROM platform_firms WHERE id=${firmId}::uuid FOR UPDATE`;
    if (!firm) throw new BadRequestException('Unknown firm');
    const active = await tx.platformSubscription.count({
      where: {
        firmId,
        stripeSubscriptionId: { not: null },
        status: { notIn: ['CANCELED', 'CANCELLED'] },
      },
    });
    if (active) throw new ConflictException('This firm already has a Stripe subscription.');
    const [operation] = await tx.$queryRaw<Operation[]>`
      INSERT INTO platform_checkout_operations(firm_id,mode,fingerprint)
      VALUES(${firmId}::uuid,${mode},${fingerprint})
      ON CONFLICT(firm_id) WHERE state='OPEN' DO UPDATE SET firm_id=excluded.firm_id
      RETURNING id,session_id,mode,fingerprint,created_at < now()-interval '23 hours' AS stale`;
    return { operation, customerId: firm.stripe_customer_id };
  });
  const op = operation.id;
  if (operation.mode !== mode)
    throw new ConflictException('Resolve the pending checkout in its original environment.');
  if (operation.session_id) {
    const previous = await stripe.checkout.sessions.retrieve(operation.session_id);
    if (
      previous.id !== operation.session_id ||
      previous.livemode !== (mode === 'live') ||
      previous.customer !== customerId ||
      previous.mode !== 'subscription' ||
      previous.metadata?.operationId !== op ||
      previous.metadata.firmId !== firmId ||
      (operation.fingerprint === fingerprint && previous.metadata.planId !== input.metadata.planId)
    )
      throw new ConflictException('Checkout ownership mismatch.');
    if (previous.status === 'expired') {
      await db.$executeRaw`UPDATE platform_checkout_operations SET state='EXPIRED' WHERE id=${op}::uuid AND state='OPEN'`;
      throw new ConflictException('The previous checkout expired. Retry to start a new one.');
    }
    if (previous.status !== 'open')
      throw new ConflictException('Awaiting verified subscription confirmation.');
    if (operation.fingerprint === fingerprint) return { sessionId: previous.id, url: previous.url };
  }
  if (operation.fingerprint !== fingerprint)
    throw new ConflictException('A different checkout is already pending.');
  if (operation.stale) throw new ConflictException('Review the previous Stripe request before retrying.');
  let customer = customerId;
  if (!customer) {
    const created = await stripe.customers.create(
      { email: input.email, name: input.name, metadata: { firmId } },
      { idempotencyKey: 'platform-customer-' + op },
    );
    customer = created.id;
    const linked = await db.platformFirm.updateMany({
      where: { id: firmId, OR: [{ stripeCustomerId: null }, { stripeCustomerId: customer }] },
      data: { stripeCustomerId: customer },
    });
    if (!linked.count) throw new ConflictException('Firm customer changed.');
  }
  const session = await stripe.checkout.sessions.create(
    {
      mode: 'subscription',
      customer,
      integration_identifier:
        'subscription_' +
        op
          .replace(/-/g, '')
          .slice(0, 8)
          .replace(/\d/g, (d) => String.fromCharCode(103 + Number(d))),
      line_items: [{ price: input.priceId, quantity: input.seats ?? 1 }],
      subscription_data: input.trialDays ? { trial_period_days: input.trialDays } : undefined,
      discounts: input.coupon ? [{ coupon: input.coupon }] : undefined,
      success_url: input.successUrl,
      cancel_url: input.cancelUrl,
      metadata: { ...input.metadata, operationId: op },
    },
    { idempotencyKey: 'platform-checkout-' + op },
  );
  const saved = await db.$executeRaw`UPDATE platform_checkout_operations SET session_id=${session.id}
    WHERE id=${op}::uuid AND state='OPEN' AND (session_id IS NULL OR session_id=${session.id})`;
  if (!saved) throw new ConflictException('Checkout already resolved.');
  return { sessionId: session.id, url: session.url };
}
