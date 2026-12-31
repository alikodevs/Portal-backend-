import {
  BadRequestException,
  Injectable,
  NestInterceptor,
  ExecutionContext,
  CallHandler,
} from '@nestjs/common';
import { Prisma, PlatformPlan, PlatformSubscription, PlatformInvoice } from '@prisma/client/platform';
import { concatMap } from 'rxjs';
import { z } from 'zod';
import { PrismaService } from '../prisma/prisma.service';
import { stripeMode, stripeWebhookSecret } from '../common/stripe-config';

export type Actor = { user: { id: string; email: string; name: string; role: string; version: number } };
export const text = z.string().trim().min(1).max(255);
export const email = text.email().toLowerCase();
export const optionalText = z.string().trim().max(4000).nullish();
export const date = z.coerce.date().nullish();
export const statuses = z.enum(['ACTIVE', 'TRIAL', 'ONBOARDING', 'PAST_DUE', 'SUSPENDED', 'CANCELLED']);
export const firmSelect = { id: true, name: true, status: true };
export const personSelect = { id: true, fullName: true };
export const person = (p: { id: string; fullName: string } | null) => p && { id: p.id, name: p.fullName };
export const like = (contains: string) => ({ contains, mode: 'insensitive' as const });
export const siteUrl = () => (process.env.FRONTEND_URL || 'http://127.0.0.1:5173').replace(/\/$/, '');
export function stripeStatus() {
  const mode = stripeMode();
  return { stripeEnabled: !!mode, stripeMode: mode, stripeWebhook: !!stripeWebhookSecret() };
}
export const pageQuery = z.object({
  q: z.string().trim().max(255).default(''),
  status: z.string().max(120).default(''),
  page: z.coerce.number().int().min(1).max(100000).default(1),
  pageSize: z.coerce.number().int().min(1).max(200).default(30),
});
export function paging(query: unknown) {
  const { page, pageSize, q, status } = pageQuery.parse(query);
  return { page, pageSize, q, status, range: { skip: (page - 1) * pageSize, take: pageSize } };
}
export function planView(p: PlatformPlan) {
  return {
    ...p,
    code: p.key,
    monthlyPrice: Number(p.monthlyPrice),
    yearlyPrice: Number(p.yearlyPrice ?? p.monthlyPrice),
    status: p.comingSoon ? 'COMING_SOON' : p.active ? 'ACTIVE' : 'ARCHIVED',
    features: p.displayFeatures.length ? p.displayFeatures : Array.isArray(p.features) ? p.features : [],
    stripeMonthlyPriceId: p.stripePriceId,
  };
}
export function subscriptionView(s: PlatformSubscription & { plan: PlatformPlan }) {
  const plan = planView(s.plan);
  const price = Number(s.unitPrice ?? (s.interval === 'YEAR' ? plan.yearlyPrice : plan.monthlyPrice));
  const discount = s.discountEndsAt && s.discountEndsAt < new Date() ? 0 : s.discountPercent;
  const mrr = ['ACTIVE', 'PAST_DUE'].includes(s.status) ? Math.round(price * s.seats * (100 - discount)) : 0;
  return {
    ...s,
    plan,
    mrr,
    startedAt: s.createdAt,
    status: s.status === 'CANCELLED' ? 'CANCELED' : s.status,
    trialEndsAt: s.status === 'TRIALING' ? s.currentPeriodEnd : null,
  };
}
export function invoiceView(i: PlatformInvoice) {
  const amountDue = i.amount.mul(100).toNumber();
  return {
    ...i,
    amountDue,
    overdue: ['OVERDUE', 'PAST_DUE'].includes(i.status) ||
      (['OPEN', 'DUE'].includes(i.status) && !!i.dueDate && i.dueDate < new Date()),
    amountPaid: i.status === 'PAID' ? amountDue : 0,
    currency: 'USD',
    status: ['DUE', 'OVERDUE', 'PAST_DUE'].includes(i.status) ? 'OPEN' : i.status,
  };
}
export const overdueWhere = (): Prisma.PlatformInvoiceWhereInput => ({
  OR: [
    { status: { in: ['OVERDUE', 'PAST_DUE'] } },
    { status: { in: ['OPEN', 'DUE'] }, dueDate: { lt: new Date() } },
  ],
});
export const defaults = {
  leadNotifyEmails: [] as string[],
  supportEmail: '',
  foundingPlaces: 25,
  foundingDiscountPercent: 20,
  foundingDiscountMonths: 12,
  trialDays: 30,
  stripeFoundingCouponId: '',
  sendLeadAutoReply: false,
};
export async function settings(db: Prisma.TransactionClient) {
  const row = await db.platformSetting.findUnique({ where: { key: 'platform' } });
  return { ...defaults, ...(row?.value as Partial<typeof defaults> | undefined) };
}
export function validateSeats(plan: PlatformPlan, seats: number) {
  if (!plan.active || plan.comingSoon || seats < plan.minSeats || (plan.maxSeats && seats > plan.maxSeats)) {
    throw new BadRequestException('Choose an active plan that supports this number of seats.');
  }
}

@Injectable()
export class AdminAudit implements NestInterceptor {
  constructor(private readonly db: PrismaService) {}
  intercept(context: ExecutionContext, next: CallHandler) {
    const req = context.switchToHttp().getRequest();
    const match = req.path.match(/^\/api\/platform\/(admin|public)\/([^/]+)/);
    if (!match || req.method === 'GET') return next.handle();
    const types: Record<string, string> = {
      firms: 'firm',
      billing: 'firm',
      plans: 'plan',
      leads: 'lead',
      support: 'ticket',
      team: 'admin',
      auth: 'admin',
      affiliates: 'admin',
      commissions: 'admin',
    };
    const entityType = types[match[2]] || match[2];
    return next.handle().pipe(
      concatMap(async (result) => {
        if (result?.needsCode) return result;
        const action = req.method + ' ' + req.route.path.split('/').slice(4).join('/');
        const reason =
          req.path.endsWith('/status') && typeof req.body?.reason === 'string'
            ? req.body.reason.slice(0, 255)
            : '';
        await this.db.platformAudit.create({
          data: {
            action,
            entityType,
            entityId: result?.firmId && match[2] === 'billing'
                  ? result.firmId
                  : (req.params.id ?? result?.id ?? result?.data?.id ?? null),
            actorEmail: req.user?.email ?? result?.admin?.email ?? null,
            summary: [action, result?.name ?? result?.subject ?? result?.firmName, reason]
              .filter(Boolean)
              .join(' · '),
          },
        });
        return result;
      }),
    );
  }
}
