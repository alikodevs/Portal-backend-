export const PERMISSIONS = [
  'firms:read',
  'firms:write',
  'users:read',
  'users:write',
  'billing:read',
  'billing:write',
  'plans:write',
  'leads:read',
  'leads:write',
  'content:read',
  'content:write',
  'content:publish',
  'support:read',
  'support:write',
  'team:manage',
  'audit:read',
  'settings:write',
];

const ALL = [...PERMISSIONS];

export const ROLE_PERMISSIONS = {
  OWNER: ALL,
  ADMIN: ALL.filter((p) => p !== 'settings:write'),
  SALES: ['firms:read', 'firms:write', 'users:read', 'billing:read', 'leads:read', 'leads:write', 'content:read', 'support:read'],
  SUPPORT: ['firms:read', 'users:read', 'users:write', 'billing:read', 'leads:read', 'support:read', 'support:write', 'audit:read'],
  FINANCE: ['firms:read', 'users:read', 'billing:read', 'billing:write', 'plans:write', 'leads:read', 'support:read', 'audit:read'],
  CONTENT: ['content:read', 'content:write', 'content:publish', 'leads:read', 'firms:read'],
};

export const ROLE_LABEL = {
  OWNER: 'Owner',
  ADMIN: 'Admin',
  SALES: 'Sales',
  SUPPORT: 'Support',
  FINANCE: 'Finance',
  CONTENT: 'Content editor',
};

export const can = (role, perm) => Boolean(ROLE_PERMISSIONS[role]?.includes(perm));
