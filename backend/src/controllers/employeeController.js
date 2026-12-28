import { Employee, CaseAssignment, Matter, Profile } from '../models/index.js';
import { hashPassword } from './authController.js';
import { DEFAULT_TENANT_ID } from '../middleware/tenantMiddleware.js';
import NotificationService from '../services/notificationService.js';

// Map employee role to user login role (preserves built-in and custom role keys)
const mapToUserRole = (empRole, explicitRole) => {
  if (explicitRole && String(explicitRole).trim()) return String(explicitRole).trim();
  if (empRole === 'ADMIN') return 'SUPER_ADMIN';
  if (empRole && String(empRole).trim()) return String(empRole).trim();
  return 'STAFF';
};

export const getEmployees = async (req, res, next) => {
  try {
    const where = {};
    if (req.tenantId) where.tenant_id = req.tenantId;
    if (req.query.role) where.role = req.query.role;
    if (req.query.status) where.status = req.query.status;

    let employees = await Employee.findAll({
      where,
      include: [
        {
          model: CaseAssignment,
          as: 'assignments',
          include: [{ model: Matter, as: 'matter' }],
        },
      ],
      order: [['full_name', 'ASC']],
    });

    // Ensure every staff Profile (e.g. SUPER_ADMIN) has an Employee record so all staff accounts appear
    if (!req.query.role && !req.query.status) {
      const existingEmails = new Set(employees.map((e) => e.email.toLowerCase()));
      const tenantProfiles = await Profile.findAll({
        where: req.tenantId ? { tenant_id: req.tenantId } : {},
        attributes: ['id', 'tenant_id', 'email', 'full_name', 'role', 'phone', 'permissions', 'password_hash'],
      });
      const missingStaffProfiles = tenantProfiles.filter(
        (p) => p.email && p.role !== 'CLIENT' && !existingEmails.has(p.email.toLowerCase())
      );
      if (missingStaffProfiles.length > 0) {
        for (const p of missingStaffProfiles) {
          const empRole = p.role === 'SUPER_ADMIN' ? 'ADMIN' : (p.role || 'STAFF');
          const created = await Employee.create({
            tenant_id: p.tenant_id || req.tenantId || DEFAULT_TENANT_ID,
            full_name: p.full_name || p.email.split('@')[0],
            email: p.email,
            phone: p.phone || null,
            role: empRole,
            department: 'all',
            status: 'ACTIVE',
            permissions: Array.isArray(p.permissions) ? p.permissions : [],
          });
          await p.update({ employee_id: created.id }).catch(() => {});
        }
        employees = await Employee.findAll({
          where,
          include: [
            {
              model: CaseAssignment,
              as: 'assignments',
              include: [{ model: Matter, as: 'matter' }],
            },
          ],
          order: [['full_name', 'ASC']],
        });
      }
    }

    const emails = employees.map((e) => e.email.toLowerCase());
    let profileMap = new Map();

    if (emails.length > 0) {
      const profiles = await Profile.findAll({
        where: {
          email: emails,
          ...(req.tenantId ? { tenant_id: req.tenantId } : {}),
        },
        attributes: ['id', 'email', 'role', 'password_hash'],
      });
      profiles.forEach((p) => {
        profileMap.set(p.email.toLowerCase(), p);
      });
    }

    const data = employees.map((e) => {
      const p = profileMap.get(e.email.toLowerCase());
      const json = e.toJSON();
      json.has_credentials = Boolean(p && p.password_hash);
      json.portal_role = p?.role || mapToUserRole(e.role);
      json.assignments_count = json.assignments ? json.assignments.length : 0;
      return json;
    });

    res.json({ success: true, count: data.length, data });
  } catch (err) {
    next(err);
  }
};

