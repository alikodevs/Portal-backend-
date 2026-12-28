import { Sequelize, Model } from 'sequelize';
import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: path.resolve(__dirname, '../../.env') });

const {
  DB_HOST = '127.0.0.1',
  DB_PORT = 3306,
  DB_USER = 'root',
  DB_PASSWORD = '',
  DB_NAME = 'serawitlaw_db',
  DB_LOGGING = 'false',
} = process.env;

const tenantPool = new Map();

/**
 * List of standard model names in the system
 */
export const MODEL_NAMES = [
  'Tenant',
  'Profile',
  'Client',
  'Lead',
  'Matter',
  'Employee',
  'CaseAssignment',
  'Task',
  'Document',
  'Appointment',
  'Invoice',
  'PaymentPlan',
  'Payment',
  'PaymentReminder',
  'MessageThread',
  'Message',
  'InjuryCaseDetail',
  'IntakeResponse',
  'USCISForm',
  'AuditLog',
  'PracticeArea',
  'MatterType',
  'StageTemplate',
  'Notification',
];

/**
 * Creates isolated models and registers associations for a Sequelize instance.
 */
export function buildTenantModels(sequelizeInstance, baseModels) {
  const models = {};

  for (const name of MODEL_NAMES) {
    const orig = baseModels[name];
    if (!orig) continue;

    const SubModel = class extends Model {};
    Object.defineProperty(SubModel, 'name', { value: name });

    SubModel.init(orig.rawAttributes, {
      ...orig.options,
      sequelize: sequelizeInstance,
    });

    models[name] = SubModel;
  }

  // Set up associations for this tenant instance
  const {
    Tenant,
    Profile,
    Client,
    Lead,
    Matter,
    Employee,
    CaseAssignment,
    Task,
    Document,
    Appointment,
    Invoice,
    PaymentPlan,
    Payment,
    PaymentReminder,
    MessageThread,
    Message,
    InjuryCaseDetail,
    IntakeResponse,
    AuditLog,
    PracticeArea,
    MatterType,
    StageTemplate,
  } = models;

  // Tenant associations
  Tenant.hasMany(Profile, { foreignKey: 'tenant_id', as: 'profiles', onDelete: 'SET NULL' });
  Profile.belongsTo(Tenant, { foreignKey: 'tenant_id', as: 'tenant' });

  Tenant.hasMany(Client, { foreignKey: 'tenant_id', as: 'clients', onDelete: 'CASCADE' });
  Client.belongsTo(Tenant, { foreignKey: 'tenant_id', as: 'tenant' });

  Tenant.hasMany(Lead, { foreignKey: 'tenant_id', as: 'leads', onDelete: 'CASCADE' });
  Lead.belongsTo(Tenant, { foreignKey: 'tenant_id', as: 'tenant' });

  Tenant.hasMany(Matter, { foreignKey: 'tenant_id', as: 'matters', onDelete: 'CASCADE' });
  Matter.belongsTo(Tenant, { foreignKey: 'tenant_id', as: 'tenant' });

  Tenant.hasMany(Employee, { foreignKey: 'tenant_id', as: 'employees', onDelete: 'CASCADE' });
  Employee.belongsTo(Tenant, { foreignKey: 'tenant_id', as: 'tenant' });

  Tenant.hasMany(Task, { foreignKey: 'tenant_id', as: 'tasks', onDelete: 'CASCADE' });
  Task.belongsTo(Tenant, { foreignKey: 'tenant_id', as: 'tenant' });

  Tenant.hasMany(Document, { foreignKey: 'tenant_id', as: 'documents', onDelete: 'CASCADE' });
  Document.belongsTo(Tenant, { foreignKey: 'tenant_id', as: 'tenant' });

  Tenant.hasMany(Appointment, { foreignKey: 'tenant_id', as: 'appointments', onDelete: 'CASCADE' });
  Appointment.belongsTo(Tenant, { foreignKey: 'tenant_id', as: 'tenant' });

  Tenant.hasMany(Invoice, { foreignKey: 'tenant_id', as: 'invoices', onDelete: 'CASCADE' });
  Invoice.belongsTo(Tenant, { foreignKey: 'tenant_id', as: 'tenant' });

  Tenant.hasMany(PaymentPlan, { foreignKey: 'tenant_id', as: 'payment_plans', onDelete: 'CASCADE' });
  PaymentPlan.belongsTo(Tenant, { foreignKey: 'tenant_id', as: 'tenant' });

  Tenant.hasMany(AuditLog, { foreignKey: 'tenant_id', as: 'audit_logs', onDelete: 'SET NULL' });
  AuditLog.belongsTo(Tenant, { foreignKey: 'tenant_id', as: 'tenant' });

  // Client associations
  Client.hasMany(Matter, { foreignKey: 'client_id', as: 'matters', onDelete: 'SET NULL' });
  Matter.belongsTo(Client, { foreignKey: 'client_id', as: 'client' });

  Client.hasMany(Document, { foreignKey: 'client_id', as: 'documents', onDelete: 'SET NULL' });
  Document.belongsTo(Client, { foreignKey: 'client_id', as: 'client' });

  Client.hasMany(Appointment, { foreignKey: 'client_id', as: 'appointments', onDelete: 'SET NULL' });
  Appointment.belongsTo(Client, { foreignKey: 'client_id', as: 'client' });

  Client.hasMany(Invoice, { foreignKey: 'client_id', as: 'invoices', onDelete: 'CASCADE' });
  Invoice.belongsTo(Client, { foreignKey: 'client_id', as: 'client' });

  Client.hasMany(PaymentPlan, { foreignKey: 'client_id', as: 'payment_plans', onDelete: 'CASCADE' });
  PaymentPlan.belongsTo(Client, { foreignKey: 'client_id', as: 'client' });

  Client.hasMany(MessageThread, { foreignKey: 'client_id', as: 'message_threads', onDelete: 'CASCADE' });
  MessageThread.belongsTo(Client, { foreignKey: 'client_id', as: 'client' });

  Client.hasMany(PaymentReminder, { foreignKey: 'client_id', as: 'payment_reminders', onDelete: 'CASCADE' });
  PaymentReminder.belongsTo(Client, { foreignKey: 'client_id', as: 'client' });

  Client.hasMany(IntakeResponse, { foreignKey: 'client_id', as: 'intake_responses', onDelete: 'SET NULL' });
  IntakeResponse.belongsTo(Client, { foreignKey: 'client_id', as: 'client' });

  // Lead associations
  Lead.hasMany(Appointment, { foreignKey: 'lead_id', as: 'appointments', onDelete: 'SET NULL' });
  Appointment.belongsTo(Lead, { foreignKey: 'lead_id', as: 'lead' });

  // Matter associations
  Matter.hasMany(Task, { foreignKey: 'matter_id', as: 'tasks', onDelete: 'CASCADE' });
  Task.belongsTo(Matter, { foreignKey: 'matter_id', as: 'matter' });

  Matter.hasMany(Document, { foreignKey: 'matter_id', as: 'documents', onDelete: 'CASCADE' });
  Document.belongsTo(Matter, { foreignKey: 'matter_id', as: 'matter' });

  Matter.hasMany(Appointment, { foreignKey: 'matter_id', as: 'appointments', onDelete: 'CASCADE' });
  Appointment.belongsTo(Matter, { foreignKey: 'matter_id', as: 'matter' });

  Matter.hasMany(Invoice, { foreignKey: 'matter_id', as: 'invoices', onDelete: 'SET NULL' });
  Invoice.belongsTo(Matter, { foreignKey: 'matter_id', as: 'matter' });

  Matter.hasMany(PaymentPlan, { foreignKey: 'matter_id', as: 'payment_plans', onDelete: 'SET NULL' });
  PaymentPlan.belongsTo(Matter, { foreignKey: 'matter_id', as: 'matter' });

  Matter.hasMany(CaseAssignment, { foreignKey: 'matter_id', as: 'assignments', onDelete: 'CASCADE' });
  CaseAssignment.belongsTo(Matter, { foreignKey: 'matter_id', as: 'matter' });

  Matter.hasOne(InjuryCaseDetail, { foreignKey: 'matter_id', as: 'injury_details', onDelete: 'CASCADE' });
  InjuryCaseDetail.belongsTo(Matter, { foreignKey: 'matter_id', as: 'matter' });

  Matter.hasMany(IntakeResponse, { foreignKey: 'matter_id', as: 'intake_responses', onDelete: 'CASCADE' });
  IntakeResponse.belongsTo(Matter, { foreignKey: 'matter_id', as: 'matter' });

  Matter.hasMany(MessageThread, { foreignKey: 'matter_id', as: 'message_threads', onDelete: 'CASCADE' });
  MessageThread.belongsTo(Matter, { foreignKey: 'matter_id', as: 'matter' });

  // Employee associations
  Employee.hasMany(CaseAssignment, { foreignKey: 'employee_id', as: 'assignments', onDelete: 'CASCADE' });
  CaseAssignment.belongsTo(Employee, { foreignKey: 'employee_id', as: 'employee' });

  Employee.hasMany(Task, { foreignKey: 'assigned_employee_id', as: 'assigned_tasks', onDelete: 'SET NULL' });
  Task.belongsTo(Employee, { foreignKey: 'assigned_employee_id', as: 'assigned_employee' });

  Profile.hasMany(Task, { foreignKey: 'assigned_to_user_id', as: 'user_tasks', onDelete: 'SET NULL' });
  Task.belongsTo(Profile, { foreignKey: 'assigned_to_user_id', as: 'assigned_profile' });

  // Billing / Invoice / Payments
  PaymentPlan.hasMany(Invoice, { foreignKey: 'payment_plan_id', as: 'invoices', onDelete: 'SET NULL' });
  Invoice.belongsTo(PaymentPlan, { foreignKey: 'payment_plan_id', as: 'payment_plan' });

  PaymentPlan.hasMany(Payment, { foreignKey: 'payment_plan_id', as: 'payments', onDelete: 'SET NULL' });
  Payment.belongsTo(PaymentPlan, { foreignKey: 'payment_plan_id', as: 'payment_plan' });

  Invoice.hasMany(Payment, { foreignKey: 'invoice_id', as: 'payments', onDelete: 'CASCADE' });
  Payment.belongsTo(Invoice, { foreignKey: 'invoice_id', as: 'invoice' });

  Appointment.belongsTo(Payment, { foreignKey: 'payment_id', as: 'payment' });
  Appointment.belongsTo(Invoice, { foreignKey: 'invoice_id', as: 'invoice' });

  Invoice.hasMany(PaymentReminder, { foreignKey: 'invoice_id', as: 'reminders', onDelete: 'CASCADE' });
  PaymentReminder.belongsTo(Invoice, { foreignKey: 'invoice_id', as: 'invoice' });

  // Messages & Threads
  MessageThread.hasMany(Message, { foreignKey: 'thread_id', as: 'messages', onDelete: 'CASCADE' });
  Message.belongsTo(MessageThread, { foreignKey: 'thread_id', as: 'thread' });

  // Practice Configuration
  Tenant.hasMany(PracticeArea, { foreignKey: 'tenant_id', as: 'practice_areas', onDelete: 'CASCADE' });
  PracticeArea.belongsTo(Tenant, { foreignKey: 'tenant_id', as: 'tenant' });

  PracticeArea.hasMany(MatterType, { foreignKey: 'practice_area_id', as: 'matter_types', onDelete: 'CASCADE' });
  MatterType.belongsTo(PracticeArea, { foreignKey: 'practice_area_id', as: 'practice_area' });

  MatterType.hasMany(StageTemplate, { foreignKey: 'matter_type_id', as: 'stages', onDelete: 'CASCADE' });
  StageTemplate.belongsTo(MatterType, { foreignKey: 'matter_type_id', as: 'matter_type' });

  MatterType.hasMany(Matter, { foreignKey: 'matter_type_id', as: 'matters', onDelete: 'SET NULL' });
  Matter.belongsTo(MatterType, { foreignKey: 'matter_type_id', as: 'matter_type' });

  return models;
}

