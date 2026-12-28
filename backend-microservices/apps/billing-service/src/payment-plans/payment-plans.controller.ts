import { Body, Controller, Get, Post, Req } from '@nestjs/common';
import { IsNumber, IsOptional, IsString, IsUUID } from 'class-validator';
import { PrismaService } from '../prisma/prisma.service';

import { portalFields } from '@workspace/common';
import { RequirePermission } from '@workspace/auth';

class CreatePaymentPlanDto {
  @IsUUID() client_id!: string;
  @IsOptional() @IsUUID() matter_id?: string;
  @IsNumber() total_amount!: number;
  @IsNumber() monthly_amount!: number;
  @IsNumber() number_of_months!: number;
  @IsString() billing_start_date!: string;
}

@Controller('api/payments')
export class PaymentPlansController {
  constructor(private readonly prisma: PrismaService) {}

  @Get('plans')
  async getPlans(@Req() req: any) {
    const tenantId = req.user?.tenant_id || req.headers['x-tenant-id'];
    const plans = await this.prisma.paymentPlan.findMany({
      where: { tenantId, ...(req.user?.role === 'CLIENT' ? { clientId: req.user.id } : {}) },
      include: { invoices: true },
      orderBy: { createdAt: 'desc' },
    });
    return { success: true, count: plans.length, data: plans.map(portalFields) };
  }

  @Post('plans')
  @RequirePermission('manage_billing')
  async createPlan(@Req() req: any, @Body() dto: CreatePaymentPlanDto) {
    const tenantId = req.user?.tenant_id || req.headers['x-tenant-id'];
    const plan = await this.prisma.paymentPlan.create({
      data: {
        tenantId,
        clientId: dto.client_id,
        matterId: dto.matter_id ?? null,
        totalAmount: dto.total_amount,
        monthlyAmount: dto.monthly_amount,
        numberOfMonths: dto.number_of_months,
        billingStartDate: new Date(dto.billing_start_date),
        createdBy: req.user?.id ?? null,
      },
    });
    return { success: true, data: portalFields(plan) };
  }

  @Get('reminders')
  async getReminders(@Req() req: any) {
    const tenantId = req.user?.tenant_id || req.headers['x-tenant-id'];
    const reminders = await this.prisma.paymentReminder.findMany({
      where: { tenantId, ...(req.user?.role === 'CLIENT' ? { clientId: req.user.id } : {}) },
      orderBy: { scheduledDate: 'asc' },
    });
    return { success: true, count: reminders.length, data: reminders.map(portalFields) };
  }
}
