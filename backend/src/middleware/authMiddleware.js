import { verifyToken } from '../controllers/authController.js';

export function authMiddleware(req, _res, next) {
  let token = null;
  const authHeader = req.headers.authorization;
  if (authHeader && authHeader.startsWith('Bearer ')) {
    token = authHeader.slice(7);
  } else if (typeof req.query?.token === 'string' && req.query.token) {
    // Allow signed token query param for browser download/receipt links
    token = req.query.token;
  }

  if (token) {
    const decoded = verifyToken(token);
    if (decoded) {
      req.user = decoded;
      if (!req.tenantId && decoded.tenant_id) {
        req.tenantId = decoded.tenant_id;
      }
    }
  }
  next();
}

export function isClientUser(req) {
  return req.user?.role === 'CLIENT' || req.user?.user_type === 'client';
}

export function requireAuth(req, res, next) {
  if (!req.user) {
    return res.status(401).json({ success: false, message: 'Authentication required' });
  }
  next();
}

export function requireStaff(req, res, next) {
  if (!req.user) {
    return res.status(401).json({ success: false, message: 'Authentication required' });
  }
  if (isClientUser(req)) {
    return res.status(403).json({ success: false, message: 'Staff permissions required' });
  }
  next();
}

// Permission-aware middleware factory for backend route-level enforcement
// Usage: requirePermission('manage_billing'), requirePermission('manage_team')
const ADMIN_ROLES = new Set(['SUPER_ADMIN', 'FIRM_ADMIN', 'ADMIN']);

const ROLE_DEFAULT_PERMISSIONS = {
  SUPER_ADMIN: ['view_dashboard', 'view_all_matters', 'manage_matters', 'view_all_clients', 'manage_clients', 'view_leads', 'manage_billing', 'manage_team', 'manage_practice_settings', 'view_audit_logs', 'manage_appointments', 'manage_documents', 'manage_tasks', 'send_messages', 'manage_settings'],
  FIRM_ADMIN: ['view_dashboard', 'view_all_matters', 'manage_matters', 'view_all_clients', 'manage_clients', 'view_leads', 'manage_billing', 'manage_team', 'manage_practice_settings', 'view_audit_logs', 'manage_appointments', 'manage_documents', 'manage_tasks', 'send_messages', 'manage_settings'],
  ADMIN: ['view_dashboard', 'view_all_matters', 'manage_matters', 'view_all_clients', 'manage_clients', 'view_leads', 'manage_billing', 'manage_team', 'manage_practice_settings', 'view_audit_logs', 'manage_appointments', 'manage_documents', 'manage_tasks', 'send_messages', 'manage_settings'],
  ATTORNEY: ['view_dashboard', 'manage_matters', 'view_all_clients', 'view_leads', 'manage_appointments', 'manage_documents', 'manage_tasks', 'send_messages'],
  PARALEGAL: ['view_dashboard', 'manage_matters', 'manage_documents', 'manage_tasks', 'send_messages'],
  CASE_MANAGER: ['view_dashboard', 'manage_matters', 'view_all_clients', 'view_leads', 'manage_documents', 'manage_tasks', 'send_messages'],
  INTAKE_SPECIALIST: ['view_dashboard', 'view_leads'],
  BILLING_STAFF: ['view_dashboard', 'manage_billing'],
  STAFF: ['view_dashboard'],
};

export function hasPermission(user, permission) {
  if (!user) return false;
  const role = (user.role || '').toUpperCase();
  if (ADMIN_ROLES.has(role)) return true;
  if (Array.isArray(user.permissions) && user.permissions.length > 0) {
    return user.permissions.includes(permission);
  }
  const defaults = ROLE_DEFAULT_PERMISSIONS[role] || [];
  return defaults.includes(permission);
}

export function requirePermission(...perms) {
  return (req, res, next) => {
    if (!req.user) {
      return res.status(401).json({ success: false, message: 'Authentication required' });
    }
    if (isClientUser(req)) {
      return res.status(403).json({ success: false, message: 'Staff permissions required' });
    }
    for (const perm of perms) {
      if (!hasPermission(req.user, perm)) {
        return res.status(403).json({ success: false, message: `Permission '${perm}' required` });
      }
    }
    next();
  };
}

export default authMiddleware;
