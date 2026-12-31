import { Controller, Get } from '@nestjs/common';
import { Prisma } from '@prisma/client/platform';
import { overdueWhere, settings } from '../admin/common';
import { RequirePermission } from '../common/decorators/auth.decorators';
import { PrismaService } from '../prisma/prisma.service';

const DAY = 86_400_000;
const cents = (amount: Prisma.Decimal) => amount.mul(100).toNumber();

function summarizeRevenue(
  subscriptions: {
    firmId: string;
    unitPrice: Prisma.Decimal | null;
    seats: number;
    interval: string;
    discountPercent: number;
    discountEndsAt: Date | null;
    plan: { name: string; monthlyPrice: Prisma.Decimal; yearlyPrice: Prisma.Decimal | null };
  }[],
) {
  const firms = new Set<string>();
  const plans = new Map<string, { firms: Set<string>; mrr: number; seats: number }>();
  let mrr = 0;
  for (const {
    firmId,
    plan,
    unitPrice,
    interval,
    discountEndsAt,
    discountPercent,
    seats = 1,
  } of subscriptions) {
    const rate =
      unitPrice ?? (interval === 'YEAR' ? (plan.yearlyPrice ?? plan.monthlyPrice) : plan.monthlyPrice);
    const discount = discountEndsAt && discountEndsAt < new Date() ? 0 : (discountPercent ?? 0);
    const price = Math.round((cents(rate) * seats * (100 - discount)) / 100);
    const entry = plans.get(plan.name) ?? { firms: new Set<string>(), mrr: 0, seats: 0 };
    entry.seats += seats;
    entry.firms.add(firmId);
    entry.mrr += price;
    plans.set(plan.name, entry);
    firms.add(firmId);
    mrr += price;
  }
  return {
    mrr,
    arr: mrr * 12,
    payingFirms: firms.size,
    arpa: firms.size ? Math.round(mrr / firms.size) : 0,
    seats: subscriptions.reduce((n, s) => n + (s.seats ?? 1), 0),
    planMix: Array.from(plans, ([plan, entry]) => ({
      plan,
      firms: entry.firms.size,
      mrr: entry.mrr,
      seats: entry.seats,
    })),
    // Current subscription state cannot reconstruct historical prices or cancellations.
    series: [],
    mrrChange: null,
  };
}

@Controller('api/platform/admin/metrics')
@RequirePermission('manage_platform_firms')
export class MetricsController {
  constructor(private readonly prisma: PrismaService) {}

  @Get('overview')
  async overview() {
    const now = Date.now();
    const overdue = overdueWhere();
    const [config, used, activity, urgent, firmTrials] = await Promise.all([
      settings(this.prisma),
      this.prisma.platformFirm.count({ where: { founding: true } }),
      this.prisma.platformAudit.findMany({ orderBy: { createdAt: 'desc' }, take: 8 }),
      this.prisma.platformTicket.count({
        where: { status: { in: ['OPEN', 'PENDING'] }, priority: { in: ['HIGH', 'URGENT'] } },
      }),
      this.prisma.platformFirm.findMany({
        where: { status: 'TRIAL', trialEndsAt: { gte: new Date(now), lte: new Date(now + 14 * DAY) } },
        select: { id: true, name: true, trialEndsAt: true },
      }),
    ]);
    const [firms, subscriptions, stages, new30d, newest, open, balance, invoices, trials] = await Promise.all(
      [
        this.prisma.platformFirm.groupBy({ by: ['status'], _count: { _all: true } }),
        this.prisma.platformSubscription.findMany({
          where: { status: { in: ['ACTIVE', 'PAST_DUE'] } },
          select: {
            firmId: true,
            unitPrice: true,
            seats: true,
            interval: true,
            discountPercent: true,
            discountEndsAt: true,
            plan: { select: { name: true, monthlyPrice: true, yearlyPrice: true } },
          },
        }),
        this.prisma.platformLead.groupBy({ by: ['status'], _count: { _all: true } }),
        this.prisma.platformLead.count({ where: { createdAt: { gte: new Date(now - 30 * DAY) } } }),
        this.prisma.platformLead.findMany({
          where: { status: 'NEW' },
          select: { id: true, firmName: true, fullName: true, createdAt: true, kind: true, firmSize: true },
          orderBy: { createdAt: 'desc' },
          take: 6,
        }),
        this.prisma.platformTicket.count({ where: { status: { in: ['OPEN', 'PENDING'] } } }),
        this.prisma.platformInvoice.aggregate({ where: overdue, _sum: { amount: true }, _count: true }),
        this.prisma.platformInvoice.findMany({
          where: overdue,
          select: { id: true, firmId: true, amount: true, dueDate: true, firm: { select: { name: true } } },
          orderBy: { createdAt: 'desc' },
          take: 8,
        }),
        this.prisma.platformSubscription.findMany({
          where: {
            status: { in: ['TRIAL', 'TRIALING'] },
            currentPeriodEnd: { gte: new Date(now), lte: new Date(now + 14 * DAY) },
          },
          select: { currentPeriodEnd: true, firm: { select: { id: true, name: true } } },
          orderBy: { currentPeriodEnd: 'asc' },
          distinct: ['firmId'],
        }),
      ],
    );
    const byStage = stages.map(({ status, _count }) => ({ stage: status, n: _count._all }));
    const won = byStage.find(({ stage }) => stage === 'WON')?.n ?? 0;
    const lost = byStage.find(({ stage }) => stage === 'LOST')?.n ?? 0;

    return {
      ...summarizeRevenue(subscriptions),
      firms: {
        ...Object.fromEntries(firms.map(({ status, _count }) => [status, _count._all])),
        total: firms.reduce((sum, row) => sum + row._count._all, 0),
      },
      leads: { new30d, newest, byStage, won, lost, winRate: won + lost ? won / (won + lost) : null },
      support: { open, urgent },
      activity,
      founding: { places: config.foundingPlaces, used, remaining: Math.max(0, config.foundingPlaces - used) },
      overdue: {
        count: balance._count,
        total: balance._sum.amount ? cents(balance._sum.amount) : 0,
        invoices: invoices.map(({ amount, ...invoice }) => ({ ...invoice, amountDue: cents(amount) })),
      },
      trialsEnding: [
        ...firmTrials,
        ...trials
          .filter((t) => !firmTrials.some((f) => f.id === t.firm.id))
          .map(({ firm, currentPeriodEnd }) => ({ ...firm, trialEndsAt: currentPeriodEnd })),
      ],
    };
  }
}
