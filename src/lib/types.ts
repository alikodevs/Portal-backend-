// US Lawyers ERP - Core Types & Enums

// ============ ENUMS ============

export enum CaseType {
  GREEN_CARD = "GREEN_CARD",
  CITIZENSHIP = "CITIZENSHIP",
  TPS = "TPS",
  FAMILY_PETITION = "FAMILY_PETITION",
  ASYLUM = "ASYLUM",
  OTHER_IMMIGRATION = "OTHER_IMMIGRATION",
  PERSONAL_INJURY = "PERSONAL_INJURY",
  DIVORCE = "DIVORCE",
  CHILD_CUSTODY = "CHILD_CUSTODY",
  CHILD_SUPPORT = "CHILD_SUPPORT",
  ADOPTION = "ADOPTION",
  FAMILY_LAW = "FAMILY_LAW",
  CRIMINAL_DEFENSE = "CRIMINAL_DEFENSE",
  BUSINESS_CORPORATE = "BUSINESS_CORPORATE",
  REAL_ESTATE = "REAL_ESTATE",
  ESTATE_PLANNING = "ESTATE_PLANNING",
  EMPLOYMENT_LAW = "EMPLOYMENT_LAW",
  GENERAL_LEGAL = "GENERAL_LEGAL",
  NOT_SURE = "NOT_SURE",
}

export enum DocumentType {
  PASSPORT = "PASSPORT",
  BIRTH_CERTIFICATE = "BIRTH_CERTIFICATE",
  MARRIAGE_CERTIFICATE = "MARRIAGE_CERTIFICATE",
  DIVORCE_DECREE = "DIVORCE_DECREE",
  NATIONAL_ID = "NATIONAL_ID",
  VISA_PAGE = "VISA_PAGE",
  I94 = "I94",
  IMMIGRATION_NOTICE = "IMMIGRATION_NOTICE",
  EMPLOYMENT_RECORDS = "EMPLOYMENT_RECORDS",
  FINANCIAL_DOCUMENTS = "FINANCIAL_DOCUMENTS",
  MEDICAL_RECORDS = "MEDICAL_RECORDS",
  POLICE_REPORTS = "POLICE_REPORTS",
  EVIDENCE_SUPPORTING = "EVIDENCE_SUPPORTING",
  PHOTOS = "PHOTOS",
  AFFIDAVITS = "AFFIDAVITS",
  COURT_DOCUMENTS = "COURT_DOCUMENTS",
  OTHER = "OTHER",
}

export enum DocumentStatus {
  PENDING = "PENDING",
  APPROVED = "APPROVED",
  NEEDS_REVISION = "NEEDS_REVISION",
}

export enum MatterStage {
  INTAKE = "INTAKE",
  CONSULT_DONE = "CONSULT_DONE",
  RETAINED = "RETAINED",
  DOCS_PENDING = "DOCS_PENDING",
  DOCS_COMPLETE = "DOCS_COMPLETE",
  PREP = "PREP",
  REVIEW = "REVIEW",
  FILED = "FILED",
  DECISION = "DECISION",
  CLOSED = "CLOSED",
}

export enum LeadStatus {
  NEW = "NEW",
  CONTACTED = "CONTACTED",
  CONSULT_SCHEDULED = "CONSULT_SCHEDULED",
  RETAINED = "RETAINED",
  CLOSED = "CLOSED",
}

export enum AppointmentType {
  CONSULT = "CONSULT",
  FOLLOW_UP = "FOLLOW_UP",
  DOC_REVIEW = "DOC_REVIEW",
}

export enum AppointmentStatus {
  REQUESTED = "REQUESTED",
  ACCEPTED_PENDING_PAYMENT = "ACCEPTED_PENDING_PAYMENT",
  CONFIRMED = "CONFIRMED",
  BOOKED = "BOOKED",
  RESCHEDULE_PROPOSED = "RESCHEDULE_PROPOSED",
  COMPLETED = "COMPLETED",
  CANCELLED = "CANCELLED",
  NO_SHOW = "NO_SHOW",
}

export enum InvoiceStatus {
  DUE = "DUE",
  PAID = "PAID",
  OVERDUE = "OVERDUE",
  VOID = "VOID",
}

export enum PaymentStatus {
  SUCCESS = "SUCCESS",
  FAILED = "FAILED",
  REFUNDED = "REFUNDED",
}

export enum TaskStatus {
  OPEN = "OPEN",
  DONE = "DONE",
  OVERDUE = "OVERDUE",
}

export enum TaskPriority {
  LOW = "LOW",
  MED = "MED",
  HIGH = "HIGH",
}

export enum UserRole {
  SUPER_ADMIN = "SUPER_ADMIN",
  FIRM_ADMIN = "FIRM_ADMIN",
  ATTORNEY = "ATTORNEY",
  PARALEGAL = "PARALEGAL",
  STAFF = "STAFF",
}

export enum SenderType {
  CLIENT = "CLIENT",
  STAFF = "STAFF",
}

// ============ INTERFACES ============

