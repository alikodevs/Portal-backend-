import { DataTypes, Sequelize } from 'sequelize';
import { AsyncLocalStorage } from 'async_hooks';
import sequelize from '../config/database.js';

import Tenant from './Tenant.js';
import Profile from './Profile.js';
import Client from './Client.js';
import Lead from './Lead.js';
import Matter from './Matter.js';
import Employee from './Employee.js';
import CaseAssignment from './CaseAssignment.js';
import Task from './Task.js';
import Document from './Document.js';
import Appointment from './Appointment.js';
import Invoice from './Invoice.js';
import PaymentPlan from './PaymentPlan.js';
import Payment from './Payment.js';
import PaymentReminder from './PaymentReminder.js';
import MessageThread from './MessageThread.js';
import Message from './Message.js';
import InjuryCaseDetail from './InjuryCaseDetail.js';
import IntakeResponse from './IntakeResponse.js';
import USCISForm from './USCISForm.js';
import AuditLog from './AuditLog.js';
import PracticeArea from './PracticeArea.js';
import MatterType from './MatterType.js';
import StageTemplate from './StageTemplate.js';
import Notification from './Notification.js';
import PasswordResetCode from './PasswordResetCode.js';
import CustomRole from './CustomRole.js';
import PlatformAdminUser from './PlatformAdminUser.js';
import PlatformFirm from './PlatformFirm.js';
import PlatformFirmUser from './PlatformFirmUser.js';
import PlatformPlan from './PlatformPlan.js';
import PlatformSubscription from './PlatformSubscription.js';
import PlatformInvoice from './PlatformInvoice.js';
import PlatformLead from './PlatformLead.js';
import PlatformLeadNote from './PlatformLeadNote.js';
import PlatformTicket from './PlatformTicket.js';
import PlatformTicketMessage from './PlatformTicketMessage.js';
import PlatformContentEntry from './PlatformContentEntry.js';
import PlatformContentRelease from './PlatformContentRelease.js';
import PlatformSetting from './PlatformSetting.js';
import PlatformAuditLog from './PlatformAuditLog.js';
import PlatformStripeEvent from './PlatformStripeEvent.js';
import * as Enums from './enums.js';

/* ========================================================
   ASSOCIATIONS / RELATIONSHIPS (Supabase Schema Mappings)
   ======================================================== */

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

// Platform SaaS Control Plane Associations
PlatformFirm.hasMany(PlatformFirmUser, { foreignKey: 'firmId', as: 'users', onDelete: 'CASCADE' });
PlatformFirmUser.belongsTo(PlatformFirm, { foreignKey: 'firmId', as: 'firm' });

PlatformFirm.hasOne(PlatformSubscription, { foreignKey: 'firmId', as: 'subscription', onDelete: 'CASCADE' });
PlatformSubscription.belongsTo(PlatformFirm, { foreignKey: 'firmId', as: 'firm' });
PlatformPlan.hasMany(PlatformSubscription, { foreignKey: 'planId', as: 'subscriptions' });
PlatformSubscription.belongsTo(PlatformPlan, { foreignKey: 'planId', as: 'plan' });

PlatformFirm.hasMany(PlatformInvoice, { foreignKey: 'firmId', as: 'invoices', onDelete: 'CASCADE' });
PlatformInvoice.belongsTo(PlatformFirm, { foreignKey: 'firmId', as: 'firm' });

PlatformFirm.hasMany(PlatformTicket, { foreignKey: 'firmId', as: 'tickets', onDelete: 'SET NULL' });
PlatformTicket.belongsTo(PlatformFirm, { foreignKey: 'firmId', as: 'firm' });

PlatformAdminUser.hasMany(PlatformLead, { foreignKey: 'ownerId', as: 'ownedLeads', onDelete: 'SET NULL' });
PlatformLead.belongsTo(PlatformAdminUser, { foreignKey: 'ownerId', as: 'owner' });
PlatformFirm.hasMany(PlatformLead, { foreignKey: 'firmId', as: 'leads', onDelete: 'SET NULL' });
PlatformLead.belongsTo(PlatformFirm, { foreignKey: 'firmId', as: 'firm' });

PlatformLead.hasMany(PlatformLeadNote, { foreignKey: 'leadId', as: 'notes', onDelete: 'CASCADE' });
PlatformLeadNote.belongsTo(PlatformLead, { foreignKey: 'leadId', as: 'lead' });
PlatformAdminUser.hasMany(PlatformLeadNote, { foreignKey: 'authorId', as: 'leadNotes', onDelete: 'SET NULL' });
PlatformLeadNote.belongsTo(PlatformAdminUser, { foreignKey: 'authorId', as: 'author' });

PlatformAdminUser.hasMany(PlatformTicket, { foreignKey: 'assigneeId', as: 'assignedTickets', onDelete: 'SET NULL' });
PlatformTicket.belongsTo(PlatformAdminUser, { foreignKey: 'assigneeId', as: 'assignee' });