export const getEmployeeById = async (req, res, next) => {
  try {
    const employee = await Employee.findByPk(req.params.id, {
      include: [
        {
          model: CaseAssignment,
          as: 'assignments',
          include: [{ model: Matter, as: 'matter' }],
        },
      ],
    });
    if (!employee) {
      return res.status(404).json({ success: false, message: 'Employee not found' });
    }

    const profile = await Profile.findOne({
      where: { email: employee.email },
      attributes: ['id', 'email', 'role', 'password_hash'],
    });

    const json = employee.toJSON();
    json.has_credentials = Boolean(profile && profile.password_hash);
    json.portal_role = profile?.role || mapToUserRole(employee.role);
    json.assignments_count = json.assignments ? json.assignments.length : 0;

    res.json({ success: true, data: json });
  } catch (err) {
    next(err);
  }
};

export const createEmployee = async (req, res, next) => {
  try {
    const payload = { ...req.body };
    const password = payload.password;
    delete payload.password;
    const notifyEmail = payload.notify_email !== false && payload.notify_email !== 'false';
    delete payload.notify_email;

    if (!payload.tenant_id && req.tenantId) payload.tenant_id = req.tenantId;

    const employee = await Employee.create(payload);

    // If initial password was supplied, provision login credentials
    let hasCreds = false;
    let emailNotification = null;
    const userRole = mapToUserRole(employee.role, payload.portal_role);

    if (password && password.trim()) {
      const tenantId = employee.tenant_id || req.tenantId || DEFAULT_TENANT_ID;
      const passwordHash = hashPassword(password.trim());

      let profile = await Profile.findOne({ where: { email: employee.email } });
      if (profile) {
        await profile.update({
          password_hash: passwordHash,
          role: userRole,
          full_name: employee.full_name,
          phone: employee.phone,
          tenant_id: tenantId,
          permissions: payload.permissions || employee.permissions || [],
        });
      } else {
        await Profile.create({
          tenant_id: tenantId,
          email: employee.email,
          full_name: employee.full_name,
          phone: employee.phone,
          role: userRole,
          password_hash: passwordHash,
          permissions: payload.permissions || employee.permissions || [],
        });
      }
      hasCreds = true;

      // Send credentials notification email via SMTP if requested
      if (notifyEmail) {
        try {
          emailNotification = await NotificationService.sendStaffCredentialsEmail({
            employee,
            password: password.trim(),
            role: userRole,
            department: employee.department,
          });
        } catch (emailErr) {
          console.error('Failed to send staff credentials email:', emailErr);
          emailNotification = { success: false, error: emailErr.message };
        }
      }
    }

    const result = employee.toJSON();
    result.has_credentials = hasCreds;
    result.portal_role = userRole;
    if (emailNotification) {
      result.email_notification = emailNotification;
    }

    res.status(201).json({ success: true, data: result });
  } catch (err) {
    next(err);
  }
};

export const updateEmployee = async (req, res, next) => {
  try {
    const employee = await Employee.findByPk(req.params.id);
    if (!employee) {
      return res.status(404).json({ success: false, message: 'Employee not found' });
    }

    const payload = { ...req.body };
    const password = payload.password;
    delete payload.password;
    const notifyEmail = payload.notify_email === true || payload.notify_email === 'true';
    delete payload.notify_email;

    await employee.update(payload);

    // Sync profile attributes (role, name, phone, permissions, credentials)
    let profile = await Profile.findOne({ where: { email: employee.email } });
    const userRole = mapToUserRole(employee.role, payload.portal_role);
    const profileUpdates = {
      full_name: employee.full_name,
      phone: employee.phone,
      employee_id: employee.id,
      role: userRole,
    };
    if (payload.permissions) {
      profileUpdates.permissions = payload.permissions;
    }
    if (password && password.trim()) {
      profileUpdates.password_hash = hashPassword(password.trim());
    }

    if (profile) {
      await profile.update(profileUpdates);
    } else {
      await Profile.create({
        tenant_id: employee.tenant_id || req.tenantId || DEFAULT_TENANT_ID,
        employee_id: employee.id,
        email: employee.email,
        full_name: employee.full_name,
        phone: employee.phone,
        role: userRole,
        permissions: payload.permissions || employee.permissions || [],
        password_hash: password && password.trim() ? hashPassword(password.trim()) : hashPassword('staff123456'),
      });
    }

    let emailNotification = null;
    if (password && password.trim() && notifyEmail) {
      try {
        emailNotification = await NotificationService.sendStaffCredentialsEmail({
          employee,
          password: password.trim(),
          role: userRole,
          department: employee.department,
        });
      } catch (emailErr) {
        console.error('Failed to send staff credentials email on update:', emailErr);
        emailNotification = { success: false, error: emailErr.message };
      }
    }

    const resData = employee.toJSON();
    if (emailNotification) {
      resData.email_notification = emailNotification;
    }

    res.json({ success: true, data: resData });
  } catch (err) {
    next(err);
  }
};

