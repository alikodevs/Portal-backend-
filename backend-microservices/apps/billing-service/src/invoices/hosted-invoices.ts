import { ConflictException, ForbiddenException, ServiceUnavailableException } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import type Stripe from 'stripe';
import type { PrismaService } from '../prisma/prisma.service';
import { remainingCents } from '../payments/settlement.service';
import type { StripeService } from '../payments/stripe.service';
import type { Config } from '../payments/stripe-store';

type Invoice = Parameters<typeof remainingCents>[0] & {
  id: string;
  tenantId: string;
  clientId: string | null;
  status: string;
  currency: string;
  stripeInvoiceId: string | null;
  stripeCheckoutSessionId: string | null;
};
export type HostedAttempt = {
  id: string;
  config_id: string;
  hosted_state: string;
  hosted_invoice_id: string | null;
  amount_minor: string;
  metadata: { invoiceId: string; clientId: string; reviewFrom?: string; reviewEvent?: string };
  customer_id: string;
  stale: boolean;
};

function conflict(): never {
  throw new ConflictException(
    'Check the Stripe invoice, collection method and outstanding balance before continuing.',
  );
}
function stale(): never {
  throw new ConflictException(
    'Review this unfinished Stripe operation before retrying. Its retry window has elapsed.',
  );
}
function unavailable(): never {
  throw new ServiceUnavailableException('Unable to verify the Stripe invoice. Retry the same action.');
}
export function hasCredits(invoice: Stripe.Invoice) {
  return invoice.pre_payment_credit_notes_amount > 0 || invoice.post_payment_credit_notes_amount > 0;
}

export function verifyHosted(invoice: Stripe.Invoice, row: HostedAttempt) {
  if (
    invoice.livemode !== false ||
    invoice.id !== row.hosted_invoice_id ||
    invoice.metadata?.operationId !== row.id ||
    invoice.customer !== row.customer_id ||
    invoice.currency !== 'usd' ||
    invoice.total !== Number(row.amount_minor) ||
    invoice.collection_method !== 'send_invoice'
  )
    conflict();
}

export class HostedInvoices {
  constructor(
    private readonly service: StripeService,
    private readonly db: PrismaService,
  ) {}

  private async account(invoice: Invoice) {
    if (
      !invoice.clientId ||
      invoice.stripeCheckoutSessionId ||
      !['DUE', 'OVERDUE'].includes(invoice.status) ||
      invoice.currency.toLowerCase() !== 'usd' ||
      remainingCents(invoice) <= 0
    )
      conflict();
    const { config, stripe } = await this.service.checkoutClient(invoice.tenantId, 'usd');
    if (
      config.mode !== 'TEST' ||
      config.connection_type !== 'CONNECT' ||
      config.tenant_id !== invoice.tenantId
    )
      throw new ForbiddenException('Hosted invoicing requires a connected TEST account.');
    return { config, stripe };
  }

  private async find(config: Config, invoice: Invoice) {
    return this.service.store.run(
      config.tenant_id,
      async (db) =>
        (
          await db.query<HostedAttempt>(
            `SELECT a.*,c.customer_id,a.created_at<now()-interval '23 hours' AS stale
       FROM stripe_attempts a LEFT JOIN stripe_invoice_customers c ON c.config_id=a.config_id AND c.client_id=$3
       WHERE a.config_id=$1 AND a.resource=$2 AND a.hosted_state IS NOT NULL`,
            [config.id, 'invoice/' + invoice.id, invoice.clientId],
          )
        ).rows[0],
    );
  }

  private async customer(config: Config, clientId: string, stripe: Stripe) {
    const store = this.service.store;
    const customer = await store.run(
      config.tenant_id,
      async (db) =>
        (
          await db.query(
            `INSERT INTO stripe_invoice_customers(tenant_id,config_id,client_id) VALUES($1,$2,$3)
       ON CONFLICT(config_id,client_id) DO UPDATE SET client_id=excluded.client_id
       RETURNING *,created_at<now()-interval '23 hours' AS stale`,
            [config.tenant_id, config.id, clientId],
          )
        ).rows[0],
    );
    if (customer.customer_id) return customer.customer_id as string;
    if (customer.stale) stale();
    // The TEST portal delivers invoices privately. Never address sandbox mail to real clients.
    const created = await stripe.customers
      .create(
        { email: 'invoice-' + customer.operation_id + '@example.test' },
        { idempotencyKey: 'invoice-customer-' + customer.operation_id },
      )
      .catch(unavailable);
    if (created.livemode !== false) conflict();
    await store.run(config.tenant_id, (db) =>
      db.query('UPDATE stripe_invoice_customers SET customer_id=$1 WHERE operation_id=$2 AND config_id=$3', [
        created.id,
        customer.operation_id,
        config.id,
      ]),
    );
    return created.id;
  }

