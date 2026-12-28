import {
  Body,
  ConflictException,
  Controller,
  ForbiddenException,
  Get,
  NotFoundException,
  Param,
  Patch,
  Post,
  Put,
  Req,
} from '@nestjs/common';
import { IsEmail, IsIn, IsNumber, IsOptional, IsString, Max, Min, MinLength } from 'class-validator';
import * as bcrypt from 'bcryptjs';
import { randomBytes } from 'node:crypto';
import { Public, RequirePermission } from '../common/decorators/auth.decorators';
import { PrismaService } from '../prisma/prisma.service';
import { StripeConnectService } from './stripe-connect.service';
import { stripeMode } from '../common/stripe-config';
import { roundMoney } from './commission.service';

class UpdateDefaultCommissionDto {
  @IsNumber() @Min(0) @Max(100) default_commission_rate!: number;
}

class CreateAffiliateDto {
  @IsEmail() email!: string;
  @IsString() @MinLength(6) password!: string;
  @IsString() full_name!: string;
  @IsOptional() @IsNumber() @Min(0) @Max(100) commission_rate?: number;
  @IsOptional() @IsIn(['INSTANT_SPLIT', 'ADMIN_APPROVAL']) payout_mode?: 'INSTANT_SPLIT' | 'ADMIN_APPROVAL';
}

class UpdateAffiliateDto {
  @IsOptional() @IsNumber() @Min(0) @Max(100) commission_rate?: number;
  @IsOptional() @IsIn(['INSTANT_SPLIT', 'ADMIN_APPROVAL']) payout_mode?: 'INSTANT_SPLIT' | 'ADMIN_APPROVAL';
  @IsOptional() @IsIn(['ACTIVE', 'SUSPENDED']) status?: 'ACTIVE' | 'SUSPENDED';
}

class SalesRegistrationDto {
  @IsEmail() email!: string;
  @IsString() @MinLength(10) password!: string;
  @IsString() @MinLength(2) full_name!: string;
}

class RejectSalesRegistrationDto {
  @IsOptional() @IsString() @MinLength(3) rejection_reason?: string;
}

function recurringAmount(sub: {
  seats?: number;
  discountEndsAt?: Date | null;
  discountPercent?: number;
  interval?: string;
  unitPrice?: unknown;
  plan: { monthlyPrice: unknown; yearlyPrice?: unknown };
}) {
  const price = Number(
    sub.unitPrice ??
      (sub.interval === 'YEAR' ? (sub.plan.yearlyPrice ?? sub.plan.monthlyPrice) : sub.plan.monthlyPrice),
  );
  const discount = sub.discountEndsAt && sub.discountEndsAt < new Date() ? 0 : (sub.discountPercent ?? 0);
  return roundMoney(price * (sub.seats ?? 1) * (1 - discount / 100));
}
function generateReferralCode(): string {
  return `SERA-${randomBytes(3).toString('hex').toUpperCase()}`;
}

