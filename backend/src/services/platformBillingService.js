import Stripe from 'stripe';
import PlatformFirm from '../models/PlatformFirm.js';
import PlatformInvoice from '../models/PlatformInvoice.js';
import PlatformPlan from '../models/PlatformPlan.js';
import PlatformSubscription from '../models/PlatformSubscription.js';
import { HttpError } from '../utils/platformHttp.js';
import { getSettings } from './platformSettingsService.js';

const stripeKey = process.env.PLATFORM_STRIPE_SECRET_KEY || process.env.STRIPE_SECRET_KEY || '';
export const stripe = stripeKey ? new Stripe(stripeKey) : null;
export const stripeEnabled = Boolean(stripe);

const getSiteUrl = () => process.env.SITE_URL || 'https://practiceportal.alikohub.com';

export function requireStripe() {
  if (!stripe) throw new HttpError(503, "Stripe isn't connected yet. Add STRIPE_SECRET_KEY to the API settings.");
  return stripe;
}

export function mrrCents(sub, plan, at = new Date()) {
  if (!sub || !plan || !['ACTIVE', 'PAST_DUE'].includes(sub.status)) return 0;
  const unit = (sub.interval === 'YEAR' ? plan.yearlyPrice : plan.monthlyPrice) * 100;
  const discEnd = sub.discountEndsAt ? new Date(sub.discountEndsAt) : null;
  const discounted = sub.discountPercent && (!discEnd || discEnd > at)
    ? Math.round(unit * (1 - sub.discountPercent / 100))
    : unit;
  return discounted * sub.seats;
}

const SUB_STATUS = {
  incomplete: 'INCOMPLETE',
  incomplete_expired: 'CANCELED',
  trialing: 'TRIALING',
  active: 'ACTIVE',
  past_due: 'PAST_DUE',
  unpaid: 'PAST_DUE',
  canceled: 'CANCELED',
  paused: 'PAUSED',
};

const FIRM_STATUS_FOR = {
  TRIALING: 'TRIAL',
  ACTIVE: 'ACTIVE',
  PAST_DUE: 'PAST_DUE',
  CANCELED: 'CANCELLED',
};

const toDate = (s) => (s ? new Date(s * 1000) : null);

export async function syncPlanToStripe(planId) {
  const s = requireStripe();
  const plan = await PlatformPlan.findByPk(planId);
  if (!plan) throw new HttpError(404, 'Plan not found.');
  let productId = plan.stripeProductId;
  const productData = {
    name: `Practice Portal ${plan.name}`,
    description: plan.tagline,
    metadata: { plan_code: plan.code },
  };
  if (productId) {
    await s.products.update(productId, { ...productData, active: plan.status !== 'ARCHIVED' });
  } else {
    productId = (await s.products.create(productData)).id;
  }

  async function ensurePrice(existing, unitAmount, interval) {
    if (existing) {
      const p = await s.prices.retrieve(existing);
      if (p.unit_amount === unitAmount && p.recurring?.interval === interval && p.active) return existing;
      await s.prices.update(existing, { active: false });
    }
    const created = await s.prices.create({
      product: productId,
      currency: 'usd',
      unit_amount: unitAmount,
      recurring: { interval },
      metadata: { plan_code: plan.code, interval },
      nickname: `${plan.name} ${interval}ly`,
    });
    return created.id;
  }

  const monthly = await ensurePrice(plan.stripeMonthlyPriceId, plan.monthlyPrice * 100, 'month');
  const yearly = await ensurePrice(plan.stripeYearlyPriceId, plan.yearlyPrice * 12 * 100, 'year');
  await plan.update({
    stripeProductId: productId,
    stripeMonthlyPriceId: monthly,
    stripeYearlyPriceId: yearly,
  });
  return plan;
}

async function ensureCustomer(firm) {
  const s = requireStripe();
  if (firm.stripeCustomerId) return firm.stripeCustomerId;
  const c = await s.customers.create({
    name: firm.name,
    email: firm.ownerEmail,
    metadata: { firm_id: firm.id, firm_slug: firm.slug },
  });
  await firm.update({ stripeCustomerId: c.id });
  return c.id;
}