export interface Tenant {
  id: string;
  name: string;
  subdomain: string;
  logoUrl?: string;
  primaryColor: string;
  secondaryColor: string;
  contactEmail: string;
  phone: string;
  address: string;
  timeZone: string;
  enabledModules: CaseType[];
  createdAt: Date;
}

export interface User {
  id: string;
  tenantId: string | null;
  email: string;
  fullName: string;
  role: UserRole;
  avatarUrl?: string;
  phone?: string;
  createdAt: Date;
}

export interface Client {
  id: string;
  tenantId: string;
  email: string;
  fullName: string;
  phone?: string;
  verifiedEmail: boolean;
  verifiedPhone: boolean;
  createdAt: Date;
}

export interface Lead {
  id: string;
  tenantId: string;
  fullName: string;
  email: string;
  phone?: string;
  source: string;
  caseType: CaseType;
  status: LeadStatus;
  notes?: string;
  createdAt: Date;
}

export interface Matter {
  id: string;
  tenantId: string;
  clientId: string;
  caseType: CaseType;
  title: string;
  stage: MatterStage;
  assignedStaffIds: string[];
  createdAt: Date;
  updatedAt: Date;
}

export interface IntakeResponse {
  id: string;
  tenantId: string;
  matterId: string;
  stepKey: string;
  responses: Record<string, unknown>;
  updatedAt: Date;
}

export interface Document {
  id: string;
  tenantId: string;
  matterId: string;
  clientId?: string;
  uploadedBy: SenderType;
  documentType: DocumentType;
  documentTypeOtherText?: string;
  fileUrl: string;
  fileName: string;
  mimeType: string;
  status: DocumentStatus;
  staffComment?: string;
  createdAt: Date;
}

export interface Appointment {
  id: string;
  tenantId?: string;
  tenant_id?: string;
  clientId?: string;
  client_id?: string;
  leadId?: string;
  lead_id?: string;
  matterId?: string;
  matter_id?: string;
  referenceNumber?: string;
  reference_number?: string;
  consultationFee?: number;
  consultation_fee?: number;
  consultationType?: "VIDEO" | "IN_PERSON" | "PHONE";
  consultation_type?: "VIDEO" | "IN_PERSON" | "PHONE";
  paymentStatus?: "UNPAID" | "PENDING" | "PAID" | "REFUNDED";
  payment_status?: "UNPAID" | "PENDING" | "PAID" | "REFUNDED";
  meetingLink?: string;
  meeting_link?: string;
  appointmentType: AppointmentType;
  appointment_type?: AppointmentType;
  applicationType: CaseType;
  application_type?: CaseType;
  uscisFormCode?: string;
  uscis_form_code?: string;
  dateTime: Date;
  date_time?: Date | string;
  status: AppointmentStatus;
  clientNote?: string;
  client_note?: string;
  rescheduleCount?: number;
  reschedule_count?: number;
  createdAt: Date;
  created_at?: Date | string;
  client?: any;
  lead?: any;
  matter?: any;
  invoice?: any;
  payment?: any;
}

export interface MessageThread {
  id: string;
  tenantId?: string;
  matterId?: string;
  clientId?: string;
  createdAt?: Date | string;
  last_message?: string;
  updated_at?: string | Date;
  unread_count?: number;
}

export interface Message {
  id: string;
  tenantId: string;
  threadId: string;
  senderType: SenderType;
  senderId: string;
  text: string;
  attachmentUrl?: string;
  createdAt: Date;
}

export interface Invoice {
  id: string;
  tenantId: string;
  clientId: string;
  matterId: string;
  amount: number;
  currency: string;
  status: InvoiceStatus;
  lineItems: InvoiceLineItem[];
  dueDate: Date;
  createdAt: Date;
}

export interface InvoiceLineItem {
  description: string;
  amount: number;
}

export interface Payment {
  id: string;
  tenantId: string;
  invoiceId: string;
  provider: string;
  providerPaymentId: string;
  amount: number;
  status: PaymentStatus;
  createdAt: Date;
}

export interface Task {
  id: string;
  tenantId: string;
  matterId: string;
  assignedToUserId: string;
  title: string;
  description?: string;
  dueDate: Date;
  status: TaskStatus;
  priority: TaskPriority;
  createdAt: Date;
}

export interface USCISForm {
  id: string;
  code: string;
  name: string;
  description: string;
  pdfUrl: string;
  instructionsUrl: string;
  filingFeeUrl: string;
  onlineFilingAvailable: boolean;
  relatedCaseTypes: CaseType[];
  createdAt: Date;
}

export interface CaseTypeFormMap {
  id: string;
  tenantId: string;
  caseType: CaseType;
  primaryFormCodes: string[];
  supportingFormCodes: string[];
}

export interface AuditLog {
  id: string;
  tenantId: string;
  actorUserId: string;
  actorRole: UserRole;
  action: string;
  entityType: string;
  entityId: string;
  metadata?: Record<string, unknown>;
  createdAt: Date;
}

// ============ DISPLAY HELPERS ============

