import { Op } from 'sequelize';
import { z } from 'zod';
import sequelize from '../config/database.js';
import PlatformAdminUser from '../models/PlatformAdminUser.js';
import PlatformFirm from '../models/PlatformFirm.js';
import PlatformFirmUser from '../models/PlatformFirmUser.js';
import PlatformLead from '../models/PlatformLead.js';
import PlatformLeadNote from '../models/PlatformLeadNote.js';
import { audit } from '../services/platformAuditService.js';
import { linkFirmToPortal } from '../services/platformProvisionService.js';
import { getSettings } from '../services/platformSettingsService.js';
import { badRequest, handler, like, listQuery, notFound, offset, parse, slugify } from '../utils/platformHttp.js';

const stages = ['NEW', 'CONTACTED', 'DEMO_SCHEDULED', 'PILOT', 'WON', 'LOST'];
const kinds = ['DEMO', 'PILOT', 'WAITLIST', 'SECURITY_OVERVIEW', 'CONTACT'];

export const listLeads = handler(async (req, res) => {
  const q = parse(
    listQuery.extend({
      stage: z.enum(stages).optional(),
      kind: z.enum(kinds).optional(),
      ownerId: z.string().optional(),
      board: z.enum(['true', 'false']).optional(),
    }),
    req.query
  );
  const where = {};
  if (q.q) {
    where[Op.or] = [
      { fullName: { [Op.like]: like(q.q) } },
      { firmName: { [Op.like]: like(q.q) } },
      { email: { [Op.like]: like(q.q) } },
    ];
  }
  if (q.stage) where.stage = q.stage;
  if (q.kind) where.kind = q.kind;
  if (q.ownerId) where.ownerId = q.ownerId;

  const { count: total, rows: items } = await PlatformLead.findAndCountAll({
    where,
    include: [{ model: PlatformAdminUser, as: 'owner', attributes: ['id', 'name'] }],
    order: [['createdAt', 'DESC']],
    limit: q.board === 'true' ? 500 : q.pageSize,
    offset: q.board === 'true' ? 0 : offset(q.page, q.pageSize),
  });
  res.json({ items, total, page: q.page, pageSize: q.pageSize });
});

export const getLead = handler(async (req, res) => {
  const l = await PlatformLead.findByPk(req.params.id, {
    include: [
      { model: PlatformAdminUser, as: 'owner', attributes: ['id', 'name'] },
      { model: PlatformFirm, as: 'firm', attributes: ['id', 'name'] },
      {
        model: PlatformLeadNote,
        as: 'notes',
        include: [{ model: PlatformAdminUser, as: 'author', attributes: ['name'] }],
      },
    ],
    order: [[{ model: PlatformLeadNote, as: 'notes' }, 'createdAt', 'ASC']],
  });
  if (!l) throw notFound('Lead');
  const others = await PlatformLead.findAll({
    where: { email: l.email },
    attributes: ['id', 'kind', 'createdAt', 'stage'],
  });
  const plain = l.toJSON();
  res.json({ ...plain, related: others.filter((o) => o.id !== l.id) });
});

export const createLead = handler(async (req, res) => {
  const body = parse(
    z.object({
      kind: z.enum(kinds).default('DEMO'),
      fullName: z.string().trim().min(1).max(120),
      firmName: z.string().trim().min(1).max(160),
      email: z.string().trim().toLowerCase().email(),
      phone: z.string().trim().max(40).optional(),
      firmSize: z.string().max(20).optional(),
      practiceAreas: z.array(z.string().max(60)).max(16).default([]),
      message: z.string().max(4000).optional(),
    }),
    req.body
  );
  const l = await PlatformLead.create({
    ...body,
    sourcePath: 'added by team',
    ownerId: req.admin.id,
  });
  await audit(req, 'lead.created', 'lead', l.id, `Added lead ${l.firmName}`);
  res.status(201).json(l);
});