async function foundingCoupon() {
  const s = requireStripe();
  const set = await getSettings();
  if (!set.foundingDiscountPercent) return null;
  if (set.stripeFoundingCouponId) return set.stripeFoundingCouponId;
  const id = `founding-${set.foundingDiscountPercent}-${set.foundingDiscountMonths}m`;
  try {
    await s.coupons.retrieve(id);
  } catch {
    await s.coupons.create({
      id,
      name: `Founding firm ${set.foundingDiscountPercent}% off`,
      percent_off: set.foundingDiscountPercent,
      duration: set.foundingDiscountMonths ? 'repeating' : 'forever',
      duration_in_months: set.foundingDiscountMonths || undefined,
    });
  }
  return id;
}

export async function createCheckoutLink(firmId, input) {
  const s = requireStripe();
  const firm = await PlatformFirm.findByPk(firmId);
  if (!firm) throw new HttpError(404, 'Firm not found.');
  const plan = await PlatformPlan.findByPk(input.planId);
  if (!plan) throw new HttpError(404, 'Plan not found.');
  if (plan.status !== 'ACTIVE') throw new HttpError(400, `${plan.name} isn't available to sell yet.`);
  if (input.seats < plan.minSeats || (plan.maxSeats && input.seats > plan.maxSeats)) {
    const msg = plan.maxSeats === plan.minSeats
      ? `${plan.name} is for ${plan.minSeats} user${plan.minSeats === 1 ? '' : 's'}.`
      : `${plan.name} is for ${plan.minSeats}${plan.maxSeats ? `–${plan.maxSeats}` : ' or more'} users.`;
    throw new HttpError(400, msg, { seats: ["Outside this plan's range."] });
  }
  const synced = plan.stripeMonthlyPriceId && plan.stripeYearlyPriceId ? plan : await syncPlanToStripe(plan.id);
  const price = input.interval === 'YEAR' ? synced.stripeYearlyPriceId : synced.stripeMonthlyPriceId;
  const customer = await ensureCustomer(firm);
  const coupon = firm.founding ? await foundingCoupon() : null;
  const siteUrl = getSiteUrl();
  const session = await s.checkout.sessions.create({
    mode: 'subscription',
    customer,
    line_items: [{ price, quantity: input.seats }],
    discounts: coupon ? [{ coupon }] : undefined,
    allow_promotion_codes: coupon ? undefined : true,
    subscription_data: {
      trial_period_days: input.trialDays || undefined,
      metadata: { firm_id: firm.id, plan_id: plan.id },
    },
    automatic_tax: process.env.STRIPE_TAX === 'on' ? { enabled: true } : undefined,
    customer_update: process.env.STRIPE_TAX === 'on' ? { address: 'auto', name: 'auto' } : undefined,
    billing_address_collection: 'required',
    metadata: { firm_id: firm.id, plan_id: plan.id },
    success_url: `${siteUrl}/sign-in?tab=staff&subscribed=1`,
    cancel_url: `${siteUrl}/pricing`,
  });
  return session.url;
}

export async function createPortalLink(firmId) {
  const s = requireStripe();
  const firm = await PlatformFirm.findByPk(firmId);
  if (!firm) throw new HttpError(404, 'Firm not found.');
  if (!firm.stripeCustomerId) {
    throw new HttpError(400, "This firm hasn't been billed through Stripe yet. Send a checkout link first.");
  }
  const p = await s.billingPortal.sessions.create({ customer: firm.stripeCustomerId, return_url: getSiteUrl() });
  return p.url;
}

export async function updateStripeSubscription(sub, plan, input) {
  const s = requireStripe();
  if (!sub.stripeSubscriptionId) return;
  const synced = plan.stripeMonthlyPriceId && plan.stripeYearlyPriceId ? plan : await syncPlanToStripe(plan.id);
  const price = input.interval === 'YEAR' ? synced.stripeYearlyPriceId : synced.stripeMonthlyPriceId;
  const live = await s.subscriptions.retrieve(sub.stripeSubscriptionId);
  await s.subscriptions.update(sub.stripeSubscriptionId, {
    items: [{ id: live.items.data[0].id, price, quantity: input.seats }],
    proration_behavior: 'create_prorations',
    metadata: { firm_id: sub.firmId, plan_id: plan.id },
  });
}

