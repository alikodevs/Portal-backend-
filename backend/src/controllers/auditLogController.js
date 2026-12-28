import { AuditLog } from '../models/index.js';

export const getAuditLogs = async (req, res, next) => {
  try {
    const where = {};
    if (req.tenantId) where.tenant_id = req.tenantId;
    if (req.query.entity_type) where.entity_type = req.query.entity_type;
    if (req.query.entity_id) where.entity_id = req.query.entity_id;
    if (req.query.actor_user_id) where.actor_user_id = req.query.actor_user_id;

    const limit = parseInt(req.query.limit, 10) || 50;
    const offset = parseInt(req.query.offset, 10) || 0;

    const { count, rows: logs } = await AuditLog.findAndCountAll({
      where,
      limit,
      offset,
      order: [['created_at', 'DESC']],
    });

    res.json({ success: true, count, data: logs });
  } catch (err) {
    next(err);
  }
};

export const createAuditLog = async (req, res, next) => {
  try {
    const payload = { ...req.body };
    if (!payload.tenant_id && req.tenantId) payload.tenant_id = req.tenantId;

    if (!payload.entity_type && (payload.resource_type || payload.type)) {
      payload.entity_type = payload.resource_type || payload.type;
    }
    if (!payload.entity_id && (payload.resource_id || payload.id)) {
      payload.entity_id = payload.resource_id || payload.id;
    }
    if (!payload.metadata && payload.details) {
      payload.metadata = payload.details;
    }
    if (!payload.entity_type) {
      payload.entity_type = 'general';
    }

    const log = await AuditLog.create(payload);
    res.status(201).json({ success: true, data: log });
  } catch (err) {
    next(err);
  }
};
