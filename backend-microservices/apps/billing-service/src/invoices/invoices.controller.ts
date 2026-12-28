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
  constructor(private readonly prisma: PrismaService) {}

  private isClient(user: any): boolean {
    return user?.role === 'CLIENT' || user?.user_type === 'client';
  }

  @Get()
  async findAll(@Req() req: any, @Query('status') status?: string, @Query('client_id') clientId?: string) {
    const tenantId = req.user?.tenant_id || req.headers['x-tenant-id'];
    const where: any = { tenantId };
    if (status) where.status = status;
    if (clientId) where.clientId = clientId;
    if (this.isClient(req.user)) where.clientId = req.user.id;

    const invoices = await this.prisma.invoice.findMany({
      where,
      include: { payments: true },
      orderBy: { createdAt: 'desc' },
    });
    return { success: true, count: invoices.length, data: invoices.map(portalFields) };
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
    const tenantId = req.user?.tenant_id || req.headers['x-tenant-id'];
    const invoice = await this.prisma.invoice.findFirst({
      where: { id, tenantId, ...(this.isClient(req.user) ? { clientId: req.user.id } : {}) },
      include: { payments: true, paymentPlan: true },
    });
    if (!invoice) throw new NotFoundException('Invoice not found');
    return { success: true, data: portalFields(invoice) };
  }

  @Post()
  @RequirePermission('manage_billing')
  async create(@Req() req: any, @Body() dto: CreateInvoiceDto) {
    const tenantId = req.user?.tenant_id || req.headers['x-tenant-id'];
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
    const tenantId = req.user?.tenant_id || req.headers['x-tenant-id'];
    const existing = await this.prisma.invoice.findFirst({ where: { id, tenantId } });
    if (!existing) throw new NotFoundException('Invoice not found');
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