  async draft(invoice: Invoice) {
    const { config, stripe } = await this.account(invoice);
    const store = this.service.store;
    let row = await this.find(config, invoice);
    if (!row) {
      if (invoice.stripeInvoiceId) conflict();
      try {
        await store.run(config.tenant_id, (db) =>
          db.query(
            `INSERT INTO stripe_attempts(id,tenant_id,config_id,resource,metadata,amount_minor,currency,hosted_state)
           VALUES($1,$2,$3,$4,$5,$6,'usd','PREPARING') ON CONFLICT DO NOTHING`,
            [
              randomUUID(),
              invoice.tenantId,
              config.id,
              'invoice/' + invoice.id,
              {
                channel: 'hosted',
                invoiceId: invoice.id,
                tenantId: invoice.tenantId,
                clientId: invoice.clientId,
              },
              remainingCents(invoice),
            ],
          ),
        );
      } catch (error) {
        if ((error as { code: string }).code === '23505') conflict();
        throw error;
      }
      row = await this.find(config, invoice);
    }
    if (
      !row ||
      row.metadata.clientId !== invoice.clientId ||
      Number(row.amount_minor) !== remainingCents(invoice)
    )
      conflict();
    if (row.hosted_state !== 'PREPARING') return { state: row.hosted_state };
    if (row.stale) stale();
    const customer = await this.customer(config, row.metadata.clientId, stripe);
    const draft = await stripe.invoices
      .create(
        {
          customer,
          collection_method: 'send_invoice',
          days_until_due: 30,
          auto_advance: false,
          currency: 'usd',
          pending_invoice_items_behavior: 'exclude',
          metadata: { operationId: row.id },
        },
        { idempotencyKey: 'invoice-draft-' + row.id },
      )
      .catch(unavailable);
    if (draft.livemode !== false || draft.customer !== customer || draft.status !== 'draft') conflict();
    await stripe.invoiceItems
      .create(
        {
          customer,
          invoice: draft.id,
          amount: Number(row.amount_minor),
          currency: 'usd',
          description: 'Outstanding professional services balance',
        },
        { idempotencyKey: 'invoice-item-' + row.id },
      )
      .catch(unavailable);
    const remote = await stripe.invoices.retrieve(draft.id).catch(unavailable);
    verifyHosted(remote, { ...row, hosted_invoice_id: draft.id, customer_id: customer });
    if (remote.status !== 'draft' || remote.amount_due !== Number(row.amount_minor)) conflict();
    await this.db.invoice.update({
      where: { id: invoice.id, tenantId: invoice.tenantId },
      data: { stripeInvoiceId: draft.id },
    });
    await store.run(invoice.tenantId, (db) =>
      db.query(
        "UPDATE stripe_attempts SET hosted_invoice_id=$2,hosted_state='DRAFT' WHERE id=$1 AND hosted_state='PREPARING'",
        [row.id, draft.id],
      ),
    );
    return { state: 'DRAFT' };
  }

  async publish(invoice: Invoice) {
    const { config, stripe } = await this.account(invoice);
    const row = await this.find(config, invoice);
    if (
      !row ||
      !row.hosted_invoice_id ||
      invoice.stripeInvoiceId !== row.hosted_invoice_id ||
      row.metadata.clientId !== invoice.clientId ||
      !['DRAFT', 'ISSUED'].includes(row.hosted_state)
    )
      conflict();
    if (row.hosted_state === 'ISSUED') return { state: 'ISSUED' };
    const remote = await stripe.invoices.retrieve(row.hosted_invoice_id).catch(unavailable);
    verifyHosted(remote, row);
    if (
      remote.amount_remaining !== remainingCents(invoice) ||
      remote.lines.data.length !== 1 ||
      remote.lines.has_more
    )
      conflict();
    const finalized =
      remote.status === 'draft'
        ? await stripe.invoices
            .finalizeInvoice(
              remote.id,
              { auto_advance: false },
              { idempotencyKey: 'invoice-finalize-' + row.id },
            )
            .catch(unavailable)
        : remote;
    verifyHosted(finalized, row);
    if (
      finalized.status !== 'open' ||
      !finalized.hosted_invoice_url ||
      finalized.amount_remaining !== remainingCents(invoice)
    )
      conflict();
    await this.service.store.run(invoice.tenantId, (db) =>
      db.query("UPDATE stripe_attempts SET hosted_state='ISSUED' WHERE id=$1 AND hosted_state='DRAFT'", [
        row.id,
      ]),
    );
    return { state: 'ISSUED' };
  }

  async checkout(invoice: Invoice) {
    const { config, stripe } = await this.account(invoice);
    const row = await this.find(config, invoice);
    if (
      row?.hosted_state !== 'ISSUED' ||
      !row.hosted_invoice_id ||
      row.hosted_invoice_id !== invoice.stripeInvoiceId ||
      row.metadata.clientId !== invoice.clientId
    )
      throw new ConflictException('This invoice is not available for payment yet.');
    const remote = await stripe.invoices.retrieve(row.hosted_invoice_id).catch(unavailable);
    verifyHosted(remote, row);
    if (
      remote.status !== 'open' ||
      hasCredits(remote) ||
      !remote.hosted_invoice_url ||
      remote.amount_remaining !== remainingCents(invoice)
    )
      conflict();
    return { success: true, mode: 'stripe', url: remote.hosted_invoice_url };
  }
}
