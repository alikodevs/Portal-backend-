import {
  ConflictException,
  Body,
  Controller,
  Get,
  NotFoundException,
  Param,
  Patch,
  Post,
  Query,
  Req,
} from '@nestjs/common';
import { IsNumber, IsOptional, IsString, IsUUID } from 'class-validator';
import { PrismaService } from '../prisma/prisma.service';
import { portalFields } from '@workspace/common';
import { RequirePermission } from '@workspace/auth';
import { DomainEvents } from '@workspace/contracts';
import { remainingCents } from '../payments/settlement.service';
import { StripeStore } from '../payments/stripe-store';
import { connectAvailability } from '../payments/stripe-connect';

function invoiceView(invoice: Parameters<typeof remainingCents>[0] & { status: string }) {
  const collectible = ['DUE', 'OVERDUE'].includes(invoice.status);
  return { ...portalFields(invoice), remaining_cents: collectible ? Math.max(0, remainingCents(invoice)) : 0 };
}

class CreateInvoiceDto {
  @IsUUID() client_id!: string;
  @IsOptional() @IsUUID() matter_id?: string;
  @IsOptional() @IsUUID() payment_plan_id?: string;
  @IsOptional() @IsString() invoice_number?: string;
  @IsNumber() amount!: number;
  @IsOptional() @IsString() currency?: string;
  @IsOptional() @IsString() due_date?: string;
  @IsOptional() line_items?: unknown;
}

@Controller('api/invoices')
export class InvoicesController {
  constructor(private readonly prisma: PrismaService,private readonly store: StripeStore) {}

  private async views<T extends Parameters<typeof invoiceView>[0] & {id:string;stripeInvoiceId:string|null}>(tenant:string,invoices:T[]) {
    const setup=connectAvailability();
    if (!invoices.length || (!setup.available && !invoices.some(i=>i.stripeInvoiceId))) return invoices.map(invoiceView);
    const rows=await this.store.run(tenant,async db=>(await db.query(
      `SELECT a.resource,a.hosted_state,c.status FROM tenant_stripe_configs c
       LEFT JOIN stripe_attempts a ON a.config_id=c.id AND a.hosted_state IS NOT NULL AND a.resource=ANY($2::text[])
       WHERE c.tenant_id=$1 AND c.mode='TEST' AND c.connection_type='CONNECT'`,
      [tenant,invoices.map(i=>'invoice/'+i.id)])).rows);
    const states=new Map(rows.map(r=>[r.resource,r.hosted_state]));
    return invoices.map(invoice=>({...invoiceView(invoice),
      hosted_state:states.get('invoice/'+invoice.id) ?? null,
      hosted_available:setup.available && setup.webhookReady && rows[0]?.status==='ACTIVE',
    }));
  }

  private isClient(user: any): boolean {
    return user?.role === 'CLIENT' || user?.user_type === 'client';
  }

  @Get()
  async findAll(@Req() req: any, @Query('status') status?: string, @Query('client_id') clientId?: string) {
    const tenantId = req.user.tenant_id;
    const where: any = { tenantId };
    if (status) where.status = status;
    if (clientId) where.clientId = clientId;
    if (this.isClient(req.user)) where.clientId = req.user.id;

    const invoices = await this.prisma.invoice.findMany({
      where,
      include: { payments: true },
      orderBy: { createdAt: 'desc' },
    });
    return { success: true, count: invoices.length, data: await this.views(tenantId,invoices) };
  }

  @Get('cron-status')
  getCronStatus() {
    return {
      success: true,
      enabled: process.env.ENABLE_BULLMQ_WORKERS !== 'false',
      queue: 'billing.invoice-overdue',
      schedule: '*/15 * * * *',
    };
  }

  @Get(':id')
  async findOne(@Req() req: any, @Param('id') id: string) {
    const tenantId = req.user.tenant_id;
    const invoice = await this.prisma.invoice.findFirst({
      where: { id, tenantId, ...(this.isClient(req.user) ? { clientId: req.user.id } : {}) },
      include: { payments: true, paymentPlan: true },
    });
    if (!invoice) throw new NotFoundException('Invoice not found');
    return { success: true, data: (await this.views(tenantId,[invoice]))[0] };
  }

  @Post()
  @RequirePermission('manage_billing')
  async create(@Req() req: any, @Body() dto: CreateInvoiceDto) {
    const tenantId = req.user.tenant_id;
    const invoice = await this.prisma.$transaction(async (tx) => {
      const created = await tx.invoice.create({
        data: {
          tenantId,
          clientId: dto.client_id,
          matterId: dto.matter_id ?? null,
          paymentPlanId: dto.payment_plan_id ?? null,
          invoiceNumber: dto.invoice_number ?? `INV-${Date.now()}`,
          amount: dto.amount,
          currency: dto.currency ?? 'USD',
          dueDate: dto.due_date ? new Date(dto.due_date) : null,
          lineItems: (dto.line_items as any) ?? null,
        },
      });
      await tx.outboxEvent.create({
        data: {
          eventType: DomainEvents.INVOICE_CREATED,
          tenantId,
          payload: { invoiceId: created.id, clientId: created.clientId, amount: Number(created.amount) },
        },
      });
      return created;
    });

    return { success: true, data: portalFields(invoice) };
  }

  @Patch(':id/void')
  @RequirePermission('manage_billing')
  async voidInvoice(@Req() req: any, @Param('id') id: string) {
    const tenantId = req.user.tenant_id;
    const existing = await this.prisma.invoice.findFirst({ where: { id, tenantId } });
    if (!existing) throw new NotFoundException('Invoice not found');
    if (existing.stripeInvoiceId) throw new ConflictException('Review the hosted invoice in Stripe.');
    if (existing.status === 'PAID' || (await this.prisma.payment.count({ where: { invoiceId: id } }))) {
      throw new ConflictException('Cannot void an invoice with payment history');
    }

    const updated = await this.prisma.invoice.update({
      where: { id: existing.id },
      data: { status: 'VOID' },
    });
    return { success: true, data: updated };
  }
}
