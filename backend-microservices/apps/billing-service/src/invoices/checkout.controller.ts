import {
  ForbiddenException,
  Headers,
  BadRequestException,
  Body,
  ConflictException,
  Controller,
  Delete,
  Get,
  Header,
  NotFoundException,
  Param,
  Post,
  Put,
  Req,
} from '@nestjs/common';
import { IsDateString, IsNumber, IsOptional, IsString, isUUID, Min } from 'class-validator';
import { Public, RequirePermission } from '@workspace/auth';
import { bookingKey, portalFields } from '@workspace/common';
import { PrismaService } from '../prisma/prisma.service';
import { StripeService } from '../payments/stripe.service';
import { frontendUrl, remainingCents, SettlementService } from '../payments/settlement.service';
import { HostedInvoices } from './hosted-invoices';
import { resolveHostedReview } from './hosted-review';
import { StripeAdmin } from '../payments/stripe-admin';

class InvoiceUpdate {
  @IsOptional() @IsNumber({ maxDecimalPlaces: 2 }) @Min(0) amount?: number;
  @IsOptional() @IsDateString() due_date?: string;
  @IsOptional() @IsString() invoice_number?: string;
  @IsOptional() line_items?: unknown;
  @IsOptional() @IsString() status?: string;
}

function html(value: unknown) {
  return String(value).replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');
}

