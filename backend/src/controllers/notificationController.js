import { Op } from 'sequelize';
import { Notification } from '../models/index.js';
import { isClientUser } from '../middleware/authMiddleware.js';

export async function emitNotification({
  tenant_id,
  recipient_type = 'CLIENT',
  recipient_id = null,
  type = 'status',
  title,
  description = null,
  link = null,
}) {
  try {
    if (!tenant_id || !title) return null;
    return await Notification.create({
      tenant_id,
      recipient_type,
      recipient_id,
      type,
      title,
      description,
      link,
    });
  } catch (err) {
    console.warn('[Notification DB Emit Warning]', err.message);
    return null;
  }
}

export const getNotifications = async (req, res, next) => {
  try {
    const where = {};
    if (req.tenantId) where.tenant_id = req.tenantId;

    if (isClientUser(req)) {
      where.recipient_type = 'CLIENT';
      where[Op.or] = [{ recipient_id: req.user.id }, { recipient_id: null }];
    } else {
      where.recipient_type = 'STAFF';
    }

    const rows = await Notification.findAll({
      where,
      order: [['created_at', 'DESC']],
      limit: 50,
    });

    res.json({ success: true, count: rows.length, data: rows });
  } catch (err) {
    next(err);
  }
};

export const markNotificationRead = async (req, res, next) => {
  try {
    const row = await Notification.findByPk(req.params.id);
    if (!row) {
      return res.status(404).json({ success: false, message: 'Notification not found' });
    }
    if (isClientUser(req) && (row.recipient_type !== 'CLIENT' || (row.recipient_id && row.recipient_id !== req.user.id))) {
      return res.status(403).json({ success: false, message: 'Access denied' });
    }
    await row.update({ read_at: new Date() });
    res.json({ success: true, data: row });
  } catch (err) {
    next(err);
  }
};

export const markAllNotificationsRead = async (req, res, next) => {
  try {
    const where = { read_at: null };
    if (req.tenantId) where.tenant_id = req.tenantId;

    if (isClientUser(req)) {
      where.recipient_type = 'CLIENT';
      where[Op.or] = [{ recipient_id: req.user.id }, { recipient_id: null }];
    } else {
      where.recipient_type = 'STAFF';
    }

    await Notification.update({ read_at: new Date() }, { where });
    res.json({ success: true, message: 'All notifications marked as read' });
  } catch (err) {
    next(err);
  }
};

