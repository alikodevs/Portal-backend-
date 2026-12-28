import { Op } from 'sequelize';
import { Client, Matter, Document, Appointment, Invoice } from '../models/index.js';
import { isClientUser } from '../middleware/authMiddleware.js';

function sanitizeClient(c) {
  if (!c) return c;
  const plain = typeof c.toJSON === 'function' ? c.toJSON() : { ...c };
  delete plain.password_hash;
  return plain;
}

export const getClients = async (req, res, next) => {
  try {
    const where = {};
    if (req.tenantId) where.tenant_id = req.tenantId;

    const targetUserId = isClientUser(req) ? req.user.id : req.query.user_id;

    if (targetUserId) {
      where[Op.or] = [{ user_id: targetUserId }, { id: targetUserId }];
    }
    if (req.query.id && !isClientUser(req)) where.id = req.query.id;
    if (req.query.email && !isClientUser(req)) where.email = req.query.email;

    const clients = await Client.findAll({
      where,
      attributes: { exclude: ['password_hash'] },
      order: [['created_at', 'DESC']],
    });
    res.json({ success: true, count: clients.length, data: clients.map(sanitizeClient) });
  } catch (err) {
    next(err);
  }
};

export const getClientById = async (req, res, next) => {
  try {
    if (isClientUser(req) && req.params.id !== req.user.id) {
      return res.status(403).json({ success: false, message: 'Access denied' });
    }
    const client = await Client.findByPk(req.params.id, {
      attributes: { exclude: ['password_hash'] },
      include: [
        { model: Matter, as: 'matters' },
        { model: Document, as: 'documents' },
        { model: Appointment, as: 'appointments' },
        { model: Invoice, as: 'invoices' },
      ],
    });
    if (!client) {
      return res.status(404).json({ success: false, message: 'Client not found' });
    }
    res.json({ success: true, data: sanitizeClient(client) });
  } catch (err) {
    next(err);
  }
};

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export const createClient = async (req, res, next) => {
  try {
    const payload = { ...req.body };
    if (!payload.tenant_id && req.tenantId) {
      payload.tenant_id = req.tenantId;
    }
    if (payload.email) {
      payload.email = String(payload.email).trim().toLowerCase();
      if (!EMAIL_RE.test(payload.email)) {
        return res.status(400).json({ success: false, message: 'Please enter a valid email address.' });
      }
      const existing = await Client.findOne({
        where: { tenant_id: payload.tenant_id, email: payload.email },
      });
      if (existing) {
        return res.status(409).json({
          success: false,
          message: `A client with email "${payload.email}" already exists (${existing.full_name}).`,
          existing_client_id: existing.id,
        });
      }
    }
    const client = await Client.create(payload);
    res.status(201).json({ success: true, data: sanitizeClient(client) });
  } catch (err) {
    next(err);
  }
};

export const updateClient = async (req, res, next) => {
  try {
    if (isClientUser(req) && req.params.id !== req.user.id) {
      return res.status(403).json({ success: false, message: 'Access denied' });
    }
    const client = await Client.findByPk(req.params.id);
    if (!client) {
      return res.status(404).json({ success: false, message: 'Client not found' });
    }
    const updates = { ...req.body };
    delete updates.password_hash;
    if (updates.email !== undefined && updates.email !== null && String(updates.email).trim() !== '') {
      updates.email = String(updates.email).trim().toLowerCase();
      if (!EMAIL_RE.test(updates.email)) {
        return res.status(400).json({ success: false, message: 'Please enter a valid email address.' });
      }
      const existing = await Client.findOne({
        where: {
          tenant_id: client.tenant_id,
          email: updates.email,
          id: { [Op.ne]: client.id },
        },
      });
      if (existing) {
        return res.status(409).json({
          success: false,
          message: `Another client (${existing.full_name}) already uses "${updates.email}".`,
          existing_client_id: existing.id,
        });
      }
    }
    await client.update(updates);
    res.json({ success: true, data: sanitizeClient(client) });
  } catch (err) {
    next(err);
  }
};

export const deleteClient = async (req, res, next) => {
  try {
    const client = await Client.findByPk(req.params.id);
    if (!client) {
      return res.status(404).json({ success: false, message: 'Client not found' });
    }
    await client.destroy();
    res.json({ success: true, message: 'Client deleted successfully' });
  } catch (err) {
    next(err);
  }
};
