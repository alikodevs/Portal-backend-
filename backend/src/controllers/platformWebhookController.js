import PlatformFirm from '../models/PlatformFirm.js';
import PlatformStripeEvent from '../models/PlatformStripeEvent.js';
import { audit } from '../services/platformAuditService.js';
import { stripe, upsertFromStripeInvoice, upsertFromStripeSubscription } from '../services/platformBillingService.js';
import { sendMail } from '../services/platformMailService.js';

export const handleStripeWebhook = async (req, res) => {
  const webhookSecret = process.env.PLATFORM_STRIPE_WEBHOOK_SECRET || process.env.STRIPE_WEBHOOK_SECRET || '';
  if (!stripe || !webhookSecret) return res.status(503).json({ error: "Stripe isn't configured." });
  let event;
  try {
    event = stripe.webhooks.constructEvent(req.body, req.get('stripe-signature') ?? '', webhookSecret);
  } catch {
    return res.status(400).json({ error: 'Invalid signature.' });
  }
  const seen = await PlatformStripeEvent.findByPk(event.id);
  if (seen) return res.json({ received: true, duplicate: true });
  try {
    switch (event.type) {
      case 'checkout.session.completed': {
        const s = event.data.object;
        const firmId = s.metadata?.firm_id;
        if (firmId && typeof s.customer === 'string') {
          await PlatformFirm.update({ stripeCustomerId: s.customer }, { where: { id: firmId } });
        }
        if (typeof s.subscription === 'string') {
          await upsertFromStripeSubscription(await stripe.subscriptions.retrieve(s.subscription));
        }
        if (firmId) await audit(null, 'billing.checkout_completed', 'firm', firmId, 'Firm completed Stripe checkout');
        break;
      }
      case 'customer.subscription.created':
      case 'customer.subscription.updated':
      case 'customer.subscription.deleted':
      case 'customer.subscription.paused':
      case 'customer.subscription.resumed':
        await upsertFromStripeSubscription(event.data.object);
        break;
      case 'invoice.created':
      case 'invoice.finalized':
      case 'invoice.paid':
      case 'invoice.voided':
      case 'invoice.marked_uncollectible':
      case 'invoice.updated':
        await upsertFromStripeInvoice(event.data.object);
        break;
      case 'invoice.payment_failed': {
        const inv = event.data.object;
        await upsertFromStripeInvoice(inv);
        const firm =
          typeof inv.customer === 'string'
            ? await PlatformFirm.findOne({ where: { stripeCustomerId: inv.customer } })
            : null;
        if (firm) {
          await audit(
            null,
            'billing.payment_failed',
            'firm',
            firm.id,
            `Payment failed for invoice ${inv.number ?? inv.id} (attempt ${inv.attempt_count})`
          );
          if (inv.hosted_invoice_url) {
            void sendMail(
              firm.ownerEmail,
              "Your Practice Portal payment didn't go through",
              `Hi ${firm.ownerName},\n\nWe couldn't charge the card on file for ${firm.name}'s Practice Portal subscription. Stripe will try again automatically, or you can pay now here:\n${inv.hosted_invoice_url}\n\nPractice Portal`
            );
          }
        }
        break;
      }
      default:
        break;
    }
    await PlatformStripeEvent.create({ id: event.id, type: event.type });
    res.json({ received: true });
  } catch (e) {
    console.error('[PlatformStripeWebhook] failed', event.type, e);
    res.status(500).json({ error: 'Webhook handling failed. Stripe will retry.' });
  }
};