export async function setCancelAtPeriodEnd(sub, cancel) {
  if (!sub.stripeSubscriptionId) return;
  await requireStripe().subscriptions.update(sub.stripeSubscriptionId, { cancel_at_period_end: cancel });
}

async function firmIdFor(customer, metaFirm) {
  if (metaFirm) return metaFirm;
  const cid = typeof customer === 'string' ? customer : customer?.id;
  if (!cid) return null;
  const f = await PlatformFirm.findOne({ where: { stripeCustomerId: cid } });
  return f?.id ?? null;
}

export async function upsertFromStripeSubscription(ss) {
  const firmId = await firmIdFor(ss.customer, ss.metadata?.firm_id);
  if (!firmId) return;
  const item = ss.items.data[0];
  const priceId = item?.price.id;
  let plan = null;
  if (priceId) {
    plan = (await PlatformPlan.findOne({ where: { stripeMonthlyPriceId: priceId } }))
      || (await PlatformPlan.findOne({ where: { stripeYearlyPriceId: priceId } }));
  }
  const planId = plan?.id ?? ss.metadata?.plan_id;
  if (!planId) return;
  const discount = ss.discount?.coupon;
  const status = SUB_STATUS[ss.status] ?? 'INCOMPLETE';
  const values = {
    firmId,
    planId,
    interval: item?.price.recurring?.interval === 'year' ? 'YEAR' : 'MONTH',
    seats: item?.quantity ?? 1,
    status,
    discountPercent: discount?.percent_off ? Math.round(discount.percent_off) : 0,
    discountEndsAt: toDate(ss.discount?.end ?? null),
    trialEndsAt: toDate(ss.trial_end),
    currentPeriodStart: toDate(ss.current_period_start),
    currentPeriodEnd: toDate(ss.current_period_end),
    cancelAtPeriodEnd: ss.cancel_at_period_end,
    canceledAt: toDate(ss.canceled_at),
    stripeSubscriptionId: ss.id,
  };
  const existing = await PlatformSubscription.findOne({ where: { firmId } });
  if (existing) await existing.update(values);
  else await PlatformSubscription.create(values);

  const firmStatus = FIRM_STATUS_FOR[status];
  if (firmStatus) {
    await PlatformFirm.update(
      { status: firmStatus, ...(values.trialEndsAt ? { trialEndsAt: values.trialEndsAt } : {}) },
      { where: { id: firmId } }
    );
  }
}

const INV_STATUS = {
  draft: 'DRAFT',
  open: 'OPEN',
  paid: 'PAID',
  void: 'VOID',
  uncollectible: 'UNCOLLECTIBLE',
};

export async function upsertFromStripeInvoice(inv) {
  const firmId = await firmIdFor(inv.customer, inv.subscription_details?.metadata?.firm_id);
  if (!firmId) return;
  const values = {
    firmId,
    number: inv.number,
    amountDue: inv.amount_due,
    amountPaid: inv.amount_paid,
    currency: inv.currency,
    status: INV_STATUS[inv.status ?? 'open'] ?? 'OPEN',
    dueDate: toDate(inv.due_date),
    paidAt: toDate(inv.status_transitions?.paid_at ?? null),
    periodStart: toDate(inv.lines?.data?.[0]?.period?.start ?? inv.period_start),
    periodEnd: toDate(inv.lines?.data?.[0]?.period?.end ?? inv.period_end),
    hostedUrl: inv.hosted_invoice_url ?? null,
    pdfUrl: inv.invoice_pdf ?? null,
    attemptCount: inv.attempt_count ?? 0,
    stripeInvoiceId: inv.id,
  };
  const existing = await PlatformInvoice.findOne({ where: { stripeInvoiceId: inv.id } });
  if (existing) await existing.update(values);
  else await PlatformInvoice.create(values);
}