export const deleteEmployee = async (req, res, next) => {
  try {
    const employee = await Employee.findByPk(req.params.id);
    if (!employee) {
      return res.status(404).json({ success: false, message: 'Employee not found' });
    }
    await employee.destroy();
    res.json({ success: true, message: 'Employee deleted successfully' });
  } catch (err) {
    next(err);
  }
};

// Create or reset staff login credentials
export const setEmployeeCredentials = async (req, res, next) => {
  try {
    const { id } = req.params;
    const { password, role, permissions } = req.body;
    const notifyEmail = req.body.notify_email !== false && req.body.notify_email !== 'false';

    if (!password || !password.trim()) {
      return res.status(400).json({ success: false, message: 'Password is required' });
    }

    const employee = await Employee.findByPk(id);
    if (!employee) {
      return res.status(404).json({ success: false, message: 'Employee not found' });
    }

    const tenantId = employee.tenant_id || req.tenantId || DEFAULT_TENANT_ID;
    const userRole = mapToUserRole(employee.role, role);
    const passwordHash = hashPassword(password.trim());

    if (permissions) {
      await employee.update({ permissions });
    }

    let profile = await Profile.findOne({ where: { email: employee.email } });

    if (profile) {
      await profile.update({
        password_hash: passwordHash,
        role: userRole,
        employee_id: employee.id,
        permissions: permissions || employee.permissions || profile.permissions || [],
        full_name: employee.full_name,
        phone: employee.phone,
        tenant_id: tenantId,
      });
    } else {
      profile = await Profile.create({
        tenant_id: tenantId,
        employee_id: employee.id,
        email: employee.email,
        full_name: employee.full_name,
        phone: employee.phone,
        role: userRole,
        permissions: permissions || employee.permissions || [],
        password_hash: passwordHash,
      });
    }

    let emailNotification = null;
    if (notifyEmail) {
      try {
        emailNotification = await NotificationService.sendStaffCredentialsEmail({
          employee,
          password: password.trim(),
          role: userRole,
          department: employee.department,
        });
      } catch (emailErr) {
        console.error('Failed to send staff credentials email:', emailErr);
        emailNotification = { success: false, error: emailErr.message };
      }
    }

    res.json({
      success: true,
      message: `Login credentials successfully configured for ${employee.full_name}`,
      data: {
        email: employee.email,
        role: profile.role,
        has_credentials: true,
        email_notification: emailNotification,
      },
    });
  } catch (err) {
    next(err);
  }
};

