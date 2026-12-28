/**
 * Supabase Enums mapped for MySQL Sequelize validation
 */

export const AppointmentStatus = [
  'REQUESTED',
  'ACCEPTED_PENDING_PAYMENT',
  'CONFIRMED',
  'BOOKED',
  'RESCHEDULE_PROPOSED',
  'COMPLETED',
  'CANCELLED',
  'NO_SHOW',
];

export const ConsultationType = ['VIDEO', 'IN_PERSON', 'PHONE'];

export const ConsultationPaymentStatus = ['UNPAID', 'PENDING', 'PAID', 'REFUNDED'];

export const AppointmentType = ['CONSULT', 'FOLLOW_UP', 'DOC_REVIEW'];

export const AssignmentRole = [
  'ATTORNEY',
  'PARALEGAL',
  'CASE_MANAGER',
  'INTAKE_SPECIALIST',
  'BILLING_STAFF',
];

export const CaseType = [
  'GREEN_CARD',
  'CITIZENSHIP',
  'TPS',
  'FAMILY_PETITION',
  'ASYLUM',
  'OTHER_IMMIGRATION',
  'PERSONAL_INJURY',
  'DIVORCE',
  'CHILD_CUSTODY',
  'CHILD_SUPPORT',
  'ADOPTION',
  'FAMILY_LAW',
  'CRIMINAL_DEFENSE',
  'BUSINESS_CORPORATE',
  'REAL_ESTATE',
  'ESTATE_PLANNING',
  'EMPLOYMENT_LAW',
  'GENERAL_LEGAL',
  'NOT_SURE',
];

export const DocumentStatus = ['PENDING', 'APPROVED', 'NEEDS_REVISION', 'REQUESTED'];

export const DocumentType = [
  'PASSPORT',
  'BIRTH_CERTIFICATE',
  'MARRIAGE_CERTIFICATE',
  'DIVORCE_DECREE',
  'NATIONAL_ID',
  'VISA_PAGE',
  'I94',
  'IMMIGRATION_NOTICE',
  'EMPLOYMENT_RECORDS',
  'FINANCIAL_DOCUMENTS',
  'MEDICAL_RECORDS',
  'POLICE_REPORTS',
  'EVIDENCE_SUPPORTING',
  'PHOTOS',
  'AFFIDAVITS',
  'COURT_DOCUMENTS',
  'OTHER',
];

export const EmployeeRole = [
  'ATTORNEY',
  'PARALEGAL',
  'INTAKE_SPECIALIST',
  'CASE_MANAGER',
  'BILLING_STAFF',
  'ADMIN',
];

export const InjuryCategory = [
  'AUTO_ACCIDENT',
  'MEDICAL_MALPRACTICE',
  'WORK_INJURY',
  'OTHER_INJURY',
];

export const InvoiceStatus = ['DUE', 'PAID', 'OVERDUE', 'VOID'];

export const LeadStatus = [
  'NEW',
  'CONTACTED',
  'CONSULT_SCHEDULED',
  'RETAINED',
  'CLOSED',
];

export const MatterStage = [
  'INTAKE',
  'CONSULT_DONE',
  'RETAINED',
  'DOCS_PENDING',
  'DOCS_COMPLETE',
  'PREP',
  'REVIEW',
  'FILED',
  'DECISION',
  'CLOSED',
];

export const PaymentStatus = ['SUCCESS', 'FAILED', 'REFUNDED'];

export const SenderType = ['CLIENT', 'STAFF'];

export const TaskPriority = ['LOW', 'MED', 'HIGH'];

export const TaskStatus = ['OPEN', 'DONE', 'OVERDUE'];

export const UserRole = [
  'SUPER_ADMIN',
  'FIRM_ADMIN',
  'ATTORNEY',
  'PARALEGAL',
  'CASE_MANAGER',
  'INTAKE_SPECIALIST',
  'BILLING_STAFF',
  'STAFF',
];
