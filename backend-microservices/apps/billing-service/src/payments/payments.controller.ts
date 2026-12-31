import {
  BadRequestException,
  Body,
  Controller,
  Get,
  ForbiddenException,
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
  @IsUUID() invoice_id!: string;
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
  async getStripeConfig(@Req() req: any) {
    const { id } = await publicFirm(req.headers);
    return this.stripeService.getConfig(id);
  }

  @Post('stripe/create-payment-intent')
  async createPaymentIntent(@Req() req: any, @Body() dto: CreatePaymentIntentDto) {
    const tenantId = req.user.tenant_id;
    if (!tenantId) throw new ForbiddenException();
    const invoice = await this.prisma.invoice.findFirst({
      where: {
        id: dto.invoice_id,
        tenantId,
        ...(req.user.user_type === 'client' || req.user.role === 'CLIENT' ? { clientId: req.user.id } : {}),
        status: { in: ['DUE', 'OVERDUE'] },
      },
      include: { payments: true },
    });
    if (!invoice) throw new NotFoundException();
    if (invoice.stripeInvoiceId) throw new BadRequestException('Use the hosted invoice to pay.');
    const cents = remainingCents(invoice);
    const currency = invoice.currency.toLowerCase();
    const data = await this.stripeService.createPaymentIntent(cents, currency, {
      kind: 'invoice',
      tenantId,
      invoiceId: invoice.id,
    });
    return { success: true, ...data, amount: cents / 100, currency };
  }

  @Public()
  @Post('stripe/public-booking-session')
  async createPublicBookingSession(@Req() req: any, @Body() dto: Record<string, unknown>) {
    return this.settlement.startBooking(req.headers, dto);
  }

  @Public()
  @Post('stripe/verify-session')
  async verifySession(@Req() req: any, @Body() body: { session_id: string }) {
    if (!body?.session_id) throw new BadRequestException('session_id is required');
    const { id } = await publicFirm(req.headers);
    return this.stripeService.sessionStatus(id, body.session_id);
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
    if (dto.provider && dto.provider.toUpperCase() !== 'MANUAL')
      throw new BadRequestException('Online payments require a signed event');
    const payment = await this.settlement.record({
      tenantId: req.user.tenant_id,
      invoiceId: dto.invoice_id,
      amount: dto.amount,
      provider: 'MANUAL',
      reference: dto.provider_payment_id,
    });
    return { success: true, data: portalFields(payment) };
  }
}
