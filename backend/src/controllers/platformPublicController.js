import rateLimit from 'express-rate-limit';
import { Op } from 'sequelize';
import { z } from 'zod';
import sequelize from '../config/database.js';
import PlatformContentEntry from '../models/PlatformContentEntry.js';
import PlatformFirm from '../models/PlatformFirm.js';
import PlatformFirmUser from '../models/PlatformFirmUser.js';
import PlatformLead from '../models/PlatformLead.js';
import PlatformPlan from '../models/PlatformPlan.js';
import PlatformTicket from '../models/PlatformTicket.js';
import PlatformTicketMessage from '../models/PlatformTicketMessage.js';
import { audit } from '../services/platformAuditService.js';
import { CONTENT_DEFAULTS, CONTENT_KEYS } from '../services/platformContentService.js';
import { sendMail } from '../services/platformMailService.js';
import { getSettings } from '../services/platformSettingsService.js';
import { handler, parse } from '../utils/platformHttp.js';

let cache = null;
const TTL = 60_000;
export const invalidateSiteCache = () => {
  cache = null;
};

const getSiteUrl = () => process.env.SITE_URL || 'https://practiceportal.alikohub.com';
const getAdminUrl = () => process.env.ADMIN_URL || `${getSiteUrl()}/platform`;

async function buildSite() {
  const rows = await PlatformContentEntry.findAll();
  const by = Object.fromEntries(rows.map((r) => [r.key, r.published]));
  const content = Object.fromEntries(CONTENT_KEYS.map((k) => [k, by[k] ?? CONTENT_DEFAULTS[k]]));
  const plans = await PlatformPlan.findAll({
    where: { status: { [Op.ne]: 'ARCHIVED' } },
    order: [['sortOrder', 'ASC']],
  });
  const set = await getSettings();
  const n = await PlatformFirm.count({
    where: {
      founding: true,
      status: { [Op.in]: ['ONBOARDING', 'TRIAL', 'ACTIVE', 'PAST_DUE'] },
    },
  });
  const site = { ...content.site, contactEmail: content.site.contactEmail || set.supportEmail };
  return {
    ...content,
    site,
    practiceAreas: (content.practiceAreas || []).filter((p) => p.enabled),
    plans: plans.map((p) => ({
      code: p.code,
      name: p.name,
      who: p.tagline,
      monthly: p.monthlyPrice,
      yearly: p.yearlyPrice,
      features: p.features,
      highlight: p.highlight,
      soon: p.status === 'COMING_SOON',
    })),
    founding: {
      enabled: content.site.founding.enabled,
      places: set.foundingPlaces,
      remaining: Math.max(0, set.foundingPlaces - n),
      line: content.site.founding.line,
    },
    generatedAt: new Date().toISOString(),
  };
}

export const getPublicSite = handler(async (req, res) => {
  if (!cache || Date.now() - cache.at > TTL) {
    const body = await buildSite();
    cache = {
      at: Date.now(),
      body,
      etag: `"${Buffer.from(JSON.stringify(body)).length.toString(36)}-${Date.now().toString(36)}"`,
    };
  }
  res.set('Cache-Control', 'public, max-age=60, stale-while-revalidate=300');
  res.set('ETag', cache.etag);
  if (req.get('if-none-match') === cache.etag) return res.status(304).end();
  res.json(cache.body);
});

export const publicFormLimiter = rateLimit({
  windowMs: 10 * 60 * 1000,
  limit: 8,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Too many requests from this connection. Try again in a few minutes.' },
});

const leadInput = z.object({
  kind: z.enum(['demo', 'pilot', 'waitlist', 'security_overview', 'contact']).default('demo'),
  full_name: z.string().trim().min(1).max(120),
  firm_name: z.string().trim().min(1).max(160),
  email: z.string().trim().toLowerCase().email(),
  phone: z.string().trim().max(40).optional(),
  firm_size: z.string().trim().max(20).optional(),
  practice_areas: z.array(z.string().trim().max(60)).max(16).default([]),
  preferred_slot: z.string().trim().max(60).optional(),
  message: z.string().trim().max(4000).optional(),
  plan: z.string().trim().max(40).optional(),
  source_path: z.string().trim().max(200).optional(),
  website: z.string().max(0, '').optional(),
});