@Controller('api/invoices')
export class CheckoutController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly stripe: StripeService,
  ) {}

  private async lookup(user: any, id: string | undefined) {
    if (!id || !isUUID(id)) throw new BadRequestException('Invoice ID required');
    const client = user.role === 'CLIENT' || user.user_type === 'client';
    const invoice = await this.prisma.invoice.findFirst({
      where: { id, tenantId: user.tenant_id, ...(client ? { clientId: user.id } : {}) },
      include: { payments: true },
    });
    if (!invoice) throw new NotFoundException('Invoice not found');
    return invoice;
  }

  @Post(':id/stripe/draft')
  @RequirePermission('manage_billing')
  async draft(@Req() req: any, @Param('id') id: string) {
    if (req.user.user_type !== 'staff' || req.user.aal !== 'aal2') throw new ForbiddenException();
    return new HostedInvoices(this.stripe,this.prisma).draft(await this.lookup(req.user,id));
  }

  @Post(':id/stripe/publish')
  @RequirePermission('manage_billing')
  async publish(@Req() req: any, @Param('id') id: string) {
    if (req.user.user_type !== 'staff' || req.user.aal !== 'aal2') throw new ForbiddenException();
    return new HostedInvoices(this.stripe,this.prisma).publish(await this.lookup(req.user,id));
  }

  @Post(':id/stripe/resolve-review')
  @Header('Cache-Control', 'no-store')
  @RequirePermission('manage_billing')
  async resolveReview(@Req() req: any, @Param('id') id: string, @Body() body: { code: string }) {
    if (!isUUID(id)) throw new BadRequestException('Invoice ID required');
    const store = this.stripe.store;
    const tenant = await new StripeAdmin(store).authorize(req, body?.code, 'invoice-review-check:' + id);
    const invoice = await this.lookup(req.user, id);
    if (invoice.tenantId !== tenant) throw new ForbiddenException();
    return resolveHostedReview(store, invoice, req.user.id);
  }

  @Post(['checkout', ':id/checkout'])
  @Header('Cache-Control','no-store')
  async checkout(@Req() req: any, @Param('id') id: string, @Body() body?: { invoice_id?: string }) {
    const invoice = await this.lookup(req.user, id || body?.invoice_id);
    const amountCents = remainingCents(invoice);
    if (amountCents <= 0 || !['DUE', 'OVERDUE'].includes(invoice.status)) {
      throw new ConflictException('No outstanding balance');
    }
    if (invoice.stripeInvoiceId) {
      if (req.user.user_type !== 'client' || req.user.id !== invoice.clientId) throw new ForbiddenException();
      return new HostedInvoices(this.stripe,this.prisma).checkout(invoice);
    }
    const base = frontendUrl() + '/client/payments?invoice=' + invoice.id;
    const result = await this.stripe.createCheckoutSession({
      amountCents,
      currency: invoice.currency.toLowerCase(),
      description: 'Invoice ' + (invoice.invoiceNumber || invoice.id),
      successUrl: base + '&paid=1&session_id={CHECKOUT_SESSION_ID}',
      cancelUrl: base + '&canceled=1',
      metadata: {
        kind: 'invoice',
        invoiceId: invoice.id,
        tenantId: invoice.tenantId,
        amountCents: String(amountCents),
      },
    });
    await this.prisma.invoice.update({
      where: { id: invoice.id },
      data: { stripeCheckoutSessionId: result.sessionId },
    });
    return { success: true, mode: 'stripe', ...result };
  }

  // Printable receipt or outstanding statement.
  @Get(':id/receipt')
  @Header('Content-Type', 'text/html; charset=utf-8')
  @Header('Content-Disposition', 'inline; filename="receipt.html"')
  async receipt(@Req() req: any, @Param('id') id: string) {
    const invoice = await this.lookup(req.user, id);
    const number = html(invoice.invoiceNumber || invoice.id);
    const money = (value: unknown) => html(invoice.currency) + ' ' + Number(value).toFixed(2);
    const payments = invoice.payments
      .map(
        (p) =>
          '<tr><td>' +
          p.paidAt.toISOString().slice(0, 10) +
          '</td><td>' +
          html(p.provider || 'Manual') +
          '</td><td>' +
          p.status +
          '</td><td>' +
          money(p.amount) +
          '</td></tr>',
      )
      .join('');
    return `<!doctype html><html><head><meta charset="utf-8"><title>Invoice ${number}</title>
      <style>body{max-width:720px;margin:3em auto;font:16px system-ui;color:#17263a}table{width:100%;text-align:left}td,th{padding:.6em;border-bottom:1px solid #ccd}</style></head>
      <body><h1>${invoice.status === 'PAID' ? 'Payment receipt' : 'Invoice statement'}</h1><p>Invoice ${number} &middot; ${invoice.status}</p>
      <p>Total ${money(invoice.amount)}</p><table><thead><tr><th>Date</th><th>Method</th><th>Status</th><th>Amount</th></tr></thead>
      <tbody>${payments}</tbody></table><h2>Balance ${money(invoice.status === 'VOID' ? 0 : remainingCents(invoice) / 100)}</h2></body></html>`;
  }

  @Put(':id')
  @RequirePermission('manage_billing')
  async update(@Req() req: any, @Param('id') id: string, @Body() dto: InvoiceUpdate) {
    const invoice = await this.lookup(req.user, id);
    if (invoice.stripeInvoiceId) throw new ConflictException('This invoice is managed by Stripe.');
    if (dto.status && !['DUE', 'OVERDUE', 'VOID'].includes(dto.status)) {
      throw new BadRequestException('Use payments to settle an invoice');
    }
    if (invoice.status === 'VOID' || invoice.status === 'PAID' || invoice.payments.length > 0) {
      throw new ConflictException('Cannot change a closed invoice or alter recorded payments');
    }
    const updated = await this.prisma.invoice.update({
      where: { id, tenantId: invoice.tenantId, status: invoice.status, payments: { none: {} } },
      data: {
        amount: dto.amount ?? undefined,
        invoiceNumber: dto.invoice_number ?? undefined,
        status: dto.status as 'DUE' | 'OVERDUE' | 'VOID' | undefined,
        dueDate: dto.due_date ? new Date(dto.due_date) : undefined,
        lineItems: dto.line_items as any,
      },
    });
    return { success: true, data: portalFields(updated) };
  }

  @Delete(':id')
  @RequirePermission('manage_billing')
  async remove(@Req() req: any, @Param('id') id: string) {
    const invoice = await this.lookup(req.user, id);
    const deleted = await this.prisma.invoice.deleteMany({
      where: {
        id,
        tenantId: invoice.tenantId,
        status: { not: 'PAID' },
        payments: { none: {} },
        stripeCheckoutSessionId: null,
        stripeInvoiceId: null,
      },
    });
    if (!deleted.count) throw new ConflictException('Cannot delete an invoice with checkout or payment history');
    return { success: true };
  }
}

