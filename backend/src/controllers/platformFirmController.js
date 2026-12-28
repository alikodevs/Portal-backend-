import { fn, col, Op } from 'sequelize';
import { z } from 'zod';
import sequelize from '../config/database.js';
import PlatformAuditLog from '../models/PlatformAuditLog.js';
import PlatformFirm from '../models/PlatformFirm.js';
import PlatformFirmUser from '../models/PlatformFirmUser.js';
import PlatformInvoice from '../models/PlatformInvoice.js';
import PlatformLead from '../models/PlatformLead.js';
import PlatformPlan from '../models/PlatformPlan.js';
import PlatformSubscription from '../models/PlatformSubscription.js';
import PlatformTicket from '../models/PlatformTicket.js';
import { audit } from '../services/platformAuditService.js';
import {
  createCheckoutLink,
  createPortalLink,
  mrrCents,
  setCancelAtPeriodEnd,
  stripeEnabled,
  updateStripeSubscription,
} from '../services/platformBillingService.js';
import {
  linkFirmToPortal,
  listPortalTenants,
  portalStatus,
  syncFirmStatusToTenant,
} from '../services/platformProvisionService.js';
import { getSettings } from '../services/platformSettingsService.js';
import { sendMail } from '../services/platformMailService.js';
import { HttpError, badRequest, handler, like, listQuery, notFound, offset, parse, slugify } from '../utils/platformHttp.js';

const firmStatuses = ['ONBOARDING', 'TRIAL', 'ACTIVE', 'PAST_DUE', 'SUSPENDED', 'CANCELLED'];
const userRoles = ['OWNER', 'ATTORNEY', 'STAFF', 'BILLING'];

const firmInput = z.object({
  name: z.string().trim().min(2).max(120),
  ownerName: z.string().trim().min(1).max(120),
  ownerEmail: z.string().trim().toLowerCase().email(),
  phone: z.string().trim().max(40).optional().nullable(),
  website: z.string().trim().max(200).optional().nullable(),
  city: z.string().trim().max(80).optional().nullable(),
  state: z.string().trim().max(2).optional().nullable(),
  size: z.string().trim().max(20).optional().nullable(),
  practiceAreas: z.array(z.string().max(40)).max(20).default([]),
  founding: z.boolean().default(false),
  tenantId: z.string().trim().max(80).optional().nullable(),
  appUrl: z.string().trim().max(200).optional().nullable(),
  notes: z.string().max(5000).optional().nullable(),
});

export const seatRule = (p) =>
  p.maxSeats === p.minSeats
    ? `${p.name} is for ${p.minSeats} user${p.minSeats === 1 ? '' : 's'}.`
    : `${p.name} is for ${p.minSeats}${p.maxSeats ? `–${p.maxSeats}` : ' or more'} users.`;

async function uniqueSlug(name) {
  const base = slugify(name) || 'firm';
  let slug = base;
  for (let i = 2; await PlatformFirm.findOne({ where: { slug } }); i++) slug = `${base}-${i}`;
  return slug;
}

