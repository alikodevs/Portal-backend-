import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { mode, StripeStore } from './stripe-store';
import { connectAvailability, FirmConnect } from './stripe-connect';

@Injectable()
export class StripeService {
  constructor(readonly store: StripeStore) {}

  async getConfig(tenant: string) {
    const config = await this.store.config(tenant);
    const connect = config?.connection_type === 'CONNECT';
    const setup = connectAvailability();
    const enabled = config?.status === 'ACTIVE' && (!connect || (setup.available && setup.webhookReady));
    return {
      success: true,
      enabled,
      configured: enabled,
      publishableKey: enabled
        ? connect
          ? process.env.STRIPE_CONNECT_PUBLISHABLE_KEY
          : config.publishable_key
        : null,
      ...(enabled && connect && { stripeAccount: config.account_id }),
    };
  }

  async checkoutClient(tenant: string, currency: string) {
    const { config, stripe } = await this.store.client(tenant);
    if (config.connection_type === 'CONNECT') {
      if (currency !== 'usd') throw new BadRequestException('Connected firms currently accept USD only');
      if ((await new FirmConnect(this.store).refresh(config)).status !== 'ACTIVE')
        throw new ConflictException('This firm is not ready to accept online payments.');
    }
    return { config, stripe };
  }

  private async attempt(metadata: Record<string, string>, amount: number, currency: string, channel: string) {
    const tenant = metadata.tenantId;
    if (
      !Number.isSafeInteger(amount) ||
      amount < 1 ||
      !['usd', 'eur', 'gbp', 'cad', 'aud', 'etb'].includes(currency)
    )
      throw new BadRequestException('Unsupported amount or currency');
    const { config, stripe } = await this.checkoutClient(tenant, currency);
    const resource = metadata.invoiceId
      ? 'invoice/' + metadata.invoiceId
      : 'appointment/' + metadata.appointmentId;
    const attemptId = randomUUID();
    // Persist the tracking label with the attempt so retries send identical parameters.
    const label =
      'firm_' + attemptId.slice(0, 8).replace(/\d/g, (digit) => String.fromCharCode(103 + Number(digit)));
    const details = { ...metadata, channel, ...(channel === 'checkout' && { integrationIdentifier: label }) };
    const row = await this.store
      .run(
        tenant,
        async (db) =>
          (
            await db.query(
              `INSERT INTO stripe_attempts(id,tenant_id,config_id,resource,metadata,amount_minor,currency)
        VALUES($1,$2,$3,$4,$5,$6,$7) ON CONFLICT(config_id,resource) WHERE status='OPEN'
        DO UPDATE SET resource=excluded.resource RETURNING id,session_id,intent_id,metadata,amount_minor,currency,
        created_at < now()-interval '23 hours' AS stale`,
              [attemptId, tenant, config.id, resource, details, amount, currency],
            )
          ).rows[0],
      )
      .catch((error) => {
        if (error.code === '23505')
          throw new ConflictException('The invoice already has a collection method.');
        throw error;
      });
    if (
      (row.stale && !row.session_id && !row.intent_id) ||
      row.metadata.channel !== channel ||
      Number(row.amount_minor) !== amount ||
      row.currency !== currency ||
      row.metadata.appointmentId !== metadata.appointmentId
    )
      throw new ConflictException('Resolve the existing payment attempt first');
    return { row, stripe, tenant };
  }

  async createPaymentIntent(amount: number, currency: string, metadata: Record<string, string>) {
    const { row, stripe, tenant } = await this.attempt(metadata, amount, currency, 'intent');
    const intent = row.intent_id
      ? await stripe.paymentIntents.retrieve(row.intent_id)
      : await stripe.paymentIntents.create(
          { amount, currency, metadata: { attemptId: row.id } },
          { idempotencyKey: row.id },
        );
    const saved = await this.store.run(tenant, (db) =>
      db.query(
        'UPDATE stripe_attempts SET intent_id=$2 WHERE id=$1 AND (intent_id IS NULL OR intent_id=$2)',
        [row.id, intent.id],
      ),
    );
    if (!saved.rowCount) throw new ConflictException('Payment reference changed. Refresh the invoice.');
    return { clientSecret: intent.client_secret, paymentIntentId: intent.id };
  }

