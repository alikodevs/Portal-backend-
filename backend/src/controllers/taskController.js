import { Op } from 'sequelize';
import { Task, Matter, Employee, Profile } from '../models/index.js';
import { isClientUser } from '../middleware/authMiddleware.js';
import { emitNotification } from './notificationController.js';

export const getTasks = async (req, res, next) => {
  try {
    const where = {};
    if (req.tenantId) where.tenant_id = req.tenantId;
    if (req.query.matter_id) where.matter_id = req.query.matter_id;
    if (req.query.status) where.status = req.query.status;
    if (req.query.priority) where.priority = req.query.priority;

    if (isClientUser(req)) {
      const clientMatters = await Matter.findAll({
        where: { client_id: req.user.id },
        attributes: ['id'],
      });
      const matterIds = clientMatters.map((m) => m.id);
      if (!matterIds.length) {
        return res.json({ success: true, count: 0, data: [] });
      }
      where.matter_id = where.matter_id
        ? matterIds.includes(where.matter_id)
          ? where.matter_id
          : null
        : { [Op.in]: matterIds };
      where.client_visible = true;
    }

    const tasks = await Task.findAll({
      where,
      include: [
        { model: Matter, as: 'matter', attributes: ['id', 'title', 'client_id'] },
        { model: Employee, as: 'assigned_employee', attributes: ['id', 'full_name', 'email', 'role'] },
        { model: Profile, as: 'assigned_profile', attributes: ['id', 'full_name', 'email'] },
      ],
      order: [['created_at', 'DESC']],
    });
    res.json({ success: true, count: tasks.length, data: tasks });
  } catch (err) {
    next(err);
  }
};

export const getTaskById = async (req, res, next) => {
  try {
    const task = await Task.findByPk(req.params.id, {
      include: [
        { model: Matter, as: 'matter' },
        { model: Employee, as: 'assigned_employee' },
        { model: Profile, as: 'assigned_profile' },
      ],
    });
    if (!task) {
      return res.status(404).json({ success: false, message: 'Task not found' });
    }
    if (isClientUser(req)) {
      if (!task.client_visible || task.matter?.client_id !== req.user.id) {
        return res.status(403).json({ success: false, message: 'Access denied' });
      }
    }
    res.json({ success: true, data: task });
  } catch (err) {
    next(err);
  }
};

export const createTask = async (req, res, next) => {
  try {
    const payload = { ...req.body };
    if (!payload.tenant_id && req.tenantId) payload.tenant_id = req.tenantId;

    const task = await Task.create(payload);

    if (task.client_visible && task.matter_id) {
      const matter = await Matter.findByPk(task.matter_id);
      if (matter?.client_id) {
        await emitNotification({
          tenant_id: task.tenant_id,
          recipient_type: 'CLIENT',
          recipient_id: matter.client_id,
          type: 'task',
          title: 'New Action Item Assigned',
          description: task.title,
          link: '/client',
        });
      }
    }

    res.status(201).json({ success: true, data: task });
  } catch (err) {
    next(err);
  }
};

export const updateTask = async (req, res, next) => {
  try {
    const task = await Task.findByPk(req.params.id);
    if (!task) {
      return res.status(404).json({ success: false, message: 'Task not found' });
    }
    await task.update(req.body);
    res.json({ success: true, data: task });
  } catch (err) {
    next(err);
  }
};

export const completeClientTask = async (req, res, next) => {
  try {
    const task = await Task.findByPk(req.params.id, {
      include: [{ model: Matter, as: 'matter' }],
    });
    if (!task) {
      return res.status(404).json({ success: false, message: 'Task not found' });
    }
    if (isClientUser(req) && (!task.client_visible || task.matter?.client_id !== req.user.id)) {
      return res.status(403).json({ success: false, message: 'Access denied' });
    }
    const nextStatus = task.status === 'DONE' ? 'OPEN' : 'DONE';
    await task.update({ status: nextStatus });

    if (isClientUser(req) && nextStatus === 'DONE') {
      await emitNotification({
        tenant_id: task.tenant_id,
        recipient_type: 'STAFF',
        recipient_id: null,
        type: 'task',
        title: 'Client Completed Action Item',
        description: task.title,
        link: '/app/tasks',
      });
    }

    res.json({ success: true, data: task });
  } catch (err) {
    next(err);
  }
};

export const deleteTask = async (req, res, next) => {
  try {
    const task = await Task.findByPk(req.params.id);
    if (!task) {
      return res.status(404).json({ success: false, message: 'Task not found' });
    }
    await task.destroy();
    res.json({ success: true, message: 'Task deleted successfully' });
  } catch (err) {
    next(err);
  }
};