export const listFirms = handler(async (req, res) => {
  const q = parse(
    listQuery.extend({
      status: z.enum(firmStatuses).optional(),
      plan: z.string().optional(),
      founding: z.enum(['true', 'false']).optional(),
      sort: z.enum(['recent', 'name', 'mrr']).default('recent'),
    }),
    req.query
  );
  const where = {};
  if (q.q) {
    where[Op.or] = [
      { name: { [Op.like]: like(q.q) } },
      { ownerEmail: { [Op.like]: like(q.q) } },
      { ownerName: { [Op.like]: like(q.q) } },
      { city: { [Op.like]: like(q.q) } },
    ];
  }
  if (q.status) where.status = q.status;
  if (q.founding) where.founding = q.founding === 'true';

  if (q.plan) {
    const planRow = await PlatformPlan.findOne({ where: { code: q.plan }, attributes: ['id'], raw: true });
    const subFirms = planRow
      ? await PlatformSubscription.findAll({ where: { planId: planRow.id }, attributes: ['firmId'], raw: true })
      : [];
    where.id = { [Op.in]: subFirms.map((s) => s.firmId) };
  }

  const { count: total, rows } = await PlatformFirm.findAndCountAll({
    where,
    include: [{ model: PlatformSubscription, as: 'subscription', include: [{ model: PlatformPlan, as: 'plan' }] }],
    order: q.sort === 'name' ? [['name', 'ASC']] : [['createdAt', 'DESC']],
    limit: q.sort === 'mrr' ? 1000 : q.pageSize,
    offset: q.sort === 'mrr' ? 0 : offset(q.page, q.pageSize),
    distinct: true,
  });

  const ids = rows.map((r) => r.id);
  const seatRows = ids.length
    ? await PlatformFirmUser.findAll({
        where: { firmId: { [Op.in]: ids }, status: { [Op.in]: ['ACTIVE', 'INVITED'] } },
        attributes: ['firmId', [fn('COUNT', col('id')), 'n']],
        group: ['firmId'],
        raw: true,
      })
    : [];
  const used = Object.fromEntries(seatRows.map((r) => [r.firmId, Number(r.n)]));

  let items = rows.map((f) => {
    const plain = f.toJSON();
    return {
      ...plain,
      usersCount: used[f.id] ?? 0,
      mrr: plain.subscription ? mrrCents(plain.subscription, plain.subscription.plan) : 0,
    };
  });

  if (q.sort === 'mrr') {
    const start = offset(q.page, q.pageSize);
    items = items.sort((a, b) => b.mrr - a.mrr).slice(start, start + q.pageSize);
  }
  res.json({ items, total, page: q.page, pageSize: q.pageSize });
});

export const createFirm = handler(async (req, res) => {
  const body = parse(
    firmInput.extend({
      status: z.enum(['ONBOARDING', 'TRIAL', 'ACTIVE']).default('ONBOARDING'),
      leadId: z.string().optional(),
    }),
    req.body
  );
  const set = await getSettings();
  const slug = await uniqueSlug(body.name);
  const firm = await sequelize.transaction(async (transaction) => {
    const f = await PlatformFirm.create(
      {
        ...body,
        slug,
        trialEndsAt: body.status === 'TRIAL' ? new Date(Date.now() + set.trialDays * 864e5) : null,
      },
      { transaction }
    );
    await PlatformFirmUser.create(
      { firmId: f.id, name: body.ownerName, email: body.ownerEmail, role: 'OWNER', status: 'INVITED' },
      { transaction }
    );
    if (body.leadId) {
      await PlatformLead.update({ firmId: f.id, stage: 'WON' }, { where: { id: body.leadId }, transaction });
    }
    return f;
  });

  await audit(req, 'firm.created', 'firm', firm.id, `Added firm ${firm.name}`);
  const linked = await linkFirmToPortal(firm);
  if (linked.tenantId) await audit(req, 'firm.portal_linked', 'firm', firm.id, `Set up ${firm.name} in the portal`);
  res.status(201).json(linked.firm ? linked.firm : firm);
});

export const getPortalStatus = handler(async (_req, res) => {
  const unlinked = await PlatformFirm.count({ where: { tenantId: null } });
  res.json({ ...portalStatus(), unlinked });
});

export const retryFirmPortal = handler(async (req, res) => {
  if (!portalStatus().connected) {
    throw badRequest("The portal connection isn't set up on the server yet.");
  }
  const r = await linkFirmToPortal(req.params.id);
  if (!r.firm) throw notFound('Firm');
  if (r.error) throw new HttpError(502, `The portal couldn't set this firm up: ${r.error}`);
  await audit(req, 'firm.portal_linked', 'firm', r.firm.id, `Set up ${r.firm.name} in the portal`);
  res.json(r.firm);
});

export const importFromPortal = handler(async (req, res) => {
  const tenants = await listPortalTenants().catch((e) => {
    throw badRequest(e.message);
  });
  const existing = await PlatformFirm.findAll({ attributes: ['tenantId'], raw: true });
  const known = new Set(existing.map((r) => r.tenantId).filter(Boolean));
  const added = [];
  const skipped = [];
  for (const t of tenants) {
    if (known.has(t.tenantId)) continue;
    if (!t.ownerEmail) {
      skipped.push(`${t.name} (no owner email)`);
      continue;
    }
    const f = await PlatformFirm.create({
      name: t.name,
      slug: await uniqueSlug(t.slug || t.name),
      status: 'ACTIVE',
      ownerName: t.ownerName || t.name,
      ownerEmail: t.ownerEmail.toLowerCase(),
      tenantId: t.tenantId,
      portalSyncedAt: new Date(),
    });
    await PlatformFirmUser.create({
      firmId: f.id,
      name: f.ownerName,
      email: f.ownerEmail,
      role: 'OWNER',
      status: 'ACTIVE',
    });
    added.push(f.name);
  }
  if (added.length) {
    await audit(
      req,
      'firm.portal_imported',
      'firm',
      'portal',
      `Imported ${added.length} ${added.length === 1 ? 'firm' : 'firms'} from the portal: ${added.join(', ')}`
    );
  }
  res.json({ added, skipped });
});