PlatformTicket.hasMany(PlatformTicketMessage, { foreignKey: 'ticketId', as: 'messages', onDelete: 'CASCADE' });
PlatformTicketMessage.belongsTo(PlatformTicket, { foreignKey: 'ticketId', as: 'ticket' });
PlatformAdminUser.hasMany(PlatformTicketMessage, { foreignKey: 'authorId', as: 'ticketMessages', onDelete: 'SET NULL' });
PlatformTicketMessage.belongsTo(PlatformAdminUser, { foreignKey: 'authorId', as: 'author' });

PlatformAdminUser.hasMany(PlatformAuditLog, { foreignKey: 'actorId', as: 'auditLogs', onDelete: 'SET NULL' });
PlatformAuditLog.belongsTo(PlatformAdminUser, { foreignKey: 'actorId', as: 'actor' });

export async function syncPlatformModels() {
  const models = [
    PlatformAdminUser,
    PlatformFirm,
    PlatformFirmUser,
    PlatformPlan,
    PlatformSubscription,
    PlatformInvoice,
    PlatformLead,
    PlatformLeadNote,
    PlatformTicket,
    PlatformTicketMessage,
    PlatformContentEntry,
    PlatformContentRelease,
    PlatformSetting,
    PlatformAuditLog,
    PlatformStripeEvent,
  ];
  for (const m of models) {
    await m.sync();
  }
  try {
    const qi = sequelize.getQueryInterface();
    const cols = await qi.describeTable('platform_firms');
    if (!cols.portal_synced_at) {
      await qi.addColumn('platform_firms', 'portal_synced_at', { type: DataTypes.DATE, allowNull: true });
    }
    if (!cols.portal_error) {
      await qi.addColumn('platform_firms', 'portal_error', { type: DataTypes.TEXT, allowNull: true });
    }
  } catch (err) {
    console.warn('[PlatformSync] Column migration check:', err?.message);
  }
}

export // Dual-alias compatibility for Supabase PostgREST frontend expectations (client/clients, matter/matters, lead/leads)
const originalToJSON = Sequelize.Model.prototype.toJSON;
Sequelize.Model.prototype.toJSON = function () {
  const values = originalToJSON.call(this);
  if (values && typeof values === 'object') {
    if (values.client && !values.clients) values.clients = values.client;
    if (values.clients && !values.client) values.client = values.clients;
    if (values.matter && !values.matters) values.matters = values.matter;
    if (values.matters && !values.matter) values.matter = values.matters;
    if (values.lead && !values.leads) values.leads = values.lead;
    if (values.leads && !values.lead) values.lead = values.leads;
    if (values.payment_plan && !values.payment_plans) values.payment_plans = values.payment_plan;
    if (values.invoice && !values.invoices) values.invoices = values.invoice;
    if (values.created_at && !values.payment_date) values.payment_date = values.paid_at || values.created_at;
    if (values.scheduled_date && !values.reminder_date) values.reminder_date = values.scheduled_date;
  }
  return values;
};

/**
 * AsyncLocalStorage for transparent per-request multi-database tenant routing
 */
export const tenantStorage = new AsyncLocalStorage();

function createModelProxy(defaultModel, modelName) {
  return new Proxy(defaultModel, {
    get(target, prop, receiver) {
      const store = tenantStorage.getStore();
      const actual = (store && store.models && store.models[modelName]) || target;
      const val = Reflect.get(actual, prop, actual);
      if (typeof val === 'function') {
        return val.bind(actual);
      }
      return val;
    },
    set(target, prop, value, receiver) {
      const store = tenantStorage.getStore();
      const actual = (store && store.models && store.models[modelName]) || target;
      return Reflect.set(actual, prop, value, actual);
    },
    apply(target, thisArg, argList) {
      const store = tenantStorage.getStore();
      const actual = (store && store.models && store.models[modelName]) || target;
      return Reflect.apply(actual, thisArg, argList);
    },
    construct(target, argList, newTarget) {
      const store = tenantStorage.getStore();
      const actual = (store && store.models && store.models[modelName]) || target;
      return Reflect.construct(actual, argList, actual);
    },
  });
}

