import {
  BadRequestException,
  Body,
  ConflictException,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  Put,
  Query,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { listOrder, wantsPage } from './list-order';
import { Interval } from '@nestjs/schedule';
import { z } from 'zod';
import { RequirePermission } from '../common/decorators/auth.decorators';
import { PrismaService } from '../prisma/prisma.service';
import { MailService } from '../mail/mail.service';
import { TenantSyncService } from '../sync/tenant-sync.service';
import { StripeBillingService } from '../billing/stripe-billing.service';
import {
  date,
  firmSelect,
  invoiceView,
  like,
  paging,
  overdueWhere,
  planView,
  settings,
  siteUrl,
  stripeStatus,
  subscriptionView,
  text,
  validateSeats,
} from './common';

const price = z.number().nonnegative().max(999999).multipleOf(0.01);
const planFields = z.object({
  code: text.max(64).regex(/^[\w-]+$/),
  name: text.max(120),
  monthlyPrice: price,
  yearlyPrice: price,
  tagline: z.string().max(300),
  highlight: z.boolean(),
  sortOrder: z.number().int(),
  minSeats: z.number().int().positive(),
  maxSeats: z.number().int().positive().nullable(),
  status: z.enum(['ACTIVE', 'COMING_SOON', 'ARCHIVED']),
  features: z.array(text).max(80),
});
const subscription = z.object({
  planId: z.string().uuid(),
  interval: z.enum(['YEAR', 'MONTH']),
  seats: z.number().int().min(1).max(100000),
});
const active = { notIn: ['CANCELED', 'CANCELLED'] };
const newest = { createdAt: 'desc' as const };
function planData(data: z.infer<typeof planFields>) {
  if (data.maxSeats && data.maxSeats < data.minSeats)
    throw new BadRequestException('Maximum seats must be at least the minimum.');
  const { code, features, status, ...fields } = data;
  return {
    ...fields,
    key: code,
    displayFeatures: features,
    active: status === 'ACTIVE',
    comingSoon: status === 'COMING_SOON',
  };
}

@Controller('api/platform/admin')
@RequirePermission('manage_billing')
export class AdminBillingController {
  constructor(
    private readonly db: PrismaService,
    private readonly stripe: StripeBillingService,
    private readonly sync: TenantSyncService,
    private readonly mail: MailService,
  ) {}

  @Get('plans')
  @RequirePermission('view_platform_plans')
  async plans() {
    const list = await this.db.platformPlan.findMany({
      orderBy: [{ sortOrder: 'asc' }, { monthlyPrice: 'asc' }],
      include: { _count: { select: { subscriptions: { where: { status: active } } } } },
    });
    return {
      items: list.map((p) => ({ ...planView(p), subscriptions: p._count.subscriptions })),
      ...stripeStatus(),
      success: true,
      count: list.length,
      data: list,
    };
  }

  @Post('plans')
  async addPlan(@Body() body: unknown) {
    if (body && typeof body === 'object' && 'monthly_price' in body) {
      const input = z
        .object({
          key: text.max(64),
          name: text.max(120),
          monthly_price: price,
          stripe_price_id: text.optional(),
          features: z.record(z.union([z.string(), z.number(), z.boolean()])).optional(),
        })
        .parse(body);
      const data = await this.db.platformPlan.create({
        data: {
          key: input.key,
          name: input.name,
          monthlyPrice: input.monthly_price,
          stripePriceId: input.stripe_price_id,
          features: input.features,
        },
      });
      return { success: true, data };
    }
    return planView(await this.db.platformPlan.create({ data: planData(planFields.parse(body)) }));
  }

  @Patch('plans/:id')
  async editPlan(@Param('id') id: string, @Body() body: unknown) {
    const old = await this.db.platformPlan.findUniqueOrThrow({ where: { id } });
    const data = planData(planFields.parse({ ...planView(old), ...planFields.partial().parse(body) }));
    const changed =
      data.monthlyPrice !== Number(old.monthlyPrice) ||
      data.yearlyPrice !== Number(old.yearlyPrice ?? old.monthlyPrice);
    const row = await this.db.platformPlan.update({
      where: { id },
      data: { ...data, ...(changed && { stripePriceId: null, stripeYearlyPriceId: null }) },
    });
    return { ...planView(row), needsStripeSync: changed && !!old.stripeProductId };
  }

  @Delete('plans/:id')
  async deletePlan(@Param('id') id: string) {
    const result = await this.db.platformPlan.deleteMany({
      where: { id, subscriptions: { none: {} }, stripeProductId: null, stripePriceId: null },
    });
    if (!result.count) throw new ConflictException('Archive plans with billing history or Stripe links.');
    return { ok: true };
  }

  @Post('plans/:id/sync-stripe')
  async syncPlan(@Param('id') id: string) {
    const plan = planView(await this.db.platformPlan.findUniqueOrThrow({ where: { id } }));
    if (!plan.active) throw new BadRequestException('Only active plans can be synced.');
    const data = await this.stripe.syncPlan(
      plan.name,
      plan.monthlyPrice,
      plan.yearlyPrice,
      plan.stripeProductId,
    );
    return planView(await this.db.platformPlan.update({ where: { id }, data }));
  }

  @Get('billing/subscriptions')
  async subscriptions(@Query() query: Record<string, string>) {
    const { q, page, pageSize, status, range } = paging(query);
    const where: Prisma.PlatformSubscriptionWhereInput = {
      status: status === 'CANCELED' ? { in: ['CANCELED', 'CANCELLED'] } : status || undefined,
      OR: q ? [{ firm: { name: like(q) } }, { plan: { name: like(q) } }] : undefined,
    };
    const orderBy = listOrder<Prisma.PlatformSubscriptionOrderByWithRelationInput>(query, {
      createdAt: d => ({ createdAt: d }),
      currentPeriodEnd: d => ({ currentPeriodEnd: { sort: d, nulls: 'last' } }),
      firm: d => ({ firm: { name: d } }),
      plan: d => ({ plan: { name: d } }),
      seats: d => ({ seats: d }),
      status: d => ({ status: d }),
    }, 'createdAt');
    const paged = wantsPage(query);
    const rows = this.db.platformSubscription.findMany({
      where, orderBy, ...(paged ? range : {}),
      include: { firm: { select: firmSelect }, plan: true },
    });
    if (!paged) return (await rows).map(subscriptionView);
    const [items, total] = await this.db.$transaction([rows, this.db.platformSubscription.count({ where })]);
    return { items: items.map(subscriptionView), total, page, pageSize };
  }

  @Get('billing/invoices')
  async invoices(@Query() query: Record<string, string>) {
    const { q, page, pageSize, status, range } = paging(query);
    const where: Prisma.PlatformInvoiceWhereInput = {
      AND: [
        status === 'OVERDUE' ? overdueWhere() : {
          status: status === 'OPEN' ? { in: ['DUE', 'OPEN', 'PAST_DUE', 'OVERDUE'] } : status || undefined,
        },
        ...(q ? [{ OR: [{ number: like(q) }, { firm: { name: like(q) } }] }] : []),
      ],
    };
    const orderBy = listOrder<Prisma.PlatformInvoiceOrderByWithRelationInput>(query, {
      createdAt: d => ({ createdAt: d }),
      dueDate: d => ({ dueDate: { sort: d, nulls: 'last' } }),
      paidAt: d => ({ paidAt: { sort: d, nulls: 'last' } }),
      firm: d => ({ firm: { name: d } }),
      amount: d => ({ amount: d }),
      number: d => ({ number: { sort: d, nulls: 'last' } }),
    }, 'createdAt');
    const [total, rows] = await this.db.$transaction([
      this.db.platformInvoice.count({ where }),
      this.db.platformInvoice.findMany({
        where,
        ...range,
        orderBy,
        include: { firm: { select: firmSelect } },
      }),
    ]);
    return { items: rows.map(invoiceView), total, page, pageSize };
  }

  @Post('firms/:id/invoices')
  async record(@Param('id') firmId: string, @Body() body: unknown) {
    const data = z.object({ amount: price.positive(), number: text.optional(), dueDate: date }).parse(body);
    if (
      await this.db.platformSubscription.count({
        where: { firmId, status: active, stripeSubscriptionId: { not: null } },
      })
    ) {
      throw new ConflictException('Use Stripe to invoice this subscription.');
    }
    return invoiceView(await this.db.platformInvoice.create({ data: { ...data, firmId, status: 'OPEN' } }));
  }

  @Patch('billing/invoices/:id')
  async invoiceStatus(@Param('id') id: string, @Body('status') status: string) {
    if (status === 'PAID')
      throw new BadRequestException('Only a verified payment notification can settle an invoice.');
    const next = z.enum(['VOID', 'UNCOLLECTIBLE']).parse(status);
    return invoiceView(
      await this.db.platformInvoice.update({
        where: { id, stripeInvoiceId: null, status: { in: ['DUE', 'OPEN', 'PAST_DUE', 'OVERDUE'] } },
        data: { status: next },
      }),
    );
  }

  private async notify(firmId: string) {
    const firm = await this.db.platformFirm.findUniqueOrThrow({
      where: { id: firmId },
      include: {
        subscriptions: { where: { status: active }, include: { plan: true }, orderBy: newest, take: 1 },
      },
    });
    const sub = firm.subscriptions[0];
    if (firm.apiBaseUrl)
      await this.sync.dispatchToFirm(firmId, firm.apiBaseUrl, {
        firmSlug: firm.slug,
        status: firm.status,
        planKey: sub?.plan.key,
        enabledModules: sub?.plan.features,
        currentPeriodEnd: sub?.currentPeriodEnd?.toISOString(),
      });
  }

  @Put('firms/:id/subscription')
  async saveSubscription(@Param('id') firmId: string, @Body() body: unknown) {
    const input = subscription
      .extend({
        status: z.enum(['ACTIVE', 'TRIALING', 'PAST_DUE', 'PAUSED', 'CANCELED']),
        discountPercent: z.number().min(0).max(100),
      })
      .parse(body);
    const result = await this.db.$transaction(
      async (tx) => {
        const firm = await tx.platformFirm.findUniqueOrThrow({ where: { id: firmId } });
        const plan = await tx.platformPlan.findUniqueOrThrow({ where: { id: input.planId } });
        validateSeats(plan, input.seats);
        const current = await tx.platformSubscription.findFirst({
          where: { firmId, status: active },
          orderBy: newest,
        });
        if (current?.stripeSubscriptionId)
          throw new ConflictException('Change this subscription through Stripe.');
        const config = await settings(tx);
        const trial = input.status === 'TRIALING';
        const end = new Date();
        if (trial) end.setUTCDate(end.getUTCDate() + config.trialDays);
        else end.setUTCMonth(end.getUTCMonth() + (input.interval === 'YEAR' ? 12 : 1));
        const expiry = new Date();
        expiry.setUTCMonth(expiry.getUTCMonth() + config.foundingDiscountMonths);
        const data = {
          ...input,
          firmId,
          unitPrice: input.interval === 'YEAR' ? (plan.yearlyPrice ?? plan.monthlyPrice) : plan.monthlyPrice,
          currentPeriodEnd:
            current && current.interval === input.interval && current.status === input.status
              ? (current.currentPeriodEnd ?? end)
              : end,
          discountEndsAt: firm.founding && input.discountPercent ? (current?.discountEndsAt ?? expiry) : null,
          canceledAt: input.status === 'CANCELED' ? new Date() : null,
          cancelAtPeriodEnd: false,
        };
        const sub = current
          ? await tx.platformSubscription.update({ where: { id: current.id }, data })
          : await tx.platformSubscription.create({ data });
        const status = {
          TRIALING: 'TRIAL',
          PAUSED: 'SUSPENDED',
          CANCELED: 'CANCELLED',
          ACTIVE: 'ACTIVE',
          PAST_DUE: 'PAST_DUE',
        }[input.status];
        await tx.platformFirm.update({
          where: { id: firmId },
          data: { status, trialEndsAt: trial ? data.currentPeriodEnd : null },
        });
        return sub;
      },
      { isolationLevel: 'Serializable' },
    );
    await this.notify(firmId);
    return result;
  }

  private async cancel(firmId: string, scheduled: boolean, now: boolean) {
    const sub = await this.db.platformSubscription.findFirstOrThrow({
      where: { firmId, status: active },
      orderBy: newest,
    });
    if (scheduled && !sub.currentPeriodEnd)
      throw new BadRequestException('Set a period end before scheduling cancellation.');
    if (sub.stripeSubscriptionId) await this.stripe.setCancellation(sub.stripeSubscriptionId, scheduled, now);
    await this.db.$transaction(async (tx) => {
      await tx.platformSubscription.update({
        where: { id: sub.id },
        data: { cancelAtPeriodEnd: scheduled, ...(now && { status: 'CANCELED', canceledAt: new Date() }) },
      });
      if (now)
        await tx.platformFirm.update({
          where: { id: firmId },
          data: { status: 'CANCELLED', trialEndsAt: null },
        });
    });
    if (now) await this.notify(firmId);
    return { ok: true };
  }

  @Post('firms/:id/subscription/cancel')
  stop(@Param('id') firmId: string, @Body('atPeriodEnd') value: boolean) {
    const scheduled = z.boolean().parse(value);
    return this.cancel(firmId, scheduled, !scheduled);
  }
  @Post('firms/:id/subscription/resume')
  resume(@Param('id') firmId: string) {
    return this.cancel(firmId, false, false);
  }

  @Interval(60000)
  async endScheduledSubscriptions() {
    const due = {
      cancelAtPeriodEnd: true,
      stripeSubscriptionId: null,
      currentPeriodEnd: { lte: new Date() },
      status: active,
    };
    const records = await this.db.platformSubscription.findMany({
      where: due,
      select: { id: true, firmId: true },
      take: 100,
    });
    for (const { id, firmId } of records) {
      const changed = await this.db.$transaction(async (tx) => {
        const result = await tx.platformSubscription.updateMany({
          where: { ...due, id },
          data: { status: 'CANCELED', canceledAt: new Date(), cancelAtPeriodEnd: false },
        });
        if (!result.count) return false;
        await tx.platformFirm.updateMany({
          where: { id: firmId, subscriptions: { none: { status: active } } },
          data: { status: 'CANCELLED', trialEndsAt: null },
        });
        await tx.platformAudit.create({
          data: {
            action: 'cancel',
            entityType: 'firm',
            entityId: firmId,
            summary: 'Scheduled cancellation completed',
          },
        });
        return true;
      });
      if (changed) await this.notify(firmId);
    }
  }

  @Post('firms/:id/portal-link')
  async portal(@Param('id') id: string) {
    const firm = await this.db.platformFirm.findUniqueOrThrow({ where: { id } });
    if (!firm.stripeCustomerId) throw new BadRequestException('This firm does not have a Stripe customer.');
    return this.stripe.createBillingPortalSession(firm.stripeCustomerId, siteUrl());
  }

  @Post('firms/:id/checkout-link')
  async checkout(@Param('id') firmId: string, @Body() body: unknown) {
    const input = subscription
      .extend({ trialDays: z.number().int().min(0).max(90), email: z.boolean() })
      .parse(body);
    const firm = await this.db.platformFirm.findUniqueOrThrow({ where: { id: firmId } });
    const plan = await this.db.platformPlan.findUniqueOrThrow({ where: { id: input.planId } });
    validateSeats(plan, input.seats);
    const priceId = input.interval === 'YEAR' ? plan.stripeYearlyPriceId : plan.stripePriceId;
    if (!firm.ownerEmail || !priceId)
      throw new BadRequestException('Set the owner email and sync this plan with Stripe first.');
    if (
      await this.db.platformSubscription.count({
        where: { firmId, status: active, stripeSubscriptionId: { not: null } },
      })
    ) {
      throw new ConflictException('This firm already has a Stripe subscription.');
    }
    const customerId = await this.stripe.ensureCustomer(firm.ownerEmail, firm.name, firm.stripeCustomerId);
    await this.db.platformFirm.update({ where: { id: firmId }, data: { stripeCustomerId: customerId } });
    const config = await settings(this.db);
    const coupon =
      firm.founding && config.foundingDiscountPercent
        ? config.stripeFoundingCouponId ||
          (await this.stripe.foundingCoupon(config.foundingDiscountPercent, config.foundingDiscountMonths))
        : undefined;
    const result = await this.stripe.createSubscriptionCheckout({
      priceId,
      customerId,
      successUrl: siteUrl(),
      cancelUrl: siteUrl(),
      seats: input.seats,
      trialDays: input.trialDays,
      coupon,
      metadata: {
        firmId,
        planId: plan.id,
        interval: input.interval,
        seats: String(input.seats),
        trialDays: String(input.trialDays),
        discountPercent: String(coupon ? config.foundingDiscountPercent : 0),
        discountMonths: String(config.foundingDiscountMonths),
      },
    });
    const emailed =
      input.email && result.url
        ? (await this.mail.sendEmail(
            firm.ownerEmail,
            'Subscription checkout',
            '<a href="' + result.url + '">Open checkout</a>',
          )) === 'sent'
        : false;
    return { ...result, emailed };
  }
}