export const updateLead = handler(async (req, res) => {
  const body = parse(
    z.object({
      stage: z.enum(stages).optional(),
      ownerId: z.string().nullable().optional(),
      nextStepAt: z.coerce.date().nullable().optional(),
      lostReason: z.string().trim().max(300).nullable().optional(),
      fullName: z.string().trim().min(1).max(120).optional(),
      firmName: z.string().trim().min(1).max(160).optional(),
      phone: z.string().trim().max(40).nullable().optional(),
      firmSize: z.string().max(20).nullable().optional(),
    }),
    req.body
  );
  const cur = await PlatformLead.findByPk(req.params.id);
  if (!cur) throw notFound('Lead');
  if (body.stage === 'WON' && !cur.firmId) {
    throw badRequest('Convert this lead to a firm to mark it won.', {
      stage: ['Use Convert to firm'],
      code: 'CONVERT_TO_WIN',
    });
  }
  if (body.stage === 'LOST' && body.lostReason === undefined && !cur.lostReason) {
    throw badRequest('Add a reason when marking a lead as lost.', { lostReason: ['Required'] });
  }
  const l = await cur.update(body);
  await audit(
    req,
    'lead.updated',
    'lead',
    l.id,
    body.stage ? `Moved ${l.firmName} to ${body.stage.toLowerCase().replace('_', ' ')}` : `Updated lead ${l.firmName}`,
    body
  );
  res.json(l);
});

export const addLeadNote = handler(async (req, res) => {
  const { body } = parse(z.object({ body: z.string().trim().min(1).max(4000) }), req.body);
  const l = await PlatformLead.findByPk(req.params.id);
  if (!l) throw notFound('Lead');
  const n = await PlatformLeadNote.create({ leadId: l.id, authorId: req.admin.id, body });
  await l.update({ updatedAt: new Date() });
  res.status(201).json({ ...n.toJSON(), author: { name: req.admin.name } });
});

export const convertLead = handler(async (req, res) => {
  const l = await PlatformLead.findByPk(req.params.id);
  if (!l) throw notFound('Lead');
  if (l.firmId) throw badRequest('This lead is already a firm.');
  const set = await getSettings();
  const base = slugify(l.firmName) || 'firm';
  let slug = base;
  for (let i = 2; await PlatformFirm.findOne({ where: { slug } }); i++) slug = `${base}-${i}`;
  const founding = l.kind === 'PILOT' || l.plan === 'founding';

  const firm = await sequelize.transaction(async (transaction) => {
    const f = await PlatformFirm.create(
      {
        name: l.firmName,
        slug,
        ownerName: l.fullName,
        ownerEmail: l.email,
        phone: l.phone,
        size: l.firmSize,
        practiceAreas: (l.practiceAreas || []).map((n) => slugify(n)),
        founding,
        status: founding ? 'TRIAL' : 'ONBOARDING',
        trialEndsAt: founding ? new Date(Date.now() + set.trialDays * 864e5) : null,
      },
      { transaction }
    );
    await PlatformFirmUser.create(
      { firmId: f.id, name: l.fullName, email: l.email, role: 'OWNER', status: 'INVITED' },
      { transaction }
    );
    await l.update({ firmId: f.id, stage: 'WON' }, { transaction });
    return f;
  });

  await audit(req, 'lead.converted', 'firm', firm.id, `Converted lead ${l.firmName} into a firm`);
  const linked = await linkFirmToPortal(firm);
  if (linked.tenantId) await audit(req, 'firm.portal_linked', 'firm', firm.id, `Set up ${firm.name} in the portal`);
  res.status(201).json(linked.firm ? linked.firm : firm);
});

export const deleteLead = handler(async (req, res) => {
  const l = await PlatformLead.findByPk(req.params.id);
  if (!l) throw notFound('Lead');
  await l.destroy();
  await audit(req, 'lead.deleted', 'lead', l.id, `Deleted lead ${l.firmName} (${l.email})`);
  res.json({ ok: true });
});