export const getFirm = handler(async (req, res) => {
  const f = await PlatformFirm.findByPk(req.params.id, {
    include: [
      { model: PlatformSubscription, as: 'subscription', include: [{ model: PlatformPlan, as: 'plan' }] },
      { model: PlatformFirmUser, as: 'users' },
      { model: PlatformInvoice, as: 'invoices' },
      { model: PlatformTicket, as: 'tickets' },
    ],
    order: [
      [{ model: PlatformFirmUser, as: 'users' }, 'createdAt', 'ASC'],
      [{ model: PlatformInvoice, as: 'invoices' }, 'createdAt', 'DESC'],
      [{ model: PlatformTicket, as: 'tickets' }, 'updatedAt', 'DESC'],
    ],
  });
  if (!f) throw notFound('Firm');
  const leads = await PlatformLead.findAll({ where: { firmId: f.id }, order: [['createdAt', 'DESC']] });
  const activity = await PlatformAuditLog.findAll({
    where: { entityType: 'firm', entityId: f.id },
    order: [['createdAt', 'DESC']],
    limit: 30,
  });
  const plain = f.toJSON();
  plain.invoices = (plain.invoices || []).slice(0, 24);
  plain.tickets = (plain.tickets || []).slice(0, 10);
  const seatsUsed = (plain.users || []).filter((u) => u.status !== 'DISABLED').length;
  res.json({
    ...plain,
    leads,
    activity,
    seatsUsed,
    mrr: plain.subscription ? mrrCents(plain.subscription, plain.subscription.plan) : 0,
    stripeEnabled,
  });
});

export const updateFirm = handler(async (req, res) => {
  const body = parse(firmInput.partial(), req.body);
  const cur = await PlatformFirm.findByPk(req.params.id);
  if (!cur) throw notFound('Firm');
  const f = await cur.update(body);
  await audit(req, 'firm.updated', 'firm', f.id, `Updated ${f.name}`, Object.keys(body));
  res.json(f);
});

export const setFirmStatus = handler(async (req, res) => {
  const body = parse(
    z.object({ status: z.enum(firmStatuses), reason: z.string().trim().max(500).optional() }),
    req.body
  );
  const cur = await PlatformFirm.findByPk(req.params.id);
  if (!cur) throw notFound('Firm');
  const f = await cur.update({ status: body.status });
  await syncFirmStatusToTenant(f);
  await audit(
    req,
    'firm.status',
    'firm',
    f.id,
    `Set ${f.name} to ${body.status.toLowerCase().replace('_', ' ')}${body.reason ? `: ${body.reason}` : ''}`
  );
  res.json(f);
});

export const deleteFirm = handler(async (req, res) => {
  const f = await PlatformFirm.findByPk(req.params.id, {
    include: [{ model: PlatformSubscription, as: 'subscription' }],
  });
  if (!f) throw notFound('Firm');
  if (f.subscription?.stripeSubscriptionId && f.subscription.status !== 'CANCELED') {
    throw badRequest("Cancel this firm's Stripe subscription before deleting it.");
  }
  await f.destroy();
  await audit(req, 'firm.deleted', 'firm', f.id, `Deleted firm ${f.name}`);
  res.json({ ok: true });
});

const userInput = z.object({
  name: z.string().trim().min(1).max(120),
  email: z.string().trim().toLowerCase().email(),
  role: z.enum(userRoles).default('ATTORNEY'),
  status: z.enum(['INVITED', 'ACTIVE', 'DISABLED']).default('INVITED'),
  barNumber: z.string().trim().max(40).optional().nullable(),
});