/**
 * Resolves a database name from a tenant identifier (slug or ID).
 */
export function resolveDatabaseName(tenantKey) {
  const defaultDb = process.env.DB_NAME || DB_NAME;

  // On shared hosting / single-database deployments (default), always keep all tenants scoped by tenant_id inside DB_NAME
  if (process.env.MULTI_TENANT_DB !== 'true') {
    return defaultDb;
  }

  if (!tenantKey) return defaultDb;

  const key = String(tenantKey).trim().toLowerCase();
  if (
    key === 'default' ||
    key === 'serawit' ||
    key === 'serawitlaw' ||
    key === 'serawitlawbackend' ||
    key === 'serawitlaw_db' ||
    key === String(defaultDb).toLowerCase() ||
    key === '00000000-0000-0000-0000-000000000001'
  ) {
    return defaultDb;
  }

  // If already prefixed with lawfirm_
  if (key.startsWith('lawfirm_')) {
    return key.replace(/[^a-z0-9_]/g, '_');
  }

  // Sanitized slug
  const cleanSlug = key.replace(/[^a-z0-9_]/g, '_');
  return `lawfirm_${cleanSlug}`;
}

/**
 * Returns or initializes a tenant-specific Sequelize database connection & models.
 */
export async function getTenantDb(tenantKey, defaultModels) {
  const dbName = resolveDatabaseName(tenantKey);

  if (tenantPool.has(dbName)) {
    return tenantPool.get(dbName);
  }

  // Create isolated Sequelize instance for this tenant DB
  const tenantSequelize = new Sequelize(dbName, DB_USER, DB_PASSWORD, {
    host: DB_HOST,
    port: Number(DB_PORT),
    dialect: 'mysql',
    logging: DB_LOGGING === 'true' ? console.log : false,
    pool: {
      max: 10,
      min: 0,
      acquire: 30000,
      idle: 10000,
    },
    define: {
      timestamps: false,
      underscored: true,
      freezeTableName: true,
    },
  });

  const models = buildTenantModels(tenantSequelize, defaultModels);
  const entry = { sequelize: tenantSequelize, models, dbName };
  tenantPool.set(dbName, entry);

  console.log(`[TenantDb] Initialized pool connection for database: "${dbName}"`);
  return entry;
}

export default {
  getTenantDb,
  resolveDatabaseName,
  buildTenantModels,
  MODEL_NAMES,
};

