import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client/billing';
import { DomainEvents } from '@workspace/contracts';
import { bookingKey, callService, firmHeaders } from '@workspace/common';
import { PrismaService } from '../prisma/prisma.service';
import { StripeService } from './stripe.service';
import { publicFirm } from '@workspace/common';
import type Stripe from 'stripe';

type PaymentInput = {
  tenantId: string;
  invoiceId?: string;
  appointmentId?: string;
  amount: number;
  currency?: string;
  provider: string;
  reference?: string;
  clientId?: string;
};

export function remainingCents(invoice: {
  amount: Prisma.Decimal;
  payments: { amount: Prisma.Decimal; status: string }[];
}) {
  const paid = invoice.payments
    .filter((p) => p.status === 'SUCCESS')
    .reduce((total, payment) => total.plus(payment.amount), new Prisma.Decimal(0));
  return new Prisma.Decimal(invoice.amount).minus(paid).times(100).round().toNumber();
}

export function frontendUrl() {
  return (process.env.FRONTEND_URL || 'http://localhost:8080').replace(/\/$/, '');
}

@Injectable()
export class SettlementService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly stripe: StripeService,
  ) {}

  private practice<T>(
    action: 'reserve' | 'settle' | 'prepare',
    body: object,
    headers: Record<string, string> = {},
  ) {
    const base = process.env.PRACTICE_SERVICE_URL || 'http://127.0.0.1:3002';
    return callService<T>(base + '/internal/bookings/' + action, {
      method: 'POST',
      body: JSON.stringify(body),
      headers: { ...headers, 'content-type': 'application/json', 'x-service-key': bookingKey() },
    });
  }

  async startBooking(headers: Record<string, string>, body: object) {
    const firm = await publicFirm(headers);
    await this.stripe.checkoutClient(firm.id, 'usd');
    const result = await this.practice<{
      data: {
        appointment: {
          id: string;
          referenceNumber: string;
          consultationFee: string;
          lead: { email: string };
        };
        lead: { tenantId: string };
      };
    }>('reserve', body, firmHeaders(headers));
    const { appointment, lead } = result.data;
    const tenantId = lead.tenantId,
      appointmentId = appointment.id;
    if (tenantId !== firm.id) throw new BadRequestException('Firm mismatch');
    const amountCents = new Prisma.Decimal(appointment.consultationFee).times(100).toNumber();
    const slug = headers['x-tenant-slug'] ? '&tenant=' + encodeURIComponent(headers['x-tenant-slug']) : '';
    try {
      const session = await this.stripe.createCheckoutSession({
        amountCents,
        customerEmail: appointment.lead.email,
        description: 'Consultation ' + appointment.referenceNumber,
        successUrl: frontendUrl() + '/book?stripe_paid=1&session_id={CHECKOUT_SESSION_ID}' + slug,
        cancelUrl: frontendUrl() + '/book?canceled=1' + slug,
        metadata: { kind: 'booking', tenantId, appointmentId, amountCents: String(amountCents) },
      });
      return { success: true, ...session, appointmentId, referenceNumber: appointment.referenceNumber };
    } catch (error) {
      await this.practice('settle', { tenantId, appointmentId, action: 'release' });
      throw error;
    }
  }

  async expire(session: Stripe.Checkout.Session) {
    const { kind, tenantId, appointmentId } = session.metadata || {};
    if (kind === 'booking' && tenantId && appointmentId) {
      await this.practice('settle', { tenantId, appointmentId, action: 'release' });
    }
  }

  async fulfill(session: Stripe.Checkout.Session, eventKey: string, attemptKey: string) {
    const result = {
      sessionId: session.id,
      paymentStatus: session.payment_status,
      paid: session.payment_status === 'paid',
    };
    if (!result.paid) return result;
    const { tenantId, invoiceId, appointmentId, kind, amountCents, clientId } = session.metadata || {};
    if (kind !== 'booking' && kind !== 'invoice' && kind !== 'appointment')
      throw new BadRequestException('Unknown checkout purpose');
    if (
      !tenantId ||
      !(kind === 'invoice' ? invoiceId : appointmentId) ||
      !session.amount_total ||
      session.amount_total !== Number(amountCents) ||
      (kind !== 'invoice' && session.currency !== 'usd')
    ) {
      throw new BadRequestException('Checkout does not match the expected payment');
    }
    const reference =
      typeof session.payment_intent === 'string'
        ? session.payment_intent
        : session.payment_intent?.id;
    if (!reference?.startsWith('pi_')) throw new BadRequestException('Missing payment reference');
    const owner =
      appointmentId && !clientId
        ? await this.practice<{ clientId: string }>('prepare', {
            tenantId,
            appointmentId,
            amountCents: session.amount_total,
          })
        : { clientId };
    const payment = await this.stripe.store.run(
      tenantId,
      async (db) =>
        (
          await db.query('SELECT * FROM settle_stripe($1,$2,$3,$4)', [
            eventKey,
            attemptKey,
            reference,
            owner.clientId || null,
          ])
        ).rows[0],
    );
    // Always retry the idempotent practice write on redelivery if the first
    // attempt stopped after the billing transaction committed.
    if (appointmentId) {
      const booking = await this.practice<object>('settle', {
        action: 'confirm',
        tenantId,
        appointmentId,
        clientId: owner.clientId,
        paymentId: payment.id,
        invoiceId: payment.invoiceId,
        amountCents: session.amount_total,
      });
      return { ...result, ...booking };
    }
    return { ...result, invoiceId, paymentId: payment.id };
  }

  async record(input: PaymentInput) {
    const { tenantId, invoiceId, amount, provider, reference, appointmentId } = input;
    if (provider !== 'MANUAL') throw new BadRequestException('Online payments require verified events');
    const cents = new Prisma.Decimal(amount).times(100).toNumber();
    if (!tenantId || !Number.isSafeInteger(cents) || cents <= 0 || cents / 100 !== amount) {
      throw new BadRequestException('Payment must be a positive amount in whole cents');
    }
    return this.prisma.$transaction(async (tx) => {
      if (reference) {
        // Serialize browser verification, async payment events and webhook retries.
        const key = JSON.stringify([tenantId, provider, reference]);
        await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended(${key}, 0))`;
        const existing = await tx.payment.findFirst({
          where: { tenantId, provider, providerPaymentId: reference },
        });
        if (existing) {
          if (
            (invoiceId && invoiceId !== existing.invoiceId) ||
            Number(existing.amount) !== amount ||
            existing.status !== 'SUCCESS'
          ) {
            throw new ConflictException('Payment reference already used');
          }
          return existing;
        }
      }
      if (invoiceId) {
        await tx.$queryRaw`SELECT id FROM invoices WHERE id=${invoiceId}::uuid AND tenant_id=${tenantId}::uuid FOR UPDATE`;
      }
      const invoice = invoiceId
        ? await tx.invoice.findFirst({
            where: { id: invoiceId, tenantId },
            include: { payments: true },
          })
        : appointmentId
          ? await tx.invoice.create({
              data: {
                tenantId,
                clientId: input.clientId || null,
                invoiceNumber: 'CONS-' + appointmentId,
                amount,
                currency: 'USD',
              },
              include: { payments: true },
            })
          : null;
      if (!invoice) throw new NotFoundException('Invoice not found');
      if (invoice.stripeInvoiceId) throw new ConflictException('Hosted invoices require verified Stripe payments.');
      if (input.currency !== undefined && invoice.currency.toLowerCase() !== input.currency.toLowerCase()) {
        throw new ConflictException('Payment currency does not match the invoice');
      }
      const due = remainingCents(invoice);
      if (invoice.status === 'VOID' || invoice.status === 'PAID' || cents > due) {
        throw new ConflictException('Payment exceeds outstanding balance or invoice is closed');
      }
      const payment = await tx.payment.create({
        data: {
          tenantId,
          invoiceId: invoice.id,
          paymentPlanId: invoice.paymentPlanId,
          amount,
          provider,
          providerPaymentId: reference,
          status: 'SUCCESS',
        },
      });
      if (cents === due) {
        await tx.invoice.update({ where: { id: invoice.id }, data: { status: 'PAID', paidAt: new Date() } });
      }
      await tx.outboxEvent.create({
        data: {
          tenantId,
          eventType: DomainEvents.PAYMENT_SUCCEEDED,
          payload: {
            paymentId: payment.id,
            invoiceId: invoice.id,
            clientId: invoice.clientId,
            amount,
            invoicePaid: cents === due,
            ...(appointmentId ? { appointmentId } : {}),
          },
        },
      });
      return payment;
    });
  }
}