export const addFirmUser = handler(async (req, res) => {
  const body = parse(userInput, req.body);
  const f = await PlatformFirm.findByPk(req.params.id, {
    include: [
      { model: PlatformSubscription, as: 'subscription' },
      { model: PlatformFirmUser, as: 'users' },
    ],
  });
  if (!f) throw notFound('Firm');
  const u = await PlatformFirmUser.create({ ...body, firmId: f.id });
  const usedCount = (f.users || []).filter((x) => x.status !== 'DISABLED').length + 1;
  await audit(req, 'firm.user_added', 'firm', f.id, `Added ${u.name} (${u.role.toLowerCase()}) to ${f.name}`);
  res.status(201).json({ user: u, overSeats: f.subscription ? usedCount > f.subscription.seats : false });
});

export const updateFirmUser = handler(async (req, res) => {
  const body = parse(userInput.partial(), req.body);
  const u = await PlatformFirmUser.findOne({ where: { id: req.params.userId, firmId: req.params.id } });
  if (!u) throw notFound('User');
  await u.update(body);
  await audit(req, 'firm.user_updated', 'firm', req.params.id, `Updated ${u.name}`, body);
  res.json(u);
});

export const deleteFirmUser = handler(async (req, res) => {
  const u = await PlatformFirmUser.findOne({ where: { id: req.params.userId, firmId: req.params.id } });
  if (!u) throw notFound('User');
  await u.destroy();
  await audit(req, 'firm.user_removed', 'firm', req.params.id, `Removed ${u.name}`);
  res.json({ ok: true });
});

const subInput = z.object({
  planId: z.string().min(1),
  interval: z.enum(['MONTH', 'YEAR']),
  seats: z.number().int().min(1).max(500),
  status: z.enum(['INCOMPLETE', 'TRIALING', 'ACTIVE', 'PAST_DUE', 'PAUSED', 'CANCELED']).optional(),
  discountPercent: z.number().int().min(0).max(100).optional(),
  discountEndsAt: z.coerce.date().nullable().optional(),
  trialEndsAt: z.coerce.date().nullable().optional(),
});

export const upsertSubscription = handler(async (req, res) => {
  const body = parse(subInput, req.body);
  const f = await PlatformFirm.findByPk(req.params.id, {
    include: [{ model: PlatformSubscription, as: 'subscription' }],
  });
  if (!f) throw notFound('Firm');
  const plan = await PlatformPlan.findByPk(body.planId);
  if (!plan) throw notFound('Plan');
  if (body.seats < plan.minSeats || (plan.maxSeats && body.seats > plan.maxSeats)) {
    const msg = seatRule(plan);
    throw badRequest(msg, { seats: [msg] });
  }
  const linked = f.subscription?.stripeSubscriptionId;
  if (linked) {
    await updateStripeSubscription(f.subscription, plan, body);
    const row = await f.subscription.update({ planId: plan.id, interval: body.interval, seats: body.seats });
    await audit(
      req,
      'subscription.changed',
      'firm',
      f.id,
      `Changed ${f.name} to ${plan.name}, ${body.seats} users, billed ${body.interval === 'YEAR' ? 'yearly' : 'monthly'} (Stripe)`
    );
    return res.json(row);
  }
  const values = {
    firmId: f.id,
    planId: plan.id,
    interval: body.interval,
    seats: body.seats,
    status: body.status ?? f.subscription?.status ?? 'ACTIVE',
    discountPercent: body.discountPercent ?? f.subscription?.discountPercent ?? 0,
    discountEndsAt: body.discountEndsAt === undefined ? f.subscription?.discountEndsAt ?? null : body.discountEndsAt,
    trialEndsAt: body.trialEndsAt === undefined ? f.subscription?.trialEndsAt ?? null : body.trialEndsAt,
  };
  const row = f.subscription
    ? await f.subscription.update(values)
    : await PlatformSubscription.create(values);

  if (values.status === 'ACTIVE' && ['ONBOARDING', 'TRIAL'].includes(f.status)) {
    await f.update({ status: 'ACTIVE' });
    await syncFirmStatusToTenant(f);
  }
  if (values.status === 'TRIALING' && f.status === 'ONBOARDING') {
    await f.update({ status: 'TRIAL', trialEndsAt: values.trialEndsAt });
    await syncFirmStatusToTenant(f);
  }
  await audit(
    req,
    f.subscription ? 'subscription.changed' : 'subscription.created',
    'firm',
    f.id,
    `${f.subscription ? 'Changed' : 'Started'} ${f.name}: ${plan.name}, ${body.seats} users, billed ${
      body.interval === 'YEAR' ? 'yearly' : 'monthly'
    }`
  );
  res.json(row);
});