export const caseTypeLabels: Record<CaseType, string> = {
  [CaseType.GREEN_CARD]: "Green Card",
  [CaseType.CITIZENSHIP]: "Citizenship",
  [CaseType.TPS]: "TPS (Temporary Protected Status)",
  [CaseType.FAMILY_PETITION]: "Immigration: Family Petition (I-130)",
  [CaseType.ASYLUM]: "Asylum",
  [CaseType.OTHER_IMMIGRATION]: "Other Immigration Application",
  [CaseType.PERSONAL_INJURY]: "Personal Injury",
  [CaseType.DIVORCE]: "Divorce & Separation",
  [CaseType.CHILD_CUSTODY]: "Child Custody & Visitation",
  [CaseType.CHILD_SUPPORT]: "Child & Spousal Support",
  [CaseType.ADOPTION]: "Adoption & Guardianship",
  [CaseType.FAMILY_LAW]: "Family Law (General)",
  [CaseType.CRIMINAL_DEFENSE]: "Criminal Defense",
  [CaseType.BUSINESS_CORPORATE]: "Business & Corporate",
  [CaseType.REAL_ESTATE]: "Real Estate",
  [CaseType.ESTATE_PLANNING]: "Estate Planning & Wills",
  [CaseType.EMPLOYMENT_LAW]: "Employment Law",
  [CaseType.GENERAL_LEGAL]: "General Legal Matter / Other",
  [CaseType.NOT_SURE]: "Not Sure",
};

export const documentTypeLabels: Record<DocumentType, string> = {
  [DocumentType.PASSPORT]: "Passport",
  [DocumentType.BIRTH_CERTIFICATE]: "Birth Certificate",
  [DocumentType.MARRIAGE_CERTIFICATE]: "Marriage Certificate",
  [DocumentType.DIVORCE_DECREE]: "Divorce Decree",
  [DocumentType.NATIONAL_ID]: "National ID",
  [DocumentType.VISA_PAGE]: "Visa Page",
  [DocumentType.I94]: "I-94",
  [DocumentType.IMMIGRATION_NOTICE]: "Immigration Approval Notice",
  [DocumentType.EMPLOYMENT_RECORDS]: "Employment Records",
  [DocumentType.FINANCIAL_DOCUMENTS]: "Financial Documents",
  [DocumentType.MEDICAL_RECORDS]: "Medical Records",
  [DocumentType.POLICE_REPORTS]: "Police Reports",
  [DocumentType.EVIDENCE_SUPPORTING]: "Evidence / Supporting Documents",
  [DocumentType.PHOTOS]: "Photos",
  [DocumentType.AFFIDAVITS]: "Affidavits",
  [DocumentType.COURT_DOCUMENTS]: "Court Documents",
  [DocumentType.OTHER]: "Other",
};

export const matterStageLabels: Record<MatterStage, string> = {
  [MatterStage.INTAKE]: "Intake",
  [MatterStage.CONSULT_DONE]: "Consultation Complete",
  [MatterStage.RETAINED]: "Retained",
  [MatterStage.DOCS_PENDING]: "Documents Pending",
  [MatterStage.DOCS_COMPLETE]: "Documents Complete",
  [MatterStage.PREP]: "Preparation",
  [MatterStage.REVIEW]: "Under Review",
  [MatterStage.FILED]: "Filed",
  [MatterStage.DECISION]: "Decision",
  [MatterStage.CLOSED]: "Closed",
};

export const leadStatusLabels: Record<LeadStatus, string> = {
  [LeadStatus.NEW]: "New",
  [LeadStatus.CONTACTED]: "Contacted",
  [LeadStatus.CONSULT_SCHEDULED]: "Consultation Scheduled",
  [LeadStatus.RETAINED]: "Retained",
  [LeadStatus.CLOSED]: "Closed",
};

export const appointmentTypeLabels: Record<AppointmentType, string> = {
  [AppointmentType.CONSULT]: "Consultation",
  [AppointmentType.FOLLOW_UP]: "Follow-up",
  [AppointmentType.DOC_REVIEW]: "Document Review",
};

export const appointmentStatusLabels: Record<AppointmentStatus, string> = {
  [AppointmentStatus.REQUESTED]: "Requested",
  [AppointmentStatus.ACCEPTED_PENDING_PAYMENT]: "Awaiting Payment",
  [AppointmentStatus.CONFIRMED]: "Confirmed",
  [AppointmentStatus.BOOKED]: "Booked",
  [AppointmentStatus.RESCHEDULE_PROPOSED]: "Reschedule Proposed",
  [AppointmentStatus.COMPLETED]: "Completed",
  [AppointmentStatus.CANCELLED]: "Cancelled",
  [AppointmentStatus.NO_SHOW]: "No Show",
};

export const taskPriorityLabels: Record<TaskPriority, string> = {
  [TaskPriority.LOW]: "Low",
  [TaskPriority.MED]: "Medium",
  [TaskPriority.HIGH]: "High",
};

export const userRoleLabels: Record<UserRole, string> = {
  [UserRole.SUPER_ADMIN]: "Super Admin",
  [UserRole.FIRM_ADMIN]: "Firm Admin",
  [UserRole.ATTORNEY]: "Attorney",
  [UserRole.PARALEGAL]: "Paralegal",
  [UserRole.STAFF]: "Staff",
};
