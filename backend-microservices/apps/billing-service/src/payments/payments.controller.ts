import {
  BadRequestException,
  Body,
  Controller,
  Get,
  Headers,
  NotFoundException,
  Param,
  Post,
  Req,
} from '@nestjs/common';
import { IsNumber, IsOptional, IsString, IsUUID } from 'class-validator';
import { Public, RequirePermission } from '@workspace/auth';
import { remainingCents, SettlementService } from './settlement.service';
import { publicFirm, portalFields } from '@workspace/common';
import { PrismaService } from '../prisma/prisma.service';
import { StripeService } from './stripe.service';

class RecordPaymentDto {
  @IsUUID() invoice_id!: string;
  @IsNumber() amount!: number;
  @IsOptional() @IsString() provider?: string;
  @IsOptional() @IsString() provider_payment_id?: string;
}

class CreatePaymentIntentDto {
  @IsNumber() amount!: number;
  @IsOptional() @IsString() currency?: string;
  @IsOptional() @IsString() email?: string;
  @IsOptional() @IsUUID() invoice_id?: string;
}

@Controller('api/payments')
export class PaymentsController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly settlement: SettlementService,
    private readonly stripeService: StripeService,
  ) {}

  @Public()
  @Get('stripe/config')
  getStripeConfig() {
    return this.stripeService.getConfig();
  }

  @Public()
  @Post('stripe/create-payment-intent')
  async createPaymentIntent(@Req() req: any, @Body() dto: CreatePaymentIntentDto) {
    const { id: tenantId } = await publicFirm(req.headers);
    let cents = Math.round(dto.amount * 100);
    let currency = 'usd';
    if (dto.invoice_id) {
      const invoice = await this.prisma.invoice.findFirst({
        where: { tenantId, id: dto.invoice_id, status: { in: ['DUE', 'OVERDUE'] } },
        include: { payments: true },
      });
      if (!invoice) throw new NotFoundException('Invoice unavailable');
      cents = remainingCents(invoice);
      currency = invoice.currency.toLowerCase();
    }
    if (!Number.isSafeInteger(cents) || cents < 50) throw new BadRequestException('Invalid payment amount');
    const metadata = dto.invoice_id
      ? { tenantId, invoiceId: dto.invoice_id }
      : { tenantId, kind: 'inline-booking', email: dto.email?.toLowerCase() || '' };
    const data = await this.stripeService.createPaymentIntent(cents, currency, metadata);
    return { success: true, ...data, amount: cents / 100, currency };
  }

  @Public()
  @Post('stripe/public-booking-session')
  async createPublicBookingSession(@Req() req: any, @Body() dto: Record<string, unknown>) {
    return this.settlement.startBooking(req.headers, dto);
  }

  @Public()
  @Post('stripe/verify-session')
  async verifySession(@Body() body: { session_id: string }) {
    if (!body?.session_id) throw new BadRequestException('session_id is required');
    const session = await this.stripeService.retrieveSession(body.session_id);
    const data = await this.settlement.fulfill(session);
    return { success: true, payment_status: session.payment_status, status: session.status, data };
  }

  @Public()
  @Post('stripe/webhook')
  async stripeWebhook(@Headers('stripe-signature') sig: string, @Req() req: any) {
    if (!req.rawBody || !sig) throw new BadRequestException('Missing Stripe signature or payload');
    const event = this.stripeService.constructWebhookEvent(req.rawBody, sig);
    if (event.type === 'checkout.session.completed' || event.type === 'checkout.session.async_payment_succeeded') {
      await this.settlement.fulfill(event.data.object);
    } else if (
      event.type === 'checkout.session.expired' ||
      event.type === 'checkout.session.async_payment_failed'
    ) {
      await this.settlement.expire(event.data.object);
    } else if (event.type === 'payment_intent.succeeded') {
      const intent = event.data.object;
      const { invoiceId, tenantId } = intent.metadata || {};
      if (invoiceId && tenantId) {
        await this.settlement.record({
          tenantId,
          invoiceId,
          reference: intent.id,
          provider: 'STRIPE',
          amount: intent.amount_received / 100,
          currency: intent.currency,
        });
      }
    }
    return { received: true };
  }

  private scope(req: any) {
    return {
      tenantId: req.user.tenant_id,
      ...(req.user.role === 'CLIENT' || req.user.user_type === 'client'
        ? { invoice: { clientId: req.user.id } }
        : {}),
    };
  }

  @Get()
  async findAll(@Req() req: any) {
    const payments = await this.prisma.payment.findMany({
      where: this.scope(req),
      include: { invoice: true },
      orderBy: { paidAt: 'desc' },
    });
    return { success: true, count: payments.length, data: payments.map(portalFields) };
  }

  @Get(':id')
  async findOne(@Req() req: any, @Param('id') id: string) {
    const payment = await this.prisma.payment.findFirst({
      where: { id, ...this.scope(req) },
      include: { invoice: true },
    });
    if (!payment) throw new NotFoundException('Payment not found');
    return { success: true, data: portalFields(payment) };
  }

  @Post()
  @RequirePermission('manage_billing')
  async recordPayment(@Req() req: any, @Body() dto: RecordPaymentDto) {
    const payment = await this.settlement.record({
      tenantId: req.user.tenant_id,
      invoiceId: dto.invoice_id,
      amount: dto.amount,
      provider: dto.provider || 'MANUAL',
      reference: dto.provider_payment_id,
    });
    return { success: true, data: portalFields(payment) };
  }
}