export const cancelSubscription = handler(async (req, res) => {
  const { atPeriodEnd } = parse(z.object({ atPeriodEnd: z.boolean().default(true) }), req.body);
  const f = await PlatformFirm.findByPk(req.params.id, {
    include: [{ model: PlatformSubscription, as: 'subscription' }],
  });
  if (!f?.subscription) throw notFound('Subscription');
  const sub = f.subscription;
  if (sub.stripeSubscriptionId) {
    if (!atPeriodEnd) throw badRequest('Cancel immediately from the Stripe dashboard so any refund is handled there.');
    await setCancelAtPeriodEnd(sub, true);
    await sub.update({ cancelAtPeriodEnd: true });
  } else if (atPeriodEnd) {
    await sub.update({ cancelAtPeriodEnd: true });
  } else {
    await sub.update({ status: 'CANCELED', canceledAt: new Date() });
    await f.update({ status: 'CANCELLED' });
    await syncFirmStatusToTenant(f);
  }
  await audit(
    req,
    'subscription.cancelled',
    'firm',
    f.id,
    `Cancelled ${f.name}'s subscription${atPeriodEnd ? ' at period end' : ' now'}`
  );
  res.json({ ok: true });
});

export const resumeSubscription = handler(async (req, res) => {
  const f = await PlatformFirm.findByPk(req.params.id, {
    include: [{ model: PlatformSubscription, as: 'subscription' }],
  });
  if (!f?.subscription) throw notFound('Subscription');
  if (f.subscription.stripeSubscriptionId) await setCancelAtPeriodEnd(f.subscription, false);
  await f.subscription.update({ cancelAtPeriodEnd: false });
  await audit(req, 'subscription.resumed', 'firm', f.id, `Kept ${f.name}'s subscription running`);
  res.json({ ok: true });
});

export const firmCheckoutLink = handler(async (req, res) => {
  const body = parse(
    z.object({
      planId: z.string(),
      interval: z.enum(['MONTH', 'YEAR']),
      seats: z.number().int().min(1).max(500),
      trialDays: z.number().int().min(0).max(90).default(0),
      email: z.boolean().default(false),
    }),
    req.body
  );
  const f = await PlatformFirm.findByPk(req.params.id);
  if (!f) throw notFound('Firm');
  const url = await createCheckoutLink(f.id, body);
  let emailed = false;
  if (body.email) {
    emailed = await sendMail(
      f.ownerEmail,
      'Start your Practice Portal subscription',
      `Hi ${f.ownerName},\n\nHere's the secure link to start ${f.name}'s Practice Portal subscription. It opens a Stripe checkout page where you add your card.\n\n${url}\n\nThe link expires in 24 hours. Reply to this email if you have any questions.\n\nPractice Portal`
    );
  }
  await audit(
    req,
    'billing.checkout_link',
    'firm',
    f.id,
    `Created a checkout link for ${f.name}${emailed ? ' and emailed it' : ''}`
  );
  res.json({ url, emailed });
});

export const firmPortalLink = handler(async (req, res) => {
  const url = await createPortalLink(req.params.id);
  await audit(req, 'billing.portal_link', 'firm', req.params.id, 'Opened a Stripe billing portal link');
  res.json({ url });
});

export const recordInvoice = handler(async (req, res) => {
  const body = parse(
    z.object({
      amount: z.number().positive().max(1_000_000),
      dueDate: z.coerce.date().optional(),
      number: z.string().trim().max(40).optional(),
      periodStart: z.coerce.date().optional(),
      periodEnd: z.coerce.date().optional(),
    }),
    req.body
  );
  const f = await PlatformFirm.findByPk(req.params.id);
  if (!f) throw notFound('Firm');
  const inv = await PlatformInvoice.create({
    firmId: f.id,
    number: body.number || null,
    amountDue: Math.round(body.amount * 100),
    dueDate: body.dueDate || null,
    periodStart: body.periodStart || null,
    periodEnd: body.periodEnd || null,
    status: 'OPEN',
  });
  await audit(req, 'billing.invoice_recorded', 'firm', f.id, `Recorded invoice ${inv.number ?? ''} for $${body.amount.toFixed(2)}`);
  res.status(201).json(inv);
});