@Controller('api/platform')
export class AffiliatesController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly stripeConnect: StripeConnectService,
  ) {}

  @Public()
  @Post('public/sales/register')
  async registerSales(@Body() dto: SalesRegistrationDto) {
    const email = dto.email.trim().toLowerCase();
    const existingUser = await this.prisma.platformAdminUser.findUnique({ where: { email }, select: { id: true } });
    const existing = await this.prisma.salesRegistration.findUnique({ where: { email } });
    if (existingUser || existing?.status === 'APPROVED' || existing?.status === 'PENDING')
      return { success: true, status: 'PENDING', message: 'Your application is under review.' };
    const passwordHash = await bcrypt.hash(dto.password, 12);
    await this.prisma.salesRegistration.upsert({
      where: { email },
      update: {
        fullName: dto.full_name.trim(),
        passwordHash,
        status: 'PENDING',
        rejectionReason: null,
        reviewedAt: null,
        reviewedById: null,
      },
      create: { email, fullName: dto.full_name.trim(), passwordHash, status: 'PENDING' },
    });
    return { success: true, status: 'PENDING', message: 'Your application is under review.' };
  }

  @Get('admin/sales-registrations')
  @RequirePermission('manage_affiliates')
  async salesRegistrations() {
    const items = await this.prisma.salesRegistration.findMany({
      where: { status: 'PENDING' },
      select: { id: true, email: true, fullName: true, status: true, createdAt: true },
      orderBy: { createdAt: 'asc' },
    });
    return { success: true, items, total: items.length };
  }

  @Post('admin/sales-registrations/:id/approve')
  @RequirePermission('manage_affiliates')
  async approveSalesRegistration(@Param('id') id: string, @Req() req: any) {
    const registration = await this.prisma.salesRegistration.findUnique({ where: { id } });
    if (!registration || registration.status !== 'PENDING')
      throw new NotFoundException('Pending sales application not found.');
    const created = await this.prisma.$transaction(async (tx) => {
      const existing = await tx.platformAdminUser.findUnique({ where: { email: registration.email } });
      if (existing) throw new ConflictException('An account already exists for this email.');
      const user = await tx.platformAdminUser.create({
        data: {
          email: registration.email,
          fullName: registration.fullName,
          passwordHash: registration.passwordHash,
          role: 'SALES',
          status: 'ACTIVE',
        },
      });
      const setting = await tx.platformSetting.findUnique({ where: { key: 'affiliate_default_commission_rate' } });
      const rate = Number((setting?.value as { rate?: number } | null)?.rate ?? 15);
      const partner = await tx.affiliatePartner.create({
        data: {
          adminUserId: user.id,
          commissionRate: Number.isFinite(rate) ? rate : 15,
          referralCode: generateReferralCode(),
        },
      });
      await tx.salesRegistration.update({
        where: { id, status: 'PENDING' },
        data: { status: 'APPROVED', reviewedAt: new Date(), reviewedById: req.user.id },
      });
      return { id: user.id, partnerId: partner.id };
    });
    return { success: true, ...created };
  }

  @Post('admin/sales-registrations/:id/reject')
  @RequirePermission('manage_affiliates')
  async rejectSalesRegistration(@Param('id') id: string, @Body() dto: RejectSalesRegistrationDto, @Req() req: any) {
    const result = await this.prisma.salesRegistration.updateMany({
      where: { id, status: 'PENDING' },
      data: {
        status: 'REJECTED',
        rejectionReason: dto.rejection_reason?.trim() || 'Application was not approved.',
        reviewedAt: new Date(),
        reviewedById: req.user.id,
      },
    });
    if (!result.count) throw new NotFoundException('Pending sales application not found.');
    return { success: true };
  }

  private async getDefaultCommissionRate(): Promise<number> {
    const setting = await this.prisma.platformSetting.findUnique({
      where: { key: 'affiliate_default_commission_rate' },
    });
    const rate = Number((setting?.value as any)?.rate);
    return Number.isFinite(rate) ? rate : 15;
  }

  private async getPartnerForUser(adminUserId: string) {
    const partner = await this.prisma.affiliatePartner.findUnique({
      where: { adminUserId },
      include: { adminUser: { select: { id: true, email: true, fullName: true, role: true } } },
    });
    if (!partner) throw new NotFoundException('Affiliate partner profile not found');
    if (partner.status !== 'ACTIVE') throw new ForbiddenException('This sales profile is suspended.');
    return partner;
  }

  @Public()
  @Get('public/referral/:code')
  async validateReferralCode(@Param('code') code: string) {
    const partner = await this.prisma.affiliatePartner.findFirst({
      where: { referralCode: code.toUpperCase(), status: 'ACTIVE' },
      include: { adminUser: { select: { fullName: true } } },
    });
    if (!partner) throw new NotFoundException('Invalid or inactive referral code');
    return {
      success: true,
      valid: true,
      referral_code: partner.referralCode,
      sales_rep_name: partner.adminUser.fullName,
    };
  }

  @Get('sales/me')
  @RequirePermission('view_own_affiliates')
  async getMyAffiliateProfile(@Req() req: any) {
    const partner = await this.getPartnerForUser(req.user.id);
    const rate = Number(partner.commissionRate);

    const [referrals, commissions] = await Promise.all([
      this.prisma.referralAttribution.findMany({
        where: { affiliateId: partner.id },
        include: {
          firm: {
            include: {
              subscriptions: { where: { status: 'ACTIVE' }, include: { plan: true }, take: 1 },
            },
          },
        },
      }),
      this.prisma.affiliateCommission.findMany({ where: { affiliateId: partner.id } }),
    ]);

    const estimatedMonthlyCommission = roundMoney(
      referrals.reduce((sum, ref) => {
        const sub = ref.firm?.subscriptions?.[0];
        const monthlyPrice = sub ? recurringAmount(sub) : 0;
        return sum + (monthlyPrice * rate) / 100;
      }, 0),
    );

    const totalEarnedCommission = roundMoney(
      commissions
        .filter((c) => c.status !== 'REVERSED')
        .reduce((sum, c) => sum + Number(c.commissionAmount), 0),
    );

    const pendingCommission = roundMoney(
      commissions
        .filter((c) => c.status === 'PENDING' || c.status === 'APPROVED')
        .reduce((sum, c) => sum + Number(c.commissionAmount), 0),
    );

    return {
      success: true,
      data: {
        ...partner,
        commissionRate: rate,
        referralLink: `${process.env.FRONTEND_URL || 'https://practiceportal.alikohub.com'}/demo?ref=${encodeURIComponent(partner.referralCode)}`,
        kpis: {
          totalReferrals: referrals.length,
          convertedFirms: referrals.filter((r) => Boolean(r.firmId)).length,
          estimatedMonthlyCommission,
          totalEarnedCommission,
          pendingCommission,
        },
      },
    };
  }

  @Post('sales/referral-code/regenerate')
  @RequirePermission('manage_own_referrals')
  async regenerateReferralCode(@Req() req: any) {
    const partner = await this.getPartnerForUser(req.user.id);
    const updated = await this.prisma.affiliatePartner.update({
      where: { id: partner.id },
      data: { referralCode: generateReferralCode() },
    });
    return { success: true, data: updated };
  }

  @Post('sales/stripe/connect')
  @RequirePermission('manage_own_referrals')
  async connectStripe(@Req() req: any) {
    const partner = await this.getPartnerForUser(req.user.id);
    let stripeAccountId = partner.stripeAccountId;
    if (!stripeAccountId) {
      stripeAccountId = await this.stripeConnect.createExpressAccount(partner.adminUser.email);
      await this.prisma.affiliatePartner.update({ where: { id: partner.id }, data: { stripeAccountId } });
    }

    const baseUrl = (process.env.FRONTEND_URL || 'http://127.0.0.1:5173').replace(/\/$/, '');
    const url = await this.stripeConnect.createOnboardingLink(
      stripeAccountId,
      `${baseUrl}/platform/sales?refresh=1`,
      `${baseUrl}/platform/sales?connected=1`,
    );
    return { success: true, stripeAccountId, onboardingUrl: url };
  }

  @Get('sales/stripe/status')
  @RequirePermission('view_own_affiliates')
  async getStripeStatus(@Req() req: any) {
    const partner = await this.getPartnerForUser(req.user.id);
    const mode = stripeMode();
    if (!mode || !partner.stripeAccountId) {
      return { success: true, mode, connected: false, stripeOnboardingComplete: false };
    }
    const status = await this.stripeConnect.getAccountStatus(partner.stripeAccountId);
    if (status.onboardingComplete !== partner.stripeOnboardingComplete) {
      await this.prisma.affiliatePartner.update({
        where: { id: partner.id },
        data: { stripeOnboardingComplete: status.onboardingComplete },
      });
    }
    return { success: true, mode, connected: true, ...status, stripeOnboardingComplete: status.onboardingComplete };
  }

  @Get('sales/referrals')
  @RequirePermission('view_own_affiliates')
  async getMyReferrals(@Req() req: any) {
    const partner = await this.getPartnerForUser(req.user.id);
    const rate = Number(partner.commissionRate);

    const referrals = await this.prisma.referralAttribution.findMany({
      where: { affiliateId: partner.id },
      include: {
        lead: true,
        firm: {
          include: {
            subscriptions: { where: { status: 'ACTIVE' }, include: { plan: true }, take: 1 },
          },
        },
      },
      orderBy: { attributedAt: 'desc' },
    });

    const enriched = referrals.map((ref) => {
      const activeSub = ref.firm?.subscriptions?.[0] || null;
      const monthlyPrice = activeSub ? recurringAmount(activeSub) : 0;
      return {
        id: ref.id,
        referralCode: ref.referralCode,
        status: ref.status,
        attributedAt: ref.attributedAt,
        lead: ref.lead && {
          fullName: ref.lead.fullName,
          firmName: ref.lead.firmName,
          email: ref.lead.email,
          stage: ref.lead.status,
        },
        firm: ref.firm && { id: ref.firm.id, name: ref.firm.name, status: ref.firm.status },
        subscription: activeSub
          ? {
              planId: activeSub.planId,
              planName: activeSub.plan.name,
              monthlyPrice,
              commissionRate: rate,
              calculatedCommissionAmount: roundMoney((monthlyPrice * rate) / 100),
            }
          : null,
      };
    });

    return { success: true, count: enriched.length, data: enriched };
  }

  @Get('sales/commissions')
  @RequirePermission('view_own_commissions')
  async getMyCommissions(@Req() req: any) {
    const partner = await this.getPartnerForUser(req.user.id);
    const commissions = await this.prisma.affiliateCommission.findMany({
      where: { affiliateId: partner.id },
      include: { firm: { select: { id: true, name: true, slug: true } }, platformInvoice: true },
      orderBy: { createdAt: 'desc' },
    });
    return { success: true, count: commissions.length, data: commissions };
  }

  @Put('admin/affiliates/settings/commission')
  @RequirePermission('manage_affiliates')
  async setDefaultCommission(@Body() dto: UpdateDefaultCommissionDto) {
    const setting = await this.prisma.platformSetting.upsert({
      where: { key: 'affiliate_default_commission_rate' },
      update: { value: { rate: dto.default_commission_rate } },
      create: { key: 'affiliate_default_commission_rate', value: { rate: dto.default_commission_rate } },
    });
    return { success: true, data: setting };
  }

  @Get('admin/affiliates')
  @RequirePermission('manage_affiliates')
  async listAffiliates() {
    const affiliates = await this.prisma.affiliatePartner.findMany({
      include: {
        adminUser: { select: { id: true, email: true, fullName: true, role: true } },
        _count: { select: { referrals: true } },
      },
      orderBy: { createdAt: 'desc' },
    });
    return { success: true, count: affiliates.length, data: affiliates };
  }

  @Post('admin/affiliates')
  @RequirePermission('manage_affiliates')
  async createAffiliate(@Body() dto: CreateAffiliateDto) {
    const defaultRate = await this.getDefaultCommissionRate();
    const rate = dto.commission_rate ?? defaultRate;
    const passwordHash = await bcrypt.hash(dto.password, 10);

    const created = await this.prisma.$transaction(async (tx) => {
      const adminUser = await tx.platformAdminUser.create({
        data: { email: dto.email.toLowerCase(), passwordHash, fullName: dto.full_name, role: 'SALES' },
      });
      const partner = await tx.affiliatePartner.create({
        data: {
          adminUserId: adminUser.id,
          referralCode: generateReferralCode(),
          commissionRate: rate,
          payoutMode: dto.payout_mode || 'ADMIN_APPROVAL',
        },
      });
      return {
        adminUser: {
          id: adminUser.id,
          email: adminUser.email,
          fullName: adminUser.fullName,
          role: adminUser.role,
        },
        partner,
      };
    });

    return { success: true, data: created };
  }

  @Patch('admin/affiliates/:id')
  @RequirePermission('manage_affiliates')
  async updateAffiliate(@Param('id') id: string, @Body() dto: UpdateAffiliateDto) {
    const existing = await this.prisma.affiliatePartner.findUnique({ where: { id } });
    if (!existing) throw new NotFoundException('Affiliate partner not found');

    const updated = await this.prisma.affiliatePartner.update({
      where: { id },
      data: {
        ...(dto.commission_rate !== undefined ? { commissionRate: dto.commission_rate } : {}),
        ...(dto.payout_mode ? { payoutMode: dto.payout_mode } : {}),
        ...(dto.status ? { status: dto.status } : {}),
      },
    });
    return { success: true, data: updated };
  }

  @Get('admin/commissions')
  @RequirePermission('approve_commissions')
  async commissions() {
    const data = await this.prisma.affiliateCommission.findMany({
      select: {
        id: true,
        affiliateId: true,
        status: true,
        commissionAmount: true,
        createdAt: true,
        firm: { select: { name: true } },
        affiliate: { select: { stripeOnboardingComplete: true, adminUser: { select: { fullName: true } } } },
      },
      orderBy: { createdAt: 'desc' },
    });
    return { data, stripeMode: stripeMode(), defaultRate: await this.getDefaultCommissionRate() };
  }

  @Patch('admin/commissions/:id/approve')
  @RequirePermission('approve_commissions')
  async approveCommission(@Param('id') id: string) {
    const existing = await this.prisma.affiliateCommission.findUnique({ where: { id } });
    if (!existing) throw new NotFoundException('Commission not found');
    const updated = await this.prisma.affiliateCommission.update({
      where: { id, status: 'PENDING' },
      data: { status: 'APPROVED' },
    });
    return { success: true, data: updated };
  }

  @Patch('admin/commissions/:id/pay')
  @RequirePermission('approve_commissions')
  async payCommission(@Param('id') id: string, @Body() body: { payout_reference?: string }) {
    const commission = await this.prisma.affiliateCommission.findUnique({
      where: { id },
      include: { affiliate: true },
    });
    if (!commission) throw new NotFoundException('Commission not found');
    if (commission.status === 'PAID') return { success: true, data: commission };

    if (commission.status !== 'APPROVED' || commission.affiliate.status !== 'ACTIVE')
      throw new ConflictException('Approve an active partner commission first.');
    if (!commission.affiliate.stripeAccountId || !commission.affiliate.stripeOnboardingComplete)
      throw new ConflictException('Connect Stripe payouts before paying.');
    let stripeTransferId = commission.stripeTransferId;
    if (
      commission.affiliate.stripeAccountId &&
      commission.affiliate.stripeOnboardingComplete &&
      !stripeTransferId
    ) {
      const transfer = await this.stripeConnect.createTransfer({
        amountCents: Math.round(Number(commission.commissionAmount) * 100),
        destinationAccountId: commission.affiliate.stripeAccountId,
        transferGroup: commission.platformInvoiceId,
        metadata: { commissionId: commission.id },
      });
      stripeTransferId = transfer.transferId;
    }

    const updated = await this.prisma.affiliateCommission.update({
      where: { id, status: 'APPROVED' },
      data: {
        status: 'PAID',
        stripeTransferId,
        payoutReference: body?.payout_reference || stripeTransferId || null,
        paidAt: new Date(),
      },
    });
    return { success: true, data: updated };
  }

  @Post('admin/commissions/:id/reverse')
  @RequirePermission('approve_commissions')
  async reverseCommission(@Param('id') id: string) {
    const commission = await this.prisma.affiliateCommission.findUnique({ where: { id } });
    if (!commission) throw new NotFoundException('Commission not found');
    if (commission.status === 'REVERSED') return { success: true, data: commission };
    if (commission.status === 'PAID' && !commission.stripeTransferId)
      throw new ConflictException('No Stripe transfer is linked.');
    if (commission.stripeTransferId) {
      await this.stripeConnect.reverseTransfer(commission.stripeTransferId);
    }
    const updated = await this.prisma.affiliateCommission.update({
      where: { id },
      data: { status: 'REVERSED' },
    });
    return { success: true, data: updated };
  }
}
