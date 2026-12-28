import { Op } from 'sequelize';
import { z } from 'zod';
import sequelize from '../config/database.js';
import PlatformAdminUser from '../models/PlatformAdminUser.js';
import PlatformFirm from '../models/PlatformFirm.js';
import PlatformTicket from '../models/PlatformTicket.js';
import PlatformTicketMessage from '../models/PlatformTicketMessage.js';
import { audit } from '../services/platformAuditService.js';
import { sendMail } from '../services/platformMailService.js';
import { handler, like, listQuery, notFound, offset, parse } from '../utils/platformHttp.js';

const statuses = ['OPEN', 'PENDING', 'RESOLVED', 'CLOSED'];
const priorities = ['LOW', 'NORMAL', 'HIGH', 'URGENT'];
const categories = ['BILLING', 'TECHNICAL', 'ONBOARDING', 'ACCOUNT', 'OTHER'];

export const listTickets = handler(async (req, res) => {
  const q = parse(
    listQuery.extend({
      status: z.string().optional(),
      priority: z.enum(priorities).optional(),
      assigneeId: z.string().optional(),
      firmId: z.string().optional(),
    }),
    req.query
  );
  const where = {};
  if (q.status) where.status = { [Op.in]: q.status.split(',') };
  if (q.priority) where.priority = q.priority;
  if (q.assigneeId) where.assigneeId = q.assigneeId;
  if (q.firmId) where.firmId = q.firmId;
  if (q.q) {
    where[Op.or] = [
      { subject: { [Op.like]: like(q.q) } },
      { requesterEmail: { [Op.like]: like(q.q) } },
      { requesterName: { [Op.like]: like(q.q) } },
    ];
  }
  const { count: total, rows: items } = await PlatformTicket.findAndCountAll({
    where,
    include: [
      { model: PlatformFirm, as: 'firm', attributes: ['id', 'name'] },
      { model: PlatformAdminUser, as: 'assignee', attributes: ['id', 'name'] },
    ],
    order: [['updatedAt', 'DESC']],
    limit: q.pageSize,
    offset: offset(q.page, q.pageSize),
  });
  res.json({ items, total, page: q.page, pageSize: q.pageSize });
});

export const getTicket = handler(async (req, res) => {
  const t = await PlatformTicket.findByPk(req.params.id, {
    include: [
      { model: PlatformFirm, as: 'firm', attributes: ['id', 'name', 'status'] },
      { model: PlatformAdminUser, as: 'assignee', attributes: ['id', 'name'] },
      {
        model: PlatformTicketMessage,
        as: 'messages',
        include: [{ model: PlatformAdminUser, as: 'author', attributes: ['name'] }],
      },
    ],
    order: [[{ model: PlatformTicketMessage, as: 'messages' }, 'createdAt', 'ASC']],
  });
  if (!t) throw notFound('Ticket');
  res.json(t);
});

export const createTicket = handler(async (req, res) => {
  const body = parse(
    z.object({
      firmId: z.string().nullable().optional(),
      requesterName: z.string().trim().min(1).max(120),
      requesterEmail: z.string().trim().toLowerCase().email(),
      subject: z.string().trim().min(1).max(200),
      body: z.string().trim().min(1).max(8000),
      priority: z.enum(priorities).default('NORMAL'),
      category: z.enum(categories).default('OTHER'),
    }),
    req.body
  );
  const t = await sequelize.transaction(async (transaction) => {
    const row = await PlatformTicket.create(
      { ...body, assigneeId: req.admin.id },
      { transaction }
    );
    await PlatformTicketMessage.create(
      { ticketId: row.id, fromCustomer: true, body: body.body },
      { transaction }
    );
    return row;
  });
  await audit(req, 'ticket.created', 'ticket', t.id, `Opened ticket #${t.number}: ${t.subject}`);
  res.status(201).json(t);
});

export const updateTicket = handler(async (req, res) => {
  const body = parse(
    z.object({
      status: z.enum(statuses).optional(),
      priority: z.enum(priorities).optional(),
      category: z.enum(categories).optional(),
      assigneeId: z.string().nullable().optional(),
      firmId: z.string().nullable().optional(),
    }),
    req.body
  );
  const cur = await PlatformTicket.findByPk(req.params.id);
  if (!cur) throw notFound('Ticket');
  const t = await cur.update(body);
  await audit(req, 'ticket.updated', 'ticket', t.id, `Updated ticket #${t.number}`, body);
  res.json(t);
});

export const addTicketMessage = handler(async (req, res) => {
  const body = parse(
    z.object({
      body: z.string().trim().min(1).max(8000),
      internal: z.boolean().default(false),
      status: z.enum(statuses).optional(),
    }),
    req.body
  );
  const t = await PlatformTicket.findByPk(req.params.id);
  if (!t) throw notFound('Ticket');
  const m = await PlatformTicketMessage.create({
    ticketId: t.id,
    authorId: req.admin.id,
    body: body.body,
    internal: body.internal,
  });
  const nextStatus = body.status ?? (body.internal ? t.status : 'PENDING');
  await t.update({ status: nextStatus, updatedAt: new Date() });
  let emailed = false;
  if (!body.internal) {
    emailed = await sendMail(
      t.requesterEmail,
      `Re: [#${t.number}] ${t.subject}`,
      `Hi ${t.requesterName},\n\n${body.body}\n\n${req.admin.name}\nPractice Portal support\n\nReply to this email to answer.`
    );
  }
  await audit(
    req,
    body.internal ? 'ticket.note' : 'ticket.replied',
    'ticket',
    t.id,
    `${body.internal ? 'Added a note to' : 'Replied to'} ticket #${t.number}`
  );
  res.status(201).json({ ...m.toJSON(), author: { name: req.admin.name }, emailed, status: nextStatus });
});
