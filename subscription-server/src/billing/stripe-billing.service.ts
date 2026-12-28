import { BadRequestException, Injectable } from '@nestjs/common';
import Stripe from 'stripe';
import { stripeKey, stripeWebhookSecret } from '../common/stripe-config';

@Injectable()
export class StripeBillingService {
  private readonly stripe: Stripe | null;

  constructor() {
    const key = stripeKey();
    this.stripe = key ? new Stripe(key) : null;
  }

  private ensureStripe(): Stripe {
    if (!this.stripe) {
      throw new BadRequestException('Stripe is not configured');
    }
    return this.stripe;
  }

  async ensureCustomer(email: string, name: string, existingCustomerId?: string | null): Promise<string> {
    if (existingCustomerId) return existingCustomerId;
    const stripe = this.ensureStripe();
    const customer = await stripe.customers.create({ email, name });
    return customer.id;
  }

  async createSubscriptionCheckout(params: {
    seats?: number;
    trialDays?: number;
    coupon?: string;
    customerId: string;
    priceId: string;
    successUrl: string;
    cancelUrl: string;
    metadata: Record<string, string>;
  }) {
    const stripe = this.ensureStripe();
    const session = await stripe.checkout.sessions.create({
      mode: 'subscription',
      customer: params.customerId,
      line_items: [{ price: params.priceId, quantity: params.seats ?? 1 }],
      subscription_data: params.trialDays ? { trial_period_days: params.trialDays } : undefined,
      discounts: params.coupon ? [{ coupon: params.coupon }] : undefined,
      success_url: params.successUrl,
      cancel_url: params.cancelUrl,
      metadata: params.metadata,
    });
    return { sessionId: session.id, url: session.url };
  }

  async syncPlan(name: string, monthly: number, yearly: number, existing: string | null) {
    const stripe = this.ensureStripe();
    const product = existing
      ? await stripe.products.update(existing, { name })
      : await stripe.products.create({ name });
    const price = (amount: number, interval: 'month' | 'year') =>
      stripe.prices.create({
        product: product.id,
        currency: 'usd',
        unit_amount: Math.round(amount * 100),
        recurring: { interval },
      });
    const [month, year] = await Promise.all([price(monthly, 'month'), price(yearly * 12, 'year')]);
    return { stripeProductId: product.id, stripePriceId: month.id, stripeYearlyPriceId: year.id };
  }

  async setCancellation(id: string, scheduled: boolean, immediately = false) {
    const stripe = this.ensureStripe();
    return immediately
      ? stripe.subscriptions.cancel(id)
      : stripe.subscriptions.update(id, { cancel_at_period_end: scheduled });
  }

  async foundingCoupon(percent: number, months: number) {
    const coupon = await this.ensureStripe().coupons.create(
      {
        duration: 'repeating',
        duration_in_months: months,
        percent_off: percent,
        name: 'Founding firm',
      },
      { idempotencyKey: 'founding-' + percent + '-' + months },
    );
    return coupon.id;
  }

  async createBillingPortalSession(customerId: string, returnUrl: string) {
    const stripe = this.ensureStripe();
    const session = await stripe.billingPortal.sessions.create({
      customer: customerId,
      return_url: returnUrl,
    });
    return { url: session.url };
  }

  constructWebhookEvent(rawBody: Buffer, signature: string): Stripe.Event {
    const stripe = this.ensureStripe();
    const secret = stripeWebhookSecret();
    if (!secret) throw new BadRequestException('STRIPE_PLATFORM_WEBHOOK_SECRET is not configured');
    try {
      return stripe.webhooks.constructEvent(rawBody, signature, secret);
    } catch {
      throw new BadRequestException('Invalid Stripe webhook signature or payload');
    }
  }
}