  async createCheckoutSession(params: {
    amountCents: number;
    currency?: string;
    description: string;
    successUrl: string;
    cancelUrl: string;
    customerEmail?: string;
    metadata: Record<string, string>;
  }) {
    const currency = (params.currency || 'usd').toLowerCase();
    const { row, stripe, tenant } = await this.attempt(
      params.metadata,
      params.amountCents,
      currency,
      'checkout',
    );
    const session = row.session_id
      ? await stripe.checkout.sessions.retrieve(row.session_id)
      : await stripe.checkout.sessions.create(
          {
            mode: 'payment',
            ...(row.metadata.integrationIdentifier && {
              integration_identifier: row.metadata.integrationIdentifier,
            }),
            customer_email: params.customerEmail,
            line_items: [
              {
                price_data: {
                  currency,
                  product_data: { name: params.description },
                  unit_amount: params.amountCents,
                },
                quantity: 1,
              },
            ],
            success_url: params.successUrl,
            cancel_url: params.cancelUrl,
            metadata: { attemptId: row.id },
          },
          { idempotencyKey: row.id },
        );
    const saved = await this.store.run(tenant, (db) =>
      db.query(
        'UPDATE stripe_attempts SET session_id=$2 WHERE id=$1 AND (session_id IS NULL OR session_id=$2)',
        [row.id, session.id],
      ),
    );
    if (!saved.rowCount)
      throw new ConflictException('Checkout reference changed. Refresh the payment status.');
    if (session.status !== 'open' || !session.url)
      throw new ConflictException('Checkout is unavailable. Refresh the payment status before retrying.');
    return { sessionId: session.id, url: session.url };
  }

  async sessionStatus(tenant: string, session: string) {
    const config = await this.store.config(tenant);
    const row = await this.store.run(
      tenant,
      async (db) =>
        (
          await db.query(
            "SELECT status,result FROM stripe_attempts WHERE session_id=$1 AND config_id=$2 AND metadata->>'kind'='booking'",
            [session, config?.id],
          )
        ).rows[0],
    );
    if (!row) throw new NotFoundException();
    return {
      success: true,
      payment_status: row.status === 'PAID' ? 'paid' : 'unpaid',
      status: row.status,
      data: row.result,
    };
  }

  async refundAppointment(tenant: string, paymentIntent: string, appointmentId: string) {
    const match = await this.store.run(tenant, (db) =>
      db.query(
        `SELECT c.id, c.account_id, c.mode, a.amount_minor, a.currency
         FROM stripe_attempts a JOIN tenant_stripe_configs c ON a.config_id=c.id AND a.tenant_id=c.tenant_id
         WHERE a.tenant_id=$1 AND a.intent_id=$2 AND a.status='PAID'
           AND a.metadata->>'appointmentId'=$3 AND a.metadata->>'kind' IN ('booking','appointment')`,
        [tenant, paymentIntent, appointmentId],
      ),
    );
    const original = match.rows[0];
    if (match.rows.length !== 1 || original.mode !== mode())
      throw new BadRequestException('No matching appointment payment in this environment.');
    const { config, stripe } = await this.store.client(tenant, original.mode);
    if (
      config.id !== original.id ||
      config.mode !== original.mode ||
      config.account_id !== original.account_id ||
      config.tenant_id !== tenant
    )
      throw new ConflictException('Original payment account unavailable.');
    // Stripe can return the original pending response on an idempotent create retry.
    // Read the current refund first, even after the provider's retry window expires.
    const existing = await stripe.refunds.list({ payment_intent: paymentIntent, limit: 2 });
    if (existing.has_more || existing.data.length > 1)
      throw new ConflictException('Multiple refunds require review.');
    const refund =
      existing.data[0] ??
      (await stripe.refunds.create(
        { payment_intent: paymentIntent },
        { idempotencyKey: 'refund-' + appointmentId },
      ));
    if (
      refund.payment_intent !== paymentIntent ||
      refund.amount !== Number(original.amount_minor) ||
      refund.currency !== original.currency ||
      !['pending', 'succeeded'].includes(refund.status || '')
    )
      throw new ConflictException('Refund requires review.');
    return refund;
  }
}
