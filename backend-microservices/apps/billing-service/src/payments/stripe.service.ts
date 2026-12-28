import { BadRequestException, Injectable } from '@nestjs/common';
import Stripe from 'stripe';

@Injectable()
export class StripeService {
  private readonly stripe: Stripe | null;

  constructor() {
    const key = process.env.STRIPE_SECRET_KEY;
    this.stripe = key && !key.startsWith('sk_test_change_me') ? new Stripe(key) : null;
  }

  getConfig() {
    return {
      success: true,
      enabled: Boolean(this.stripe),
      configured: Boolean(this.stripe),
      publishableKey: process.env.STRIPE_PUBLIC_KEY || null,
    };
  }

  private ensureClient(): Stripe {
    if (!this.stripe) {
      throw new BadRequestException('Stripe is not configured');
    }
    return this.stripe;
  }

  async createPaymentIntent(amountCents: number, currency = 'usd', metadata: Record<string, string> = {}) {
    const stripe = this.ensureClient();
    const intent = await stripe.paymentIntents.create({
      amount: Math.round(amountCents),
      currency: currency.toLowerCase(),
      metadata,
    });
    return { clientSecret: intent.client_secret, paymentIntentId: intent.id };
  }

  async createCheckoutSession(params: {
    amountCents: number;
    currency?: string;
    description: string;
    successUrl: string;
    cancelUrl: string;
    customerEmail?: string;
    metadata?: Record<string, string>;
  }) {
    const stripe = this.ensureClient();
    const session = await stripe.checkout.sessions.create({
      mode: 'payment',
      customer_email: params.customerEmail,
      line_items: [
        {
          price_data: {
            currency: (params.currency || 'usd').toLowerCase(),
            product_data: { name: params.description },
            unit_amount: Math.round(params.amountCents),
          },
          quantity: 1,
        },
      ],
      success_url: params.successUrl,
      cancel_url: params.cancelUrl,
      metadata: params.metadata || {},
    });
    return { sessionId: session.id, url: session.url };
  }

  async refundAppointment(paymentIntent: string, appointmentId: string) {
    return this.ensureClient().refunds.create(
      { payment_intent: paymentIntent },
      { idempotencyKey: 'appointment-refund-' + appointmentId },
    );
  }

  async retrieveIntent(id: string) {
    return this.ensureClient().paymentIntents.retrieve(id);
  }

  async retrieveSession(sessionId: string) {
    const stripe = this.ensureClient();
    return stripe.checkout.sessions.retrieve(sessionId);
  }

  constructWebhookEvent(rawBody: Buffer, signature: string): Stripe.Event {
    const stripe = this.ensureClient();
    const secret = process.env.STRIPE_WEBHOOK_SECRET;
    if (!secret) throw new BadRequestException('STRIPE_WEBHOOK_SECRET is not configured');
    return stripe.webhooks.constructEvent(rawBody, signature, secret);
  }
}
