import { BadRequestException, Body, Controller, Get, NotFoundException, Post, Query } from '@nestjs/common';
import { IsOptional, IsString, IsUUID } from 'class-validator';
import { RequirePermission } from '../common/decorators/auth.decorators';
import { PrismaService } from '../prisma/prisma.service';
import { StripeBillingService } from './stripe-billing.service';

class CreateSubCheckoutDto {
  @IsUUID() firm_id!: string;
  @IsUUID() plan_id!: string;
  @IsString() email!: string;
  @IsString() success_url!: string;
  @IsString() cancel_url!: string;
}

class BillingPortalDto {
  @IsUUID() firm_id!: string;
  @IsOptional() @IsString() return_url?: string;
}

@Controller('api/platform/billing')
export class BillingController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly stripeBilling: StripeBillingService,
  ) {}

  @Post('checkout')
  @RequirePermission('manage_platform_firms')
  async createCheckout(@Body() dto: CreateSubCheckoutDto) {
    const [firm, plan] = await Promise.all([
      this.prisma.platformFirm.findUnique({ where: { id: dto.firm_id } }),
      this.prisma.platformPlan.findUnique({ where: { id: dto.plan_id } }),
    ]);
    if (!firm) throw new NotFoundException('Firm not found');
    if (!plan || !plan.stripePriceId) throw new BadRequestException('Plan has no Stripe price configured');

    const customerId = await this.stripeBilling.ensureCustomer(dto.email, firm.name, firm.stripeCustomerId);
    if (customerId !== firm.stripeCustomerId) {
      await this.prisma.platformFirm.update({ where: { id: firm.id }, data: { stripeCustomerId: customerId } });
    }

    const session = await this.stripeBilling.createSubscriptionCheckout({
      customerId,
      priceId: plan.stripePriceId,
      successUrl: dto.success_url,
      cancelUrl: dto.cancel_url,
      metadata: { firmId: firm.id, planId: plan.id },
    });
    return { success: true, ...session };
  }

  @Post('portal')
  @RequirePermission('manage_platform_firms')
  async createPortal(@Body() dto: BillingPortalDto) {
    const firm = await this.prisma.platformFirm.findUnique({ where: { id: dto.firm_id } });
    if (!firm || !firm.stripeCustomerId) {
      throw new BadRequestException('Firm has no Stripe customer record');
    }
    const returnUrl = dto.return_url || `${process.env.FRONTEND_URL || 'https://practiceportal.alikohub.com'}/settings/billing`;
    const portal = await this.stripeBilling.createBillingPortalSession(firm.stripeCustomerId, returnUrl);
    return { success: true, ...portal };
  }

  @Get('subscription')
  @RequirePermission('manage_platform_firms')
  async getSubscription(@Query('firm_id') firmId: string) {
    if (!firmId) throw new BadRequestException('firm_id is required');
    const firm = await this.prisma.platformFirm.findUnique({
      where: { id: firmId },
      include: {
        subscriptions: { include: { plan: true }, orderBy: { createdAt: 'desc' }, take: 1 },
        invoices: { orderBy: { createdAt: 'desc' }, take: 10 },
      },
    });
    if (!firm) throw new NotFoundException('Firm not found');
    return {
      success: true,
      data: {
        firmStatus: firm.status,
        subscription: firm.subscriptions[0] || null,
        invoices: firm.invoices,
      },
    };
  }
}