const TenantProxy = createModelProxy(Tenant, 'Tenant');
const ProfileProxy = createModelProxy(Profile, 'Profile');
const ClientProxy = createModelProxy(Client, 'Client');
const LeadProxy = createModelProxy(Lead, 'Lead');
const MatterProxy = createModelProxy(Matter, 'Matter');
const EmployeeProxy = createModelProxy(Employee, 'Employee');
const CaseAssignmentProxy = createModelProxy(CaseAssignment, 'CaseAssignment');
const TaskProxy = createModelProxy(Task, 'Task');
const DocumentProxy = createModelProxy(Document, 'Document');
const AppointmentProxy = createModelProxy(Appointment, 'Appointment');
const InvoiceProxy = createModelProxy(Invoice, 'Invoice');
const PaymentPlanProxy = createModelProxy(PaymentPlan, 'PaymentPlan');
const PaymentProxy = createModelProxy(Payment, 'Payment');
const PaymentReminderProxy = createModelProxy(PaymentReminder, 'PaymentReminder');
const MessageThreadProxy = createModelProxy(MessageThread, 'MessageThread');
const MessageProxy = createModelProxy(Message, 'Message');
const InjuryCaseDetailProxy = createModelProxy(InjuryCaseDetail, 'InjuryCaseDetail');
const IntakeResponseProxy = createModelProxy(IntakeResponse, 'IntakeResponse');
const USCISFormProxy = createModelProxy(USCISForm, 'USCISForm');
const AuditLogProxy = createModelProxy(AuditLog, 'AuditLog');
const PracticeAreaProxy = createModelProxy(PracticeArea, 'PracticeArea');
const MatterTypeProxy = createModelProxy(MatterType, 'MatterType');
const StageTemplateProxy = createModelProxy(StageTemplate, 'StageTemplate');
const NotificationProxy = createModelProxy(Notification, 'Notification');
const PasswordResetCodeProxy = createModelProxy(PasswordResetCode, 'PasswordResetCode');
const CustomRoleProxy = createModelProxy(CustomRole, 'CustomRole');

const sequelizeProxy = new Proxy(sequelize, {
  get(target, prop) {
    const store = tenantStorage.getStore();
    const actual = (store && store.sequelize) || target;
    const val = Reflect.get(actual, prop, actual);
    return typeof val === 'function' ? val.bind(actual) : val;
  },
});

export const rawDefaultModels = {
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
  USCISForm,
  AuditLog,
  PracticeArea,
  MatterType,
  StageTemplate,
  Notification,
  PasswordResetCode,
  CustomRole,
  Enums,
};

const db = {
  sequelize: sequelizeProxy,
  Sequelize,
  Tenant: TenantProxy,
  Profile: ProfileProxy,
  Client: ClientProxy,
  Lead: LeadProxy,
  Matter: MatterProxy,
  Employee: EmployeeProxy,
  CaseAssignment: CaseAssignmentProxy,
  Task: TaskProxy,
  Document: DocumentProxy,
  Appointment: AppointmentProxy,
  Invoice: InvoiceProxy,
  PaymentPlan: PaymentPlanProxy,
  Payment: PaymentProxy,
  PaymentReminder: PaymentReminderProxy,
  MessageThread: MessageThreadProxy,
  Message: MessageProxy,
  InjuryCaseDetail: InjuryCaseDetailProxy,
  IntakeResponse: IntakeResponseProxy,
  USCISForm: USCISFormProxy,
  AuditLog: AuditLogProxy,
  PracticeArea: PracticeAreaProxy,
  MatterType: MatterTypeProxy,
  StageTemplate: StageTemplateProxy,
  Notification: NotificationProxy,
  PasswordResetCode: PasswordResetCodeProxy,
  CustomRole: CustomRoleProxy,
  Enums,
  tenantStorage,
  rawDefaultModels,
};

export {
  sequelizeProxy as sequelize,
  Sequelize,
  TenantProxy as Tenant,
  ProfileProxy as Profile,
  ClientProxy as Client,
  LeadProxy as Lead,
  MatterProxy as Matter,
  EmployeeProxy as Employee,
  CaseAssignmentProxy as CaseAssignment,
  TaskProxy as Task,
  DocumentProxy as Document,
  AppointmentProxy as Appointment,
  InvoiceProxy as Invoice,
  PaymentPlanProxy as PaymentPlan,
  PaymentProxy as Payment,
  PaymentReminderProxy as PaymentReminder,
  MessageThreadProxy as MessageThread,
  MessageProxy as Message,
  InjuryCaseDetailProxy as InjuryCaseDetail,
  IntakeResponseProxy as IntakeResponse,
  USCISFormProxy as USCISForm,
  AuditLogProxy as AuditLog,
  PracticeAreaProxy as PracticeArea,
  MatterTypeProxy as MatterType,
  StageTemplateProxy as StageTemplate,
  NotificationProxy as Notification,
  PasswordResetCodeProxy as PasswordResetCode,
  CustomRoleProxy as CustomRole,
  PlatformAdminUser,
  PlatformFirm,
  PlatformFirmUser,
  PlatformPlan,
  PlatformSubscription,
  PlatformInvoice,
  PlatformLead,
  PlatformLeadNote,
  PlatformTicket,
  PlatformTicketMessage,
  PlatformContentEntry,
  PlatformContentRelease,
  PlatformSetting,
  PlatformAuditLog,
  PlatformStripeEvent,
  Enums,
};

export default db;
