import { Op } from 'sequelize';
import { z } from 'zod';
import PlatformFirm from '../models/PlatformFirm.js';
import PlatformInvoice from '../models/PlatformInvoice.js';
import PlatformPlan from '../models/PlatformPlan.js';
import PlatformSubscription from '../models/PlatformSubscription.js';
import { audit } from '../services/platformAuditService.js';
import { mrrCents } from '../services/platformBillingService.js';
import { badRequest, handler, like, listQuery, notFound, offset, parse } from '../utils/platformHttp.js';

export const listInvoices = handler(async (req, res) => {
  const q = parse(
    listQuery.extend({
      status: z.enum(['DRAFT', 'OPEN', 'PAID', 'VOID', 'UNCOLLECTIBLE', 'OVERDUE']).optional(),
      firmId: z.string().optional(),
    }),
    req.query
  );
  const where = {};
  if (q.status === 'OVERDUE') {
    where.status = 'OPEN';
    where.dueDate = { [Op.lt]: new Date() };
  } else if (q.status) {
    where.status = q.status;
  }
  if (q.firmId) where.firmId = q.firmId;
  if (q.q) {
    const matchingFirms = await PlatformFirm.findAll({
      where: { name: { [Op.like]: like(q.q) } },
      attributes: ['id'],
      raw: true,
    });
    const firmIds = matchingFirms.map((f) => f.id);
    where[Op.or] = [
      { number: { [Op.like]: like(q.q) } },
      ...(firmIds.length ? [{ firmId: { [Op.in]: firmIds } }] : []),
    ];
  }
  const { count: total, rows: items } = await PlatformInvoice.findAndCountAll({
    where,
    include: [{ model: PlatformFirm, as: 'firm', attributes: ['id', 'name'] }],
    order: [['createdAt', 'DESC']],
    limit: q.pageSize,
    offset: offset(q.page, q.pageSize),
  });
  res.json({ items, total, page: q.page, pageSize: q.pageSize });
});

export const updateInvoice = handler(async (req, res) => {
  const body = parse(z.object({ status: z.enum(['OPEN', 'PAID', 'VOID', 'UNCOLLECTIBLE']) }), req.body);
  const inv = await PlatformInvoice.findByPk(req.params.id);
  if (!inv) throw notFound('Invoice');
  if (inv.stripeInvoiceId) {
    throw badRequest('This invoice is managed in Stripe. Change it there and it updates here automatically.');
  }
  const row = await inv.update({
    status: body.status,
    paidAt: body.status === 'PAID' ? new Date() : null,
    amountPaid: body.status === 'PAID' ? inv.amountDue : 0,
  });
  await audit(
    req,
    'billing.invoice_status',
    'firm',
    inv.firmId,
    `Marked invoice ${inv.number ?? inv.id.slice(0, 8)} ${body.status.toLowerCase()}`
  );
  res.json(row);
});

export const listSubscriptions = handler(async (req, res) => {
  const q = parse(z.object({ status: z.string().optional() }), req.query);
  const where = q.status ? { status: { [Op.in]: q.status.split(',') } } : {};
  const rows = await PlatformSubscription.findAll({
    where,
    include: [
      { model: PlatformPlan, as: 'plan' },
      { model: PlatformFirm, as: 'firm', attributes: ['id', 'name', 'founding', 'status'] },
    ],
    order: [['updatedAt', 'DESC']],
  });
  res.json(
    rows.map((s) => {
      const plain = s.toJSON();
      return { ...plain, mrr: mrrCents(plain, plain.plan) };
    })
  );
});