// Dispatch or resend staff credentials email on demand
export const sendEmployeeCredentials = async (req, res, next) => {
  try {
    const { id } = req.params;
    const { password, role } = req.body || {};

    const employee = await Employee.findByPk(id);
    if (!employee) {
      return res.status(404).json({ success: false, message: 'Employee not found' });
    }

    let profile = await Profile.findOne({ where: { email: employee.email } });
    const userRole = mapToUserRole(employee.role, role || profile?.role);

    // If explicit new password provided, update hash in profile
    if (password && password.trim()) {
      const tenantId = employee.tenant_id || req.tenantId || DEFAULT_TENANT_ID;
      const passwordHash = hashPassword(password.trim());
      if (profile) {
        await profile.update({ password_hash: passwordHash, role: userRole });
      } else {
        profile = await Profile.create({
          tenant_id: tenantId,
          employee_id: employee.id,
          email: employee.email,
          full_name: employee.full_name,
          phone: employee.phone,
          role: userRole,
          password_hash: passwordHash,
        });
      }
    }

    const emailResult = await NotificationService.sendStaffCredentialsEmail({
      employee,
      password: password && password.trim() ? password.trim() : null,
      role: userRole,
      department: employee.department,
    });

    res.json({
      success: true,
      message: emailResult?.success
        ? `Login credentials successfully emailed to ${employee.email}`
        : `Credentials email dispatched to ${employee.email}`,
      data: {
        email: employee.email,
        role: userRole,
        has_credentials: Boolean(profile?.password_hash),
        email_result: emailResult,
      },
    });
  } catch (err) {
    next(err);
  }
};

// Get all cases assigned to a specific employee
export const getEmployeeCases = async (req, res, next) => {
  try {
    const { id } = req.params;
    const assignments = await CaseAssignment.findAll({
      where: { employee_id: id },
      include: [{ model: Matter, as: 'matter' }],
      order: [['assigned_at', 'DESC']],
    });

    res.json({ success: true, count: assignments.length, data: assignments });
  } catch (err) {
    next(err);
  }
};

// Batch update cases assigned to an employee
export const assignCasesToEmployee = async (req, res, next) => {
  try {
    const { id } = req.params;
    const { matter_ids = [], assignment_role = 'PARALEGAL' } = req.body;
    const employee = await Employee.findByPk(id);
    if (!employee) {
      return res.status(404).json({ success: false, message: 'Employee not found' });
    }

    const tenantId = employee.tenant_id || req.tenantId || DEFAULT_TENANT_ID;

    // Remove existing assignments for this employee not in matter_ids
    const existing = await CaseAssignment.findAll({ where: { employee_id: id } });
    for (const a of existing) {
      if (!matter_ids.includes(a.matter_id)) {
        await a.destroy();
        const m = await Matter.findByPk(a.matter_id);
        if (m) {
          let sids = [];
          try {
            sids = Array.isArray(m.assigned_staff_ids) ? m.assigned_staff_ids : JSON.parse(m.assigned_staff_ids || '[]');
          } catch {
            sids = [];
          }
          await m.update({ assigned_staff_ids: sids.filter((sid) => sid !== id) });
        }
      }
    }

    // Add new assignments
    for (const matterId of matter_ids) {
      const found = await CaseAssignment.findOne({
        where: { employee_id: id, matter_id: matterId },
      });
      if (found) {
        await found.update({ status: 'ACTIVE', assignment_role });
      } else {
        await CaseAssignment.create({
          tenant_id: tenantId,
          employee_id: id,
          matter_id: matterId,
          assignment_role,
          status: 'ACTIVE',
          assigned_at: new Date(),
          assigned_by: req.user?.id || null,
        });
      }

      const m = await Matter.findByPk(matterId);
      if (m) {
        let sids = [];
        try {
          sids = Array.isArray(m.assigned_staff_ids) ? m.assigned_staff_ids : JSON.parse(m.assigned_staff_ids || '[]');
        } catch {
          sids = [];
        }
        if (!sids.includes(id)) {
          sids.push(id);
          await m.update({ assigned_staff_ids: sids });
        }
      }
    }

    const updated = await CaseAssignment.findAll({
      where: { employee_id: id },
      include: [{ model: Matter, as: 'matter' }],
    });

    res.json({
      success: true,
      message: `Updated case assignments for ${employee.full_name}`,
      count: updated.length,
      data: updated,
    });
  } catch (err) {
    next(err);
  }
};
