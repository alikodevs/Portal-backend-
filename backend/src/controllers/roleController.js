import { Op } from 'sequelize';
import { CustomRole, Employee, Profile } from '../models/index.js';
import { DEFAULT_TENANT_ID } from '../middleware/tenantMiddleware.js';

const RESERVED_ROLE_KEYS = new Set([
  'SUPER_ADMIN',
  'FIRM_ADMIN',
  'ADMIN',
  'ATTORNEY',
  'PARALEGAL',
  'CASE_MANAGER',
  'INTAKE_SPECIALIST',
  'BILLING_STAFF',
  'STAFF',
  'CLIENT',
]);

function normalizeRoleKey(name) {
  return String(name || '')
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 80);
}

function serializeRole(role) {
  const plain = role?.toJSON ? role.toJSON() : { ...role };
  if (typeof plain.permissions === 'string') {
    try {
      plain.permissions = JSON.parse(plain.permissions);
    } catch {
      plain.permissions = [];
    }
  }
  if (!Array.isArray(plain.permissions)) {
    plain.permissions = [];
  }
  return plain;
}

export const getRoles = async (req, res, next) => {
  try {
    const tenantId = req.tenantId || DEFAULT_TENANT_ID;
    const customRoles = await CustomRole.findAll({
      where: {
        [Op.or]: [{ tenant_id: tenantId }, { tenant_id: null }],
      },
      order: [['created_at', 'ASC']],
    });

    res.json({
      success: true,
      data: customRoles.map(serializeRole),
    });
  } catch (err) {
    next(err);
  }
};

export const createRole = async (req, res, next) => {
  try {
    const { name, description = '', permissions = [], color = 'indigo' } = req.body || {};
    if (!name || !String(name).trim()) {
      return res.status(400).json({ success: false, message: 'Role name is required' });
    }

    const key = normalizeRoleKey(name);
    if (!key) {
      return res.status(400).json({ success: false, message: 'Invalid role name' });
    }
    if (RESERVED_ROLE_KEYS.has(key)) {
      return res.status(409).json({ success: false, message: `Role '${key}' is a built-in system role` });
    }

    const tenantId = req.tenantId || DEFAULT_TENANT_ID;
    const existing = await CustomRole.findOne({
      where: {
        key,
        [Op.or]: [{ tenant_id: tenantId }, { tenant_id: null }],
      },
    });
    if (existing) {
      return res.status(409).json({ success: false, message: `A custom role with key '${key}' already exists` });
    }

    const created = await CustomRole.create({
      tenant_id: tenantId,
      key,
      name: String(name).trim(),
      description: String(description || '').trim() || null,
      permissions: Array.isArray(permissions) ? permissions : [],
      color: String(color || 'indigo'),
    });

    res.status(201).json({ success: true, data: serializeRole(created) });
  } catch (err) {
    next(err);
  }
};

export const updateRole = async (req, res, next) => {
  try {
    const role = await CustomRole.findByPk(req.params.id);
    if (!role) {
      return res.status(404).json({ success: false, message: 'Custom role not found' });
    }

    const { name, description, permissions, color, sync_members = true } = req.body || {};
    const updates = { updated_at: new Date() };
    if (name !== undefined && String(name).trim()) updates.name = String(name).trim();
    if (description !== undefined) updates.description = String(description || '').trim() || null;
    if (Array.isArray(permissions)) updates.permissions = permissions;
    if (color !== undefined) updates.color = String(color);

    await role.update(updates);

    // Sync updated permissions to existing employees & profiles assigned to this custom role
    if (sync_members && Array.isArray(permissions)) {
      await Employee.update(
        { permissions },
        { where: { role: role.key, ...(req.tenantId ? { tenant_id: req.tenantId } : {}) } }
      ).catch(() => {});
      await Profile.update(
        { permissions },
        { where: { role: role.key, ...(req.tenantId ? { tenant_id: req.tenantId } : {}) } }
      ).catch(() => {});
    }

    res.json({ success: true, data: serializeRole(role) });
  } catch (err) {
    next(err);
  }
};

export const deleteRole = async (req, res, next) => {
  try {
    const role = await CustomRole.findByPk(req.params.id);
    if (!role) {
      return res.status(404).json({ success: false, message: 'Custom role not found' });
    }
    await role.destroy();
    res.json({ success: true, message: 'Custom role deleted successfully' });
  } catch (err) {
    next(err);
  }
};