const KIND_LABEL = {
  demo: 'Demo request',
  pilot: 'Founding pilot request',
  waitlist: 'Growth waitlist',
  security_overview: 'Security overview request',
  contact: 'Contact',
};

export const submitPublicLead = handler(async (req, res) => {
  const raw = req.body ?? {};
  if (typeof raw.website === 'string' && raw.website.length) return res.status(201).json({ ok: true });
  const b = parse(leadInput, raw);
  const lead = await PlatformLead.create({
    kind: b.kind.toUpperCase(),
    fullName: b.full_name,
    firmName: b.firm_name,
    email: b.email,
    phone: b.phone ?? null,
    firmSize: b.firm_size ?? null,
    practiceAreas: b.practice_areas,
    preferredSlot: b.preferred_slot ?? null,
    message: b.message ?? null,
    plan: b.plan ?? null,
    sourcePath: b.source_path ?? null,
  });
  await audit(null, 'lead.received', 'lead', lead.id, `${KIND_LABEL[b.kind]} from ${b.firm_name}`);
  const set = await getSettings();
  const lines = [
    `${KIND_LABEL[b.kind]} from the website`,
    '',
    `Name: ${b.full_name}`,
    `Firm: ${b.firm_name}`,
    `Email: ${b.email}`,
    `Phone: ${b.phone ?? '—'}`,
    `Firm size: ${b.firm_size ?? '—'}`,
    `Practice areas: ${b.practice_areas.join(', ') || '—'}`,
    `Preferred time: ${b.preferred_slot ?? '—'}`,
    '',
    b.message ?? '',
    '',
    `Open in the dashboard: ${getAdminUrl()}/leads/${lead.id}`,
  ];
  void sendMail(set.leadNotifyEmails, `${KIND_LABEL[b.kind]}: ${b.firm_name}`, lines.join('\n'));
  if (set.sendLeadAutoReply) {
    void sendMail(
      b.email,
      'We got your request · Practice Portal',
      `Hi ${b.full_name.split(' ')[0]},\n\nThanks for your interest in Practice Portal. We'll email you within one business day${
        b.kind === 'demo' || b.kind === 'pilot' ? ' to confirm a time' : ''
      }.\n\nPractice Portal\n${getSiteUrl()}`
    );
  }
  res.status(201).json({ ok: true });
});

export const submitPublicSupport = handler(async (req, res) => {
  const raw = req.body ?? {};
  if (typeof raw.website === 'string' && raw.website.length) return res.status(201).json({ ok: true });
  const b = parse(
    z.object({
      name: z.string().trim().min(1).max(120),
      email: z.string().trim().toLowerCase().email(),
      firm: z.string().trim().max(160).optional(),
      subject: z.string().trim().min(1).max(200),
      message: z.string().trim().min(1).max(8000),
      category: z.enum(['BILLING', 'TECHNICAL', 'ONBOARDING', 'ACCOUNT', 'OTHER']).default('OTHER'),
    }),
    raw
  );
  const user = await PlatformFirmUser.findOne({ where: { email: b.email } });
  const t = await sequelize.transaction(async (transaction) => {
    const row = await PlatformTicket.create(
      {
        firmId: user?.firmId ?? null,
        requesterName: b.name,
        requesterEmail: b.email,
        subject: b.subject,
        category: b.category,
      },
      { transaction }
    );
    await PlatformTicketMessage.create(
      {
        ticketId: row.id,
        fromCustomer: true,
        body: b.firm ? `Firm: ${b.firm}\n\n${b.message}` : b.message,
      },
      { transaction }
    );
    return row;
  });
  const set = await getSettings();
  if (set.supportEmail) {
    void sendMail(
      set.supportEmail,
      `New support ticket #${t.number}: ${t.subject}`,
      `${b.name} <${b.email}>\n\n${b.message}\n\n${getAdminUrl()}/support/${t.id}`
    );
  }
  res.status(201).json({ ok: true, number: t.number });
});