@Public()
@Controller('internal/appointments')
export class AppointmentBillingController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly stripe: StripeService,
    private readonly settlements: SettlementService,
  ) {}

  @Post('inline')
  async inline(
    @Headers('x-service-key') key: string,
    @Body()
    data: {
      tenantId: string;
      email: string;
      intentId: string;
      amountCents: number;
      appointmentId?: string;
      clientId?: string;
    },
  ) {
    if (key !== bookingKey()) throw new ForbiddenException();
    throw new BadRequestException('Use hosted booking checkout');
  }

  @Post('checkout')
  async checkout(
    @Headers('x-service-key') key: string,
    @Body()
    data: {
      tenantId: string;
      appointmentId: string;
      invoiceId?: string;
      clientId?: string;
      amountCents: number;
      email?: string;
    },
  ) {
    if (key !== bookingKey()) throw new ForbiddenException();
    const { tenantId, appointmentId, invoiceId, clientId, amountCents } = data;
    if (!tenantId || !appointmentId || !Number.isSafeInteger(amountCents) || amountCents < 50) {
      throw new BadRequestException('Invalid appointment payment');
    }
    if (invoiceId) {
      const invoice = await this.prisma.invoice.findFirst({
        where: { id: invoiceId, tenantId },
        include: { payments: true },
      });
      if (!invoice || !['DUE', 'OVERDUE'].includes(invoice.status) || remainingCents(invoice) !== amountCents) {
        throw new ConflictException('Check the linked invoice balance before checkout');
      }
    }
    const base = frontendUrl() + '/client/appointments?appointment=' + appointmentId;
    const session = await this.stripe.createCheckoutSession({
      description: 'Consultation',
      amountCents,
      customerEmail: data.email,
      successUrl: base + '&paid=1&session_id={CHECKOUT_SESSION_ID}',
      cancelUrl: base + '&canceled=1',
      metadata: {
        kind: 'appointment',
        tenantId,
        appointmentId,
        amountCents: String(amountCents),
        ...(invoiceId ? { invoiceId } : {}),
        ...(clientId ? { clientId } : {}),
      },
    });
    return { success: true, mode: 'stripe', ...session };
  }

  @Post('refund')
  async refund(
    @Headers('x-service-key') key: string,
    @Body()
    data: {
      tenantId: string;
      appointmentId: string;
      paymentId: string;
      invoiceId: string;
    },
  ) {
    if (key !== bookingKey()) throw new ForbiddenException();
    const { tenantId, appointmentId, paymentId, invoiceId } = data;
    if (!tenantId || !appointmentId || !paymentId || !invoiceId) throw new BadRequestException();
    const payment = await this.prisma.payment.findFirst({
      where: { id: paymentId, tenantId, invoiceId, provider: 'STRIPE' },
    });
    if (!payment?.providerPaymentId?.startsWith('pi_'))
      throw new ConflictException('Manual refund review required');
    if (payment.status === 'REFUNDED') return { status: 'REFUNDED' };
    const refund = await this.stripe.refundAppointment(tenantId, payment.providerPaymentId, appointmentId);
    if (refund.status !== 'succeeded') return { status: 'REFUND_PENDING' };
    await this.prisma.payment.update({ where: { id: paymentId }, data: { status: 'REFUNDED' } });
    return { status: 'REFUNDED' };
  }
}
