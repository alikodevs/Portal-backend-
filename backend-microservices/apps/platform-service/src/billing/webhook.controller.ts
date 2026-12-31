import { Injectable, Logger } from '@nestjs/common';
import { Interval } from '@nestjs/schedule';
import type Stripe from 'stripe';
import { PrismaService } from '../prisma/prisma.service';
import { CommissionService, roundMoney } from '../affiliates/commission.service';
import { TenantSyncService } from '../sync/tenant-sync.service';
import { StripeBillingService } from './stripe-billing.service';

@Injectable()
export class WebhookController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly stripeBilling: StripeBillingService,
    private readonly commissions: CommissionService,
    private readonly tenantSync: TenantSyncService,
  ) {}

  @Interval(5000)
  async poll() {
    if (!process.env.STRIPE_PLATFORM_TOKEN) return;
    const rows = await this.prisma.$queryRaw<{ event_id: string; live: boolean; attempts: number }[]>`
      UPDATE platform_stripe_inbox SET attempts=attempts+1,due=now()+interval '3 minutes'
      WHERE event_id IN (SELECT event_id FROM platform_stripe_inbox WHERE processed_at IS NULL
        AND attempts<8 AND due<=now() ORDER BY due LIMIT 5 FOR UPDATE SKIP LOCKED)
      RETURNING event_id,live,attempts`;
    for (const row of rows) {
      try {
        const event = await this.stripeBilling.retrieveEvent(row.event_id);
        if (event.livemode !== row.live || event.id !== row.event_id) throw new Error('Event mismatch');
        await this.apply(event);
        await this.prisma
          .$executeRaw`UPDATE platform_stripe_inbox SET processed_at=now() WHERE event_id=${row.event_id}`;
      } catch {
        Logger.warn({ eventId: row.event_id, attempt: row.attempts }, 'Platform billing');
      }
    }
  }

  async apply(event: Stripe.Event) {
    if (event.account) throw new Error('Connected events cannot update subscriptions');
    const already = await this.prisma.processedEvent.findUnique({ where: { eventId: event.id } });
    if (already) return { received: true, deduplicated: true };

    const obj: any = event.data.object;

    if (event.type === 'checkout.session.completed' || event.type === 'checkout.session.async_payment_succeeded') {
      if (obj.mode !== 'subscription') return { received: true, ignored: true };
      const firmId = obj?.metadata?.firmId;
      const planId = obj?.metadata?.planId;
      const stripeSubId = typeof obj?.subscription === 'string' ? obj.subscription : obj?.subscription?.id;
      const stripeCustId = typeof obj?.customer === 'string' ? obj.customer : obj?.customer?.id;

      const paid = obj.payment_status === 'paid';
      const trialDays = Number(obj?.metadata?.trialDays || 0);
      const trial = obj.payment_status === 'no_payment_required' && trialDays > 0;
      if (firmId && planId && stripeSubId && stripeCustId && (paid || trial)) {
        const checkoutKey = 'subscription.checkout:' + obj.id;
        if (await this.prisma.processedEvent.findUnique({where:{eventId:checkoutKey}}))
          return {received:true,deduplicated:true};
        const firm = await this.prisma.platformFirm.findUniqueOrThrow({
          where: { id: firmId, stripeCustomerId: stripeCustId },
        });
        const plan = await this.prisma.platformPlan.findUniqueOrThrow({ where: { id: planId } });
        const interval = obj.metadata.interval === 'YEAR' ? 'YEAR' : 'MONTH';
        const end = new Date();
        if (trial) end.setUTCDate(end.getUTCDate() + trialDays);
        else end.setUTCMonth(end.getUTCMonth() + (interval === 'YEAR' ? 12 : 1));
        const discountEndsAt = new Date();
        discountEndsAt.setUTCMonth(discountEndsAt.getUTCMonth() + Number(obj.metadata.discountMonths || 0));
        const status = trial ? 'TRIAL' : 'ACTIVE';
        const applied = await this.prisma.$transaction(async (tx) => {
          const claimed = await tx.processedEvent.createMany({
            data: [{ eventId: checkoutKey }],
            skipDuplicates: true,
          });
          if (!claimed.count) return false;
          await tx.processedEvent.createMany({data:[{eventId:event.id}],skipDuplicates:true});
          if (obj.metadata.operationId) {
            const linked = await tx.$executeRaw`UPDATE platform_checkout_operations
              SET state='COMPLETE',session_id=${obj.id}
              WHERE id=${obj.metadata.operationId}::uuid AND firm_id=${firmId}::uuid AND state='OPEN'
                AND mode=${event.livemode ? 'live' : 'test'} AND (session_id IS NULL OR session_id=${obj.id})`;
            if (!linked) throw new Error('Subscription operation mismatch');
          }
          await tx.platformFirm.update({
            where: { id: firmId },
            data: { status, trialEndsAt: trial ? end : null },
          });
          await tx.platformSubscription.updateMany({
            where: { firmId, stripeSubscriptionId: null, status: { notIn: ['CANCELED', 'CANCELLED'] } },
            data: { status: 'CANCELED', canceledAt: new Date(), cancelAtPeriodEnd: false },
          });
          await tx.platformSubscription.upsert({
            where: { stripeSubscriptionId: stripeSubId },
            update: {},
            create: {
              firmId,
              planId,
              status: trial ? 'TRIALING' : 'ACTIVE',
              stripeSubscriptionId: stripeSubId,
              interval,
              seats: Number(obj.metadata.seats || 1),
              currentPeriodEnd: end,
              discountPercent: Number(obj.metadata.discountPercent || 0),
              discountEndsAt: obj.metadata.discountPercent ? discountEndsAt : null,
              unitPrice: interval === 'YEAR' ? (plan.yearlyPrice ?? plan.monthlyPrice) : plan.monthlyPrice,
            },
          });
          return true;
        });
        if (!applied) return {received:true,deduplicated:true};
        await this.tenantSync.dispatchToFirm(firm.id, firm.apiBaseUrl, {
          firmSlug: firm.slug,
          status,
          planKey: plan.key,
          enabledModules: plan.features,
        });
        return { received: true, eventType: event.type };
      }
    } else if (event.type === 'invoice.paid') {
      const subscription = obj.parent?.subscription_details?.subscription ?? obj.subscription;
      const subId = typeof subscription === 'string' ? subscription : subscription?.id;
      if (!subId) return {received:true, ignored:true};
      const stripeCustId = typeof obj?.customer === 'string' ? obj.customer : null;
      const amountPaid = roundMoney(Number(obj?.amount_paid || 0) / 100);
      const firm = stripeCustId
        ? await this.prisma.platformFirm.findUnique({
            where: { stripeCustomerId: stripeCustId },
            include: {
              subscriptions: {
                where: { stripeSubscriptionId:subId, status: { in: ['ACTIVE', 'PAST_DUE', 'TRIALING'] } },
                include: { plan: true },
                take: 1,
              },
            },
          })
        : null;

      if (firm && obj.id && amountPaid > 0) {
        const activeSub = firm.subscriptions[0];
        if (!activeSub) throw new Error('Awaiting matching subscription');
        const invoice = await this.prisma.$transaction(async (tx) => {
          const claimed = await tx.processedEvent.createMany({
            data: [{ eventId: 'invoice.paid:' + obj.id }],
            skipDuplicates: true,
          });
          if (!claimed.count) return null;
          await tx.platformFirm.update({
            where: { id: firm.id },
            data: { status: 'ACTIVE', trialEndsAt: null },
          });
          if (activeSub) {
            const end = obj.lines?.data?.[0]?.period?.end;
            await tx.platformSubscription.update({
              where: { id: activeSub.id },
              data: {
                status: 'ACTIVE',
                currentPeriodEnd: end ? new Date(end * 1000) : undefined,
              },
            });
          }
          return tx.platformInvoice.create({
            data: {
              firmId: firm.id,
              amount: amountPaid,
              status: 'PAID',
              paidAt: new Date(),
              stripeInvoiceId: obj.id,
              number: obj.number ?? null,
            },
          });
        });
        if (!invoice) return { received: true, deduplicated: true };
        await this.commissions.recordForPaidInvoice(firm.id, firm.name, invoice.id, amountPaid);

        await this.tenantSync.dispatchToFirm(firm.id, firm.apiBaseUrl, {
          firmSlug: firm.slug,
          status: 'ACTIVE',
          planKey: activeSub?.plan?.key ?? null,
          enabledModules: activeSub?.plan?.features ?? null,
        });
      }
    } else if (event.type === 'invoice.payment_failed') {
      const subscription = obj.parent?.subscription_details?.subscription ?? obj.subscription;
      const subId = typeof subscription === 'string' ? subscription : subscription?.id;
      if (!subId) return {received:true, ignored:true};
      const stripeCustId = typeof obj?.customer === 'string' ? obj.customer : null;
      if (stripeCustId) {
        const firm = await this.prisma.platformFirm.findUnique({ where: { stripeCustomerId: stripeCustId } });
        if (firm) {
          const changed = await this.prisma.platformSubscription.updateMany({
            where: { firmId: firm.id, stripeSubscriptionId:subId, status: { in: ['ACTIVE', 'TRIALING'] } },
            data: { status: 'PAST_DUE' },
          });
          if (!changed.count) return {received:true, ignored:true};
          await this.prisma.platformFirm.update({ where: { id: firm.id }, data: { status: 'PAST_DUE' } });
          await this.tenantSync.dispatchToFirm(firm.id, firm.apiBaseUrl, {
            firmSlug: firm.slug,
            status: 'PAST_DUE',
          });
        }
      }
    } else if (event.type === 'customer.subscription.deleted') {
      const stripeSubId = obj?.id;
      if (stripeSubId) {
        const sub = await this.prisma.platformSubscription.findUnique({
          where: { stripeSubscriptionId: stripeSubId },
          include: { firm: true },
        });
        if (sub) {
          await this.prisma.platformSubscription.update({
            where: { id: sub.id },
            data: { status: 'CANCELLED' },
          });
          await this.prisma.platformFirm.update({ where: { id: sub.firmId }, data: { status: 'SUSPENDED' } });
          await this.tenantSync.dispatchToFirm(sub.firm.id, sub.firm.apiBaseUrl, {
            firmSlug: sub.firm.slug,
            status: 'SUSPENDED',
          });
        }
      }
    } else if (event.type === 'charge.refunded') {
      const invoiceId = typeof obj.invoice === 'string' ? obj.invoice : obj.invoice?.id;
      if (invoiceId && obj.refunded === true) await this.commissions.reverseInvoiceCommissions(invoiceId);
    }

    await this.prisma.processedEvent.createMany({ data: [{ eventId: event.id }], skipDuplicates: true });
    return { received: true, eventType: event.type };
  }
}
