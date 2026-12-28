import { fn, col } from 'sequelize';
import { z } from 'zod';
import PlatformPlan from '../models/PlatformPlan.js';
import PlatformSubscription from '../models/PlatformSubscription.js';
import { audit } from '../services/platformAuditService.js';
import { stripeEnabled, syncPlanToStripe } from '../services/platformBillingService.js';
import { badRequest, handler, notFound, parse } from '../utils/platformHttp.js';
import { invalidateSiteCache } from './platformPublicController.js';

const planInput = z
  .object({
    code: z.string().trim().regex(/^[a-z0-9-]{2,30}$/, 'Use lowercase letters, numbers and dashes.'),
    name: z.string().trim().min(1).max(40),
    tagline: z.string().trim().min(1).max(80),
    monthlyPrice: z.number().int().min(0).max(10000),
    yearlyPrice: z.number().int().min(0).max(10000),
    features: z.array(z.string().trim().min(1).max(80)).max(12),
    highlight: z.boolean(),
    status: z.enum(['ACTIVE', 'COMING_SOON', 'ARCHIVED']),
    sortOrder: z.number().int().min(0).max(100),
    minSeats: z.number().int().min(1).max(500),
    maxSeats: z.number().int().min(1).max(5000).nullable(),
  })
  .refine((p) => p.yearlyPrice <= p.monthlyPrice, {
    message: 'The yearly price per month should not be more than the monthly price.',
    path: ['yearlyPrice'],
  })
  .refine((p) => p.maxSeats === null || p.maxSeats >= p.minSeats, {
    message: 'Max users must be at least min users.',
    path: ['maxSeats'],
  });

export const listPlans = handler(async (_req, res) => {
  const rows = await PlatformPlan.findAll({ order: [['sortOrder', 'ASC']] });
  const counts = await PlatformSubscription.findAll({
    attributes: ['planId', [fn('COUNT', col('id')), 'n']],
    group: ['planId'],
    raw: true,
  });
  const byPlan = Object.fromEntries(counts.map((c) => [c.planId, Number(c.n)]));
  res.json({
    items: rows.map((p) => ({ ...p.toJSON(), subscriptions: byPlan[p.id] ?? 0 })),
    stripeEnabled,
  });
});

async function autoSync(req, p) {
  const plain = typeof p.toJSON === 'function' ? p.toJSON() : p;
  if (!stripeEnabled || plain.status !== 'ACTIVE') return { ...plain, stripeError: null };
  try {
    const synced = await syncPlanToStripe(plain.id);
    await audit(req, 'plan.stripe_synced', 'plan', plain.id, `Synced ${plain.name} to Stripe`);
    const syncedPlain = typeof synced.toJSON === 'function' ? synced.toJSON() : synced;
    return { ...syncedPlain, stripeError: null };
  } catch (e) {
    return { ...plain, stripeError: e.message };
  }
}

export const createPlan = handler(async (req, res) => {
  const body = parse(planInput, req.body);
  const p = await PlatformPlan.create(body);
  invalidateSiteCache();
  await audit(req, 'plan.created', 'plan', p.id, `Created plan ${p.name}`);
  res.status(201).json(await autoSync(req, p));
});

export const updatePlan = handler(async (req, res) => {
  const current = await PlatformPlan.findByPk(req.params.id);
  if (!current) throw notFound('Plan');
  const curPlain = current.toJSON();
  const body = parse(planInput, { ...curPlain, ...req.body });
  if (body.highlight) await PlatformPlan.update({ highlight: false }, { where: {} });
  const p = await current.update(body);
  invalidateSiteCache();
  const priceChanged = body.monthlyPrice !== curPlain.monthlyPrice || body.yearlyPrice !== curPlain.yearlyPrice;
  await audit(
    req,
    'plan.updated',
    'plan',
    p.id,
    `Updated plan ${p.name}${
      priceChanged ? ` ($${curPlain.monthlyPrice}/$${curPlain.yearlyPrice} → $${p.monthlyPrice}/$${p.yearlyPrice})` : ''
    }`
  );
  const synced = priceChanged || !p.stripeProductId ? await autoSync(req, p) : { ...p.toJSON(), stripeError: null };
  res.json({ ...synced, priceChanged, needsStripeSync: !synced.stripeProductId && stripeEnabled });
});

export const syncPlanStripe = handler(async (req, res) => {
  const p = await syncPlanToStripe(req.params.id);
  await audit(req, 'plan.stripe_synced', 'plan', p.id, `Synced ${p.name} to Stripe`);
  res.json(p);
});

export const deletePlan = handler(async (req, res) => {
  const n = await PlatformSubscription.count({ where: { planId: req.params.id } });
  if (n) throw badRequest('Firms are on this plan. Archive it instead, so it stops showing on the site.');
  const p = await PlatformPlan.findByPk(req.params.id);
  if (!p) throw notFound('Plan');
  await p.destroy();
  invalidateSiteCache();
  await audit(req, 'plan.deleted', 'plan', p.id, `Deleted plan ${p.name}`);
  res.json({ ok: true });
});
