import { Op } from 'sequelize';
import { z } from 'zod';
import PlatformAuditLog from '../models/PlatformAuditLog.js';
import PlatformFirm from '../models/PlatformFirm.js';
import PlatformFirmUser from '../models/PlatformFirmUser.js';
import { audit } from '../services/platformAuditService.js';
import { stripeEnabled } from '../services/platformBillingService.js';
import { mailEnabled } from '../services/platformMailService.js';
import { getSettings, platformSettingsSchema, saveSettings } from '../services/platformSettingsService.js';
import { badRequest, handler, like, listQuery, offset, parse } from '../utils/platformHttp.js';

export const listFirmUsers = handler(async (req, res) => {
  const q = parse(
    listQuery.extend({
      role: z.enum(['OWNER', 'ATTORNEY', 'STAFF', 'BILLING']).optional(),
      status: z.enum(['INVITED', 'ACTIVE', 'DISABLED']).optional(),
    }),
    req.query
  );
  const where = {};
  if (q.q) {
    where[Op.or] = [{ name: { [Op.like]: like(q.q) } }, { email: { [Op.like]: like(q.q) } }];
  }
  if (q.role) where.role = q.role;
  if (q.status) where.status = q.status;

  const { count: total, rows: items } = await PlatformFirmUser.findAndCountAll({
    where,
    include: [{ model: PlatformFirm, as: 'firm', attributes: ['id', 'name', 'status'] }],
    order: [['createdAt', 'DESC']],
    limit: q.pageSize,
    offset: offset(q.page, q.pageSize),
  });
  res.json({ items, total, page: q.page, pageSize: q.pageSize });
});

export const listAuditLogs = handler(async (req, res) => {
  const q = parse(
    listQuery.extend({
      entityType: z.string().optional(),
      actorId: z.string().optional(),
      days: z.coerce.number().int().min(1).max(3650).optional(),
    }),
    req.query
  );
  const where = {};
  if (q.q) {
    where[Op.or] = [{ summary: { [Op.like]: like(q.q) } }, { actorEmail: { [Op.like]: like(q.q) } }];
  }
  if (q.entityType) where.entityType = q.entityType;
  if (q.actorId) where.actorId = q.actorId;
  if (q.days) where.createdAt = { [Op.gte]: new Date(Date.now() - q.days * 864e5) };

  const { count: total, rows: items } = await PlatformAuditLog.findAndCountAll({
    where,
    order: [['createdAt', 'DESC']],
    limit: q.pageSize,
    offset: offset(q.page, q.pageSize),
  });
  res.json({ items, total, page: q.page, pageSize: q.pageSize });
});

export const getPlatformSettings = handler(async (_req, res) => {
  const siteUrl = process.env.SITE_URL || 'https://practiceportal.alikohub.com';
  res.json({
    settings: await getSettings(),
    integrations: {
      stripe: stripeEnabled,
      stripeWebhook: Boolean(process.env.PLATFORM_STRIPE_WEBHOOK_SECRET || process.env.STRIPE_WEBHOOK_SECRET),
      stripeTax: process.env.STRIPE_TAX === 'on',
      email: mailEnabled,
      mailFrom: process.env.MAIL_FROM || process.env.SMTP_FROM || '',
      siteUrl,
      adminUrl: process.env.ADMIN_URL || `${siteUrl}/platform`,
    },
  });
});

export const updatePlatformSettings = handler(async (req, res) => {
  const value = parse(platformSettingsSchema, req.body);
  if (!value.leadNotifyEmails.length && !value.supportEmail) {
    const msg = 'Add at least one address, so demo requests and support tickets reach someone.';
    throw badRequest(msg, { leadNotifyEmails: [msg], supportEmail: [msg] });
  }
  await saveSettings(value);
  await audit(req, 'settings.updated', 'settings', 'platform', 'Updated platform settings');
  res.json(value);
});
