export type PermissionKey =
  | 'view_dashboard'
  | 'view_all_matters'
  | 'manage_matters'
  | 'manage_team'
  | 'manage_billing'
  | 'view_leads'
  | 'view_all_clients'
  | 'manage_clients'
  | 'view_audit_logs'
  | 'manage_practice_settings'
  | 'manage_appointments'
  | 'manage_documents'
  | 'manage_tasks'
  | 'send_messages'
  | 'manage_settings';

export interface PermissionDefinition {
  key: PermissionKey;
  label: string;
  description: string;
  category: 'Dashboard' | 'Matters & Cases' | 'Operations' | 'Administration' | 'Financials';
}

export const ALL_PERMISSIONS: PermissionDefinition[] = [
  {
    key: 'view_dashboard',
    label: 'View Dashboard',
    description: 'Access the staff dashboard overview with stats, charts, and activity feed.',
    category: 'Dashboard',
  },
  {
    key: 'view_all_matters',
    label: 'View All Firm Matters',
    description: 'SuperAdmin/Manager firm-wide caseload visibility. When unchecked, staff only view their assigned matters.',
    category: 'Matters & Cases',
  },
  {
    key: 'manage_matters',
    label: 'Manage & Edit Matters',
    description: 'Create matters, move workflow stages, write notes, and complete document checklists.',
    category: 'Matters & Cases',
  },
  {
    key: 'view_all_clients',
    label: 'View All Clients',
    description: 'Access the firm-wide client directory instead of only assigned clients.',
    category: 'Operations',
  },
  {
    key: 'manage_clients',
    label: 'Create & Edit Clients',
    description: 'Add new clients, edit client profiles, and manage client information.',
    category: 'Operations',
  },
  {
    key: 'view_leads',
    label: 'Leads & Consultations',
    description: 'Review new client intake leads, evaluate consultations, and schedule discovery calls.',
    category: 'Operations',
  },
  {
    key: 'manage_appointments',
    label: 'Appointments & Calendar',
    description: 'View, create, accept, reschedule, and cancel client appointments and consultations.',
    category: 'Operations',
  },
  {
    key: 'manage_documents',
    label: 'Documents & Files',
    description: 'Upload, review, approve, request, and manage case documents and client files.',
    category: 'Operations',
  },
  {
    key: 'manage_tasks',
    label: 'Tasks & Deadlines',
    description: 'Create, assign, complete, and track tasks and deadline reminders.',
    category: 'Operations',
  },
  {
    key: 'send_messages',
    label: 'Messages & Communication',
    description: 'Send and receive messages with clients and other staff members.',
    category: 'Operations',
  },
  {
    key: 'manage_billing',
    label: 'Billing & Invoices',
    description: 'View financial revenue cards, issue invoices, track payments, and review retainers.',
    category: 'Financials',
  },
  {
    key: 'manage_team',
    label: 'Team & Assignments',
    description: 'Manage staff profiles, assign caseloads, and configure roles & permissions.',
    category: 'Administration',
  },
  {
    key: 'manage_practice_settings',
    label: 'Practice & Matter Configuration',
    description: 'Toggle practice areas on/off, customize matter types, and edit pipeline stages.',
    category: 'Administration',
  },
  {
    key: 'view_audit_logs',
    label: 'Audit & Compliance Logs',
    description: 'Inspect compliance audit trails, authentication logs, and security histories.',
    category: 'Administration',
  },
  {
    key: 'manage_settings',
    label: 'Firm Settings',
    description: 'Access and modify firm-wide configuration, integrations, and system settings.',
    category: 'Administration',
  },
];

export const PERMISSION_CATEGORIES = ['Dashboard', 'Matters & Cases', 'Operations', 'Financials', 'Administration'] as const;

export const ROLE_DEFAULT_PERMISSIONS: Record<string, PermissionKey[]> = {
  SUPER_ADMIN: ALL_PERMISSIONS.map(p => p.key),
  FIRM_ADMIN: ALL_PERMISSIONS.map(p => p.key),
  ADMIN: ALL_PERMISSIONS.map(p => p.key),
  ATTORNEY: [
    'view_dashboard',
    'manage_matters',
    'view_all_clients',
    'view_leads',
    'manage_appointments',
    'manage_documents',
    'manage_tasks',
    'send_messages',
  ],
  PARALEGAL: [
    'view_dashboard',
    'manage_matters',
    'manage_documents',
    'manage_tasks',
    'send_messages',
  ],
  CASE_MANAGER: [
    'view_dashboard',
    'manage_matters',
    'view_all_clients',
    'view_leads',
    'manage_documents',
    'manage_tasks',
    'send_messages',
  ],
  INTAKE_SPECIALIST: [
    'view_dashboard',
    'view_leads',
  ],
  BILLING_STAFF: [
    'view_dashboard',
    'manage_billing',
  ],
  STAFF: [
    'view_dashboard',
  ],
};

export function hasPermission(
  user: { role?: string; permissions?: string[] } | null | undefined,
  permission: PermissionKey
): boolean {
  if (!user) return false;
  const role = (user.role || '').toUpperCase();
  if (role === 'SUPER_ADMIN' || role === 'FIRM_ADMIN' || role === 'ADMIN') return true;

  if (Array.isArray(user.permissions) && user.permissions.length > 0) {
    return user.permissions.includes(permission);
  }

  // Fallback to role defaults only when no explicit permissions array is set
  const defaults = ROLE_DEFAULT_PERMISSIONS[role] || [];
  return defaults.includes(permission);
}

export function isSuperAdmin(user: { role?: string } | null | undefined): boolean {
  if (!user) return false;
  const role = (user.role || '').toUpperCase();
  return role === 'SUPER_ADMIN' || role === 'FIRM_ADMIN' || role === 'ADMIN';
}

export function formatRoleName(
  roleKey: string,
  customRoles?: Array<{ key: string; name: string }>
): string {
  const builtIn: Record<string, string> = {
    SUPER_ADMIN: 'Super Admin',
    FIRM_ADMIN: 'Firm Admin',
    ADMIN: 'Admin',
    ATTORNEY: 'Attorney',
    PARALEGAL: 'Paralegal',
    CASE_MANAGER: 'Case Manager',
    INTAKE_SPECIALIST: 'Intake Specialist',
    BILLING_STAFF: 'Billing Specialist',
    STAFF: 'Staff',
  };
  if (builtIn[roleKey]) return builtIn[roleKey];
  const custom = customRoles?.find((r) => r.key === roleKey);
  if (custom) return custom.name;
  return roleKey.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());
}
