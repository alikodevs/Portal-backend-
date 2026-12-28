import { Profile, Tenant, Task } from '../models/index.js';

export const getProfiles = async (req, res, next) => {
  try {
    const where = {};
    if (req.tenantId) where.tenant_id = req.tenantId;
    if (req.query.role) where.role = req.query.role;

    const profiles = await Profile.findAll({
      where,
      include: [{ model: Tenant, as: 'tenant', attributes: ['id', 'name', 'subdomain'] }],
      order: [['created_at', 'DESC']],
    });
    res.json({ success: true, count: profiles.length, data: profiles });
  } catch (err) {
    next(err);
  }
};

export const getProfileById = async (req, res, next) => {
  try {
    const profile = await Profile.findByPk(req.params.id, {
      include: [
        { model: Tenant, as: 'tenant' },
        { model: Task, as: 'user_tasks' },
      ],
    });
    if (!profile) {
      return res.status(404).json({ success: false, message: 'Profile not found' });
    }
    res.json({ success: true, data: profile });
  } catch (err) {
    next(err);
  }
};

export const createProfile = async (req, res, next) => {
  try {
    const payload = { ...req.body };
    if (!payload.tenant_id && req.tenantId) payload.tenant_id = req.tenantId;

    const profile = await Profile.create(payload);
    res.status(201).json({ success: true, data: profile });
  } catch (err) {
    next(err);
  }
};

export const updateProfile = async (req, res, next) => {
  try {
    const profile = await Profile.findByPk(req.params.id);
    if (!profile) {
      return res.status(404).json({ success: false, message: 'Profile not found' });
    }
    await profile.update(req.body);
    res.json({ success: true, data: profile });
  } catch (err) {
    next(err);
  }
};
