-- CreateEnum
CREATE TYPE "StaffRole" AS ENUM ('SUPER_ADMIN', 'FIRM_ADMIN', 'ATTORNEY', 'PARALEGAL', 'INTAKE_SPECIALIST', 'CASE_MANAGER', 'BILLING_STAFF', 'STAFF');

-- CreateEnum
CREATE TYPE "EmployeeRole" AS ENUM ('ATTORNEY', 'PARALEGAL', 'INTAKE_SPECIALIST', 'CASE_MANAGER', 'BILLING_STAFF', 'ADMIN');

-- CreateTable
CREATE TABLE "tenants" (
    "id" UUID NOT NULL,
    "name" VARCHAR(255) NOT NULL,
    "subdomain" VARCHAR(100),
    "logo_url" TEXT,
    "tagline" VARCHAR(255),
    "branding" JSONB,
    "primary_color" VARCHAR(50) DEFAULT '#1e3a5f',
    "secondary_color" VARCHAR(50) DEFAULT '#d4a853',
    "contact_email" VARCHAR(255),
    "phone" VARCHAR(50),
    "address" TEXT,
    "time_zone" VARCHAR(100) DEFAULT 'America/New_York',
    "enabled_modules" JSONB,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "tenants_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "profiles" (
    "id" UUID NOT NULL,
    "tenant_id" UUID,
    "employee_id" UUID,
    "email" VARCHAR(255) NOT NULL,
    "password_hash" VARCHAR(255),
    "full_name" VARCHAR(255),
    "role" "StaffRole" NOT NULL DEFAULT 'STAFF',
    "permissions" JSONB,
    "email_notifications" BOOLEAN NOT NULL DEFAULT true,
    "avatar_url" TEXT,
    "phone" VARCHAR(50),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "profiles_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "clients" (
    "id" UUID NOT NULL,
    "user_id" UUID,
    "tenant_id" UUID NOT NULL,
    "email" VARCHAR(255) NOT NULL,
    "password_hash" VARCHAR(255),
    "full_name" VARCHAR(255) NOT NULL,
    "phone" VARCHAR(50),
    "address" TEXT,
    "avatar_url" TEXT,
    "trust_balance" DECIMAL(12,2) NOT NULL DEFAULT 0.00,
    "email_notifications" BOOLEAN NOT NULL DEFAULT true,
    "verified_email" BOOLEAN NOT NULL DEFAULT false,
    "verified_phone" BOOLEAN NOT NULL DEFAULT false,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "clients_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "employees" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "full_name" VARCHAR(255) NOT NULL,
    "email" VARCHAR(255) NOT NULL,
    "phone" VARCHAR(50),
    "role" "EmployeeRole" NOT NULL,
    "permissions" JSONB,
    "department" VARCHAR(100),
    "status" VARCHAR(50) NOT NULL DEFAULT 'ACTIVE',
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "employees_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "custom_roles" (
    "key" TEXT,
    "description" TEXT,
    "color" TEXT,
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "name" VARCHAR(100) NOT NULL,
    "permissions" JSONB NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "custom_roles_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "password_reset_codes" (
    "account_type" TEXT,
    "id" UUID NOT NULL,
    "tenant_id" UUID,
    "email" VARCHAR(255) NOT NULL,
    "code" VARCHAR(32) NOT NULL,
    "expires_at" TIMESTAMP(3) NOT NULL,
    "used" BOOLEAN NOT NULL DEFAULT false,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "password_reset_codes_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "audit_logs" (
    "id" UUID NOT NULL,
    "tenant_id" UUID,
    "actor_user_id" UUID,
    "actor_role" "StaffRole",
    "action" VARCHAR(100) NOT NULL,
    "entity_type" VARCHAR(100) NOT NULL,
    "entity_id" VARCHAR(255),
    "metadata" JSONB,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "audit_logs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "user_outbox_events" (
    "id" UUID NOT NULL,
    "event_type" VARCHAR(100) NOT NULL,
    "tenant_id" UUID,
    "payload" JSONB NOT NULL,
    "published" BOOLEAN NOT NULL DEFAULT false,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "user_outbox_events_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "user_processed_events" (
    "event_id" VARCHAR(255) NOT NULL,
    "processed_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "user_processed_events_pkey" PRIMARY KEY ("event_id")
);

-- CreateIndex
CREATE UNIQUE INDEX "tenants_subdomain_key" ON "tenants"("subdomain");

-- CreateIndex
CREATE INDEX "profiles_tenant_id_email_idx" ON "profiles"("tenant_id", "email");

-- CreateIndex
CREATE INDEX "clients_tenant_id_email_idx" ON "clients"("tenant_id", "email");

-- CreateIndex
CREATE INDEX "employees_tenant_id_email_idx" ON "employees"("tenant_id", "email");

-- CreateIndex
CREATE INDEX "custom_roles_tenant_id_idx" ON "custom_roles"("tenant_id");

-- CreateIndex
CREATE INDEX "password_reset_codes_email_code_idx" ON "password_reset_codes"("email", "code");

-- CreateIndex
CREATE INDEX "audit_logs_tenant_id_created_at_idx" ON "audit_logs"("tenant_id", "created_at");

-- CreateIndex
CREATE INDEX "user_outbox_events_published_created_at_idx" ON "user_outbox_events"("published", "created_at");

-- AddForeignKey
ALTER TABLE "profiles" ADD CONSTRAINT "profiles_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "clients" ADD CONSTRAINT "clients_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "employees" ADD CONSTRAINT "employees_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "custom_roles" ADD CONSTRAINT "custom_roles_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "audit_logs" ADD CONSTRAINT "audit_logs_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- CreateEnum
CREATE TYPE "LeadCaseType" AS ENUM ('GREEN_CARD', 'CITIZENSHIP', 'TPS', 'FAMILY_PETITION', 'ASYLUM', 'OTHER_IMMIGRATION', 'PERSONAL_INJURY', 'DIVORCE', 'CHILD_CUSTODY', 'CHILD_SUPPORT', 'ADOPTION', 'FAMILY_LAW', 'CRIMINAL_DEFENSE', 'BUSINESS_CORPORATE', 'REAL_ESTATE', 'ESTATE_PLANNING', 'EMPLOYMENT_LAW', 'GENERAL_LEGAL', 'NOT_SURE');

-- CreateEnum
CREATE TYPE "LeadStatus" AS ENUM ('NEW', 'CONTACTED', 'CONSULT_SCHEDULED', 'RETAINED', 'CLOSED');

-- CreateEnum
CREATE TYPE "TaskPriority" AS ENUM ('LOW', 'MED', 'HIGH');

-- CreateEnum
CREATE TYPE "TaskStatus" AS ENUM ('OPEN', 'DONE', 'OVERDUE');

-- CreateEnum
CREATE TYPE "DocumentStatus" AS ENUM ('PENDING', 'APPROVED', 'NEEDS_REVISION', 'REQUESTED');

-- CreateEnum
CREATE TYPE "UploadedBy" AS ENUM ('CLIENT', 'STAFF');

-- CreateEnum
CREATE TYPE "AppointmentType" AS ENUM ('CONSULT', 'FOLLOW_UP', 'DOC_REVIEW');

-- CreateEnum
CREATE TYPE "AppointmentStatus" AS ENUM ('REQUESTED', 'ACCEPTED_PENDING_PAYMENT', 'CONFIRMED', 'RESCHEDULE_PROPOSED', 'BOOKED', 'CANCELLED', 'COMPLETED', 'NO_SHOW');

-- CreateEnum
CREATE TYPE "InjuryCategory" AS ENUM ('AUTO_ACCIDENT', 'MEDICAL_MALPRACTICE', 'WORK_INJURY', 'OTHER_INJURY');

-- CreateTable
CREATE TABLE "leads" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "full_name" VARCHAR(255) NOT NULL,
    "email" VARCHAR(255) NOT NULL,
    "phone" VARCHAR(50),
    "source" VARCHAR(100),
    "case_type" "LeadCaseType" NOT NULL DEFAULT 'NOT_SURE',
    "status" "LeadStatus" NOT NULL DEFAULT 'NEW',
    "notes" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "leads_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "practice_areas" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "key" VARCHAR(64) NOT NULL,
    "name" VARCHAR(120) NOT NULL,
    "icon" VARCHAR(64) NOT NULL DEFAULT 'Scale',
    "enabled" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "practice_areas_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "matter_types" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "practice_area_id" UUID NOT NULL,
    "key" VARCHAR(80) NOT NULL,
    "name" VARCHAR(120) NOT NULL,
    "number_prefix" VARCHAR(20) NOT NULL DEFAULT 'MAT',
    "default_fee_model" VARCHAR(30) NOT NULL DEFAULT 'flat',
    "enabled" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "matter_types_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "stage_templates" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "matter_type_id" UUID NOT NULL,
    "sort_order" INTEGER NOT NULL DEFAULT 0,
    "key" VARCHAR(80) NOT NULL,
    "name" VARCHAR(120) NOT NULL,
    "client_name" VARCHAR(120) NOT NULL,
    "client_explainer" TEXT,
    "sla_days" INTEGER,
    "color_dot" VARCHAR(32),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "stage_templates_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "matters" (
    "reference_number" TEXT,
    "fee_model" TEXT,
    "total_fee" DECIMAL(12,2),
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "client_id" UUID,
    "matter_type_id" UUID,
    "title" VARCHAR(255) NOT NULL,
    "case_type" VARCHAR(100) NOT NULL,
    "stage" VARCHAR(100) NOT NULL DEFAULT 'INTAKE',
    "current_stage_key" VARCHAR(100),
    "filing_number" VARCHAR(255),
    "assigned_staff_ids" JSONB,
    "metadata" JSONB,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "matters_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "case_assignments" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "matter_id" UUID NOT NULL,
    "employee_id" UUID NOT NULL,
    "assignment_role" VARCHAR(50) NOT NULL,
    "status" VARCHAR(50) NOT NULL DEFAULT 'ACTIVE',
    "assigned_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "assigned_by" UUID,

    CONSTRAINT "case_assignments_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "tasks" (
    "client_visible" BOOLEAN NOT NULL DEFAULT false,
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "matter_id" UUID,
    "assigned_to_user_id" UUID,
    "assigned_employee_id" UUID,
    "title" VARCHAR(255) NOT NULL,
    "description" TEXT,
    "priority" "TaskPriority" NOT NULL DEFAULT 'MED',
    "status" "TaskStatus" NOT NULL DEFAULT 'OPEN',
    "due_date" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "tasks_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "documents" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "matter_id" UUID,
    "client_id" UUID,
    "file_name" VARCHAR(255) NOT NULL,
    "file_url" TEXT NOT NULL,
    "mime_type" VARCHAR(100),
    "document_type" VARCHAR(64) NOT NULL,
    "document_type_other_text" VARCHAR(255),
    "status" "DocumentStatus" NOT NULL DEFAULT 'PENDING',
    "staff_comment" TEXT,
    "uploaded_by" "UploadedBy" NOT NULL DEFAULT 'CLIENT',
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "documents_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "appointments" (
    "booking_intent_id" TEXT,
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "client_id" UUID,
    "matter_id" UUID,
    "lead_id" UUID,
    "invoice_id" UUID,
    "payment_id" UUID,
    "application_type" "LeadCaseType" NOT NULL,
    "appointment_type" "AppointmentType" NOT NULL,
    "date_time" TIMESTAMP(3) NOT NULL,
    "reference_number" TEXT,
    "consultation_type" TEXT NOT NULL DEFAULT 'VIDEO',
    "consultation_fee" DECIMAL(10,2) NOT NULL DEFAULT 0,
    "payment_status" TEXT NOT NULL DEFAULT 'UNPAID',
    "meeting_link" TEXT,
    "booking_details" JSONB,
    "proposed_date_time" TIMESTAMP(3),
    "proposed_by" TEXT,
    "reschedule_count" INTEGER NOT NULL DEFAULT 0,
    "reminder_sent_at" TIMESTAMP(3),
    "status" "AppointmentStatus" NOT NULL DEFAULT 'BOOKED',
    "client_note" TEXT,
    "uscis_form_code" VARCHAR(50),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "appointments_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "injury_case_details" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "matter_id" UUID NOT NULL,
    "injury_category" "InjuryCategory" NOT NULL,
    "accident_date" DATE,
    "location" VARCHAR(255),
    "insurance_company" VARCHAR(255),
    "employer_name" VARCHAR(255),
    "medical_provider" VARCHAR(255),
    "injury_summary" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "injury_case_details_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "intake_responses" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "matter_id" UUID,
    "client_id" UUID,
    "step_key" VARCHAR(100) NOT NULL,
    "responses" JSONB,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "intake_responses_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "uscis_forms" (
    "id" UUID NOT NULL,
    "code" VARCHAR(50) NOT NULL,
    "name" VARCHAR(255) NOT NULL,
    "fee" VARCHAR(50) DEFAULT '$0',
    "edition_date" VARCHAR(100) DEFAULT 'Ed. 2025',
    "last_checked_at" TIMESTAMP(3),
    "description" TEXT,
    "instructions_url" TEXT,
    "pdf_url" TEXT,
    "filing_fee_url" TEXT,
    "online_filing_available" BOOLEAN NOT NULL DEFAULT false,
    "related_case_types" JSONB,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "uscis_forms_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "practice_outbox_events" (
    "id" UUID NOT NULL,
    "event_type" VARCHAR(100) NOT NULL,
    "tenant_id" UUID,
    "payload" JSONB NOT NULL,
    "published" BOOLEAN NOT NULL DEFAULT false,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "practice_outbox_events_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "practice_processed_events" (
    "event_id" UUID NOT NULL,
    "processed_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "practice_processed_events_pkey" PRIMARY KEY ("event_id")
);

-- CreateIndex
CREATE INDEX "leads_tenant_id_status_idx" ON "leads"("tenant_id", "status");

-- CreateIndex
CREATE INDEX "practice_areas_tenant_id_idx" ON "practice_areas"("tenant_id");

-- CreateIndex
CREATE INDEX "matter_types_tenant_id_idx" ON "matter_types"("tenant_id");

-- CreateIndex
CREATE INDEX "stage_templates_tenant_id_matter_type_id_idx" ON "stage_templates"("tenant_id", "matter_type_id");

-- CreateIndex
CREATE INDEX "matters_tenant_id_client_id_idx" ON "matters"("tenant_id", "client_id");

-- CreateIndex
CREATE INDEX "case_assignments_tenant_id_matter_id_idx" ON "case_assignments"("tenant_id", "matter_id");

-- CreateIndex
CREATE INDEX "tasks_tenant_id_matter_id_idx" ON "tasks"("tenant_id", "matter_id");

-- CreateIndex
CREATE INDEX "documents_tenant_id_matter_id_idx" ON "documents"("tenant_id", "matter_id");

-- CreateIndex
CREATE UNIQUE INDEX "appointments_booking_intent_id_key" ON "appointments"("booking_intent_id");

-- CreateIndex
CREATE UNIQUE INDEX "appointments_reference_number_key" ON "appointments"("reference_number");

-- CreateIndex
CREATE INDEX "appointments_tenant_id_date_time_idx" ON "appointments"("tenant_id", "date_time");

-- CreateIndex
CREATE UNIQUE INDEX "injury_case_details_matter_id_key" ON "injury_case_details"("matter_id");

-- CreateIndex
CREATE INDEX "intake_responses_tenant_id_matter_id_idx" ON "intake_responses"("tenant_id", "matter_id");

-- CreateIndex
CREATE UNIQUE INDEX "uscis_forms_code_key" ON "uscis_forms"("code");

-- CreateIndex
CREATE INDEX "practice_outbox_events_published_created_at_idx" ON "practice_outbox_events"("published", "created_at");

-- AddForeignKey
ALTER TABLE "matter_types" ADD CONSTRAINT "matter_types_practice_area_id_fkey" FOREIGN KEY ("practice_area_id") REFERENCES "practice_areas"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "stage_templates" ADD CONSTRAINT "stage_templates_matter_type_id_fkey" FOREIGN KEY ("matter_type_id") REFERENCES "matter_types"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "matters" ADD CONSTRAINT "matters_matter_type_id_fkey" FOREIGN KEY ("matter_type_id") REFERENCES "matter_types"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "case_assignments" ADD CONSTRAINT "case_assignments_matter_id_fkey" FOREIGN KEY ("matter_id") REFERENCES "matters"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "tasks" ADD CONSTRAINT "tasks_matter_id_fkey" FOREIGN KEY ("matter_id") REFERENCES "matters"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "documents" ADD CONSTRAINT "documents_matter_id_fkey" FOREIGN KEY ("matter_id") REFERENCES "matters"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "appointments" ADD CONSTRAINT "appointments_matter_id_fkey" FOREIGN KEY ("matter_id") REFERENCES "matters"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "appointments" ADD CONSTRAINT "appointments_lead_id_fkey" FOREIGN KEY ("lead_id") REFERENCES "leads"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "injury_case_details" ADD CONSTRAINT "injury_case_details_matter_id_fkey" FOREIGN KEY ("matter_id") REFERENCES "matters"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "intake_responses" ADD CONSTRAINT "intake_responses_matter_id_fkey" FOREIGN KEY ("matter_id") REFERENCES "matters"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- CreateEnum
CREATE TYPE "SenderType" AS ENUM ('CLIENT', 'STAFF');

-- CreateEnum
CREATE TYPE "RecipientType" AS ENUM ('CLIENT', 'STAFF');

-- CreateTable
CREATE TABLE "message_threads" (
    "subject" VARCHAR(200),
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "client_id" UUID,
    "matter_id" UUID,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "message_threads_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "messages" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "thread_id" UUID NOT NULL,
    "sender_id" UUID NOT NULL,
    "sender_type" "SenderType" NOT NULL,
    "text" TEXT NOT NULL,
    "attachment_url" TEXT,
    "read_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "messages_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "notifications" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "recipient_type" "RecipientType" NOT NULL DEFAULT 'CLIENT',
    "recipient_id" UUID,
    "type" VARCHAR(64) NOT NULL DEFAULT 'status',
    "title" VARCHAR(255) NOT NULL,
    "description" TEXT,
    "link" TEXT,
    "read_at" TIMESTAMP(3),
    "metadata" JSONB,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "notifications_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "device_tokens" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "user_type" "RecipientType" NOT NULL DEFAULT 'CLIENT',
    "token" VARCHAR(512) NOT NULL,
    "platform" VARCHAR(32) NOT NULL DEFAULT 'web',
    "active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "device_tokens_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "communication_processed_events" (
    "event_id" UUID NOT NULL,
    "processed_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "communication_processed_events_pkey" PRIMARY KEY ("event_id")
);

-- CreateIndex
CREATE INDEX "message_threads_tenant_id_client_id_idx" ON "message_threads"("tenant_id", "client_id");

-- CreateIndex
CREATE INDEX "messages_tenant_id_thread_id_idx" ON "messages"("tenant_id", "thread_id");

-- CreateIndex
CREATE INDEX "notifications_tenant_id_recipient_type_recipient_id_read_at_idx" ON "notifications"("tenant_id", "recipient_type", "recipient_id", "read_at");

-- CreateIndex
CREATE INDEX "device_tokens_tenant_id_user_id_active_idx" ON "device_tokens"("tenant_id", "user_id", "active");

-- CreateIndex
CREATE UNIQUE INDEX "device_tokens_tenant_id_token_key" ON "device_tokens"("tenant_id", "token");

-- AddForeignKey
ALTER TABLE "messages" ADD CONSTRAINT "messages_thread_id_fkey" FOREIGN KEY ("thread_id") REFERENCES "message_threads"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- CreateEnum
CREATE TYPE "InvoiceStatus" AS ENUM ('DUE', 'PAID', 'OVERDUE', 'VOID');

-- CreateEnum
CREATE TYPE "PaymentStatus" AS ENUM ('SUCCESS', 'FAILED', 'REFUNDED');

-- CreateTable
CREATE TABLE "payment_plans" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "client_id" UUID NOT NULL,
    "matter_id" UUID,
    "total_amount" DECIMAL(10,2) NOT NULL,
    "down_payment_amount" DECIMAL(10,2) NOT NULL DEFAULT 0.00,
    "monthly_amount" DECIMAL(10,2) NOT NULL,
    "number_of_months" INTEGER NOT NULL,
    "billing_day_of_month" INTEGER NOT NULL DEFAULT 1,
    "billing_start_date" DATE NOT NULL,
    "end_date" DATE,
    "auto_charge_enabled" BOOLEAN NOT NULL DEFAULT false,
    "late_fee_enabled" BOOLEAN NOT NULL DEFAULT false,
    "late_fee_amount" DECIMAL(10,2),
    "status" VARCHAR(50) NOT NULL DEFAULT 'ACTIVE',
    "reminder_schedule" JSONB,
    "stripe_customer_id" VARCHAR(255),
    "stripe_payment_method_id" VARCHAR(255),
    "notes" TEXT,
    "created_by" UUID,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "payment_plans_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "invoices" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "client_id" UUID,
    "matter_id" UUID,
    "payment_plan_id" UUID,
    "invoice_number" VARCHAR(100),
    "amount" DECIMAL(10,2) NOT NULL,
    "currency" VARCHAR(10) NOT NULL DEFAULT 'USD',
    "status" "InvoiceStatus" NOT NULL DEFAULT 'DUE',
    "due_date" TIMESTAMP(3),
    "paid_at" TIMESTAMP(3),
    "line_items" JSONB,
    "stripe_invoice_id" VARCHAR(255),
    "stripe_checkout_session_id" VARCHAR(255),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "invoices_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "payments" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "invoice_id" UUID NOT NULL,
    "payment_plan_id" UUID,
    "amount" DECIMAL(10,2) NOT NULL,
    "status" "PaymentStatus" NOT NULL DEFAULT 'SUCCESS',
    "provider" VARCHAR(50),
    "provider_payment_id" VARCHAR(255),
    "failure_reason" TEXT,
    "paid_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "payments_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "payment_reminders" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "client_id" UUID NOT NULL,
    "invoice_id" UUID NOT NULL,
    "reminder_type" VARCHAR(50) NOT NULL,
    "scheduled_date" TIMESTAMP(3) NOT NULL,
    "sent_at" TIMESTAMP(3),
    "status" VARCHAR(50) NOT NULL DEFAULT 'PENDING',
    "message_template" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "payment_reminders_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "billing_outbox_events" (
    "id" UUID NOT NULL,
    "event_type" VARCHAR(100) NOT NULL,
    "tenant_id" UUID,
    "payload" JSONB NOT NULL,
    "published" BOOLEAN NOT NULL DEFAULT false,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "billing_outbox_events_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "billing_processed_events" (
    "event_id" VARCHAR(255) NOT NULL,
    "processed_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "billing_processed_events_pkey" PRIMARY KEY ("event_id")
);

-- CreateIndex
CREATE INDEX "payment_plans_tenant_id_client_id_idx" ON "payment_plans"("tenant_id", "client_id");

-- CreateIndex
CREATE INDEX "invoices_tenant_id_status_due_date_idx" ON "invoices"("tenant_id", "status", "due_date");

-- CreateIndex
CREATE INDEX "payments_tenant_id_invoice_id_idx" ON "payments"("tenant_id", "invoice_id");

-- CreateIndex
CREATE INDEX "payment_reminders_tenant_id_status_scheduled_date_idx" ON "payment_reminders"("tenant_id", "status", "scheduled_date");

-- CreateIndex
CREATE INDEX "billing_outbox_events_published_created_at_idx" ON "billing_outbox_events"("published", "created_at");

-- AddForeignKey
ALTER TABLE "invoices" ADD CONSTRAINT "invoices_payment_plan_id_fkey" FOREIGN KEY ("payment_plan_id") REFERENCES "payment_plans"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "payments" ADD CONSTRAINT "payments_invoice_id_fkey" FOREIGN KEY ("invoice_id") REFERENCES "invoices"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "payments" ADD CONSTRAINT "payments_payment_plan_id_fkey" FOREIGN KEY ("payment_plan_id") REFERENCES "payment_plans"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "payment_reminders" ADD CONSTRAINT "payment_reminders_invoice_id_fkey" FOREIGN KEY ("invoice_id") REFERENCES "invoices"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- CreateEnum
CREATE TYPE "PlatformRole" AS ENUM ('PLATFORM_ADMIN', 'OWNER', 'ADMIN', 'SUPPORT', 'FINANCE', 'CONTENT', 'SALES');

-- CreateEnum
CREATE TYPE "AffiliateStatus" AS ENUM ('ACTIVE', 'SUSPENDED');

-- CreateEnum
CREATE TYPE "PayoutMode" AS ENUM ('INSTANT_SPLIT', 'ADMIN_APPROVAL');

-- CreateEnum
CREATE TYPE "CommissionStatus" AS ENUM ('PENDING', 'APPROVED', 'PAID', 'REVERSED');

-- CreateEnum
CREATE TYPE "SalesRegistrationStatus" AS ENUM ('PENDING', 'APPROVED', 'REJECTED');

-- CreateTable
CREATE TABLE "platform_admin_users" (
    "id" UUID NOT NULL,
    "email" VARCHAR(255) NOT NULL,
    "password_hash" VARCHAR(255) NOT NULL,
    "full_name" VARCHAR(255) NOT NULL,
    "role" "PlatformRole" NOT NULL DEFAULT 'PLATFORM_ADMIN',
    "status" TEXT NOT NULL DEFAULT 'ACTIVE',
    "version" INTEGER NOT NULL DEFAULT 0,
    "lastLoginAt" TIMESTAMP(3),
    "inviteHash" TEXT,
    "inviteExpires" TIMESTAMP(3),
    "totpSecret" TEXT,
    "totpEnabled" BOOLEAN NOT NULL DEFAULT false,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "platform_admin_users_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "sales_registrations" (
    "id" UUID NOT NULL,
    "email" VARCHAR(255) NOT NULL,
    "full_name" VARCHAR(255) NOT NULL,
    "password_hash" VARCHAR(255) NOT NULL,
    "status" "SalesRegistrationStatus" NOT NULL DEFAULT 'PENDING',
    "rejection_reason" VARCHAR(500),
    "reviewed_at" TIMESTAMP(3),
    "reviewed_by_id" UUID,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "sales_registrations_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "platform_firms" (
    "id" UUID NOT NULL,
    "name" VARCHAR(255) NOT NULL,
    "slug" VARCHAR(100) NOT NULL,
    "status" VARCHAR(50) NOT NULL DEFAULT 'ACTIVE',
    "stripe_customer_id" VARCHAR(255),
    "api_base_url" VARCHAR(512),
    "license_key_hash" VARCHAR(128),
    "portal_synced_at" TIMESTAMP(3),
    "portal_error" TEXT,
    "ownerName" TEXT,
    "ownerEmail" TEXT,
    "phone" TEXT,
    "website" TEXT,
    "city" TEXT,
    "state" TEXT,
    "size" TEXT,
    "notes" TEXT,
    "founding" BOOLEAN NOT NULL DEFAULT false,
    "practiceAreas" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "tenantId" TEXT,
    "appUrl" TEXT,
    "trialEndsAt" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "platform_firms_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "platform_firm_users" (
    "id" UUID NOT NULL,
    "firm_id" UUID NOT NULL,
    "name" VARCHAR(255) NOT NULL,
    "email" VARCHAR(255) NOT NULL,
    "role" VARCHAR(32) NOT NULL,
    "status" VARCHAR(32) NOT NULL,
    "bar_number" VARCHAR(64),
    "last_active_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "platform_firm_users_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "platform_plans" (
    "id" UUID NOT NULL,
    "key" VARCHAR(64) NOT NULL,
    "name" VARCHAR(120) NOT NULL,
    "monthly_price" DECIMAL(10,2) NOT NULL,
    "yearlyPrice" DECIMAL(10,2),
    "tagline" TEXT NOT NULL DEFAULT '',
    "highlight" BOOLEAN NOT NULL DEFAULT false,
    "sortOrder" INTEGER NOT NULL DEFAULT 10,
    "minSeats" INTEGER NOT NULL DEFAULT 1,
    "maxSeats" INTEGER,
    "comingSoon" BOOLEAN NOT NULL DEFAULT false,
    "stripeProductId" TEXT,
    "stripeYearlyPriceId" TEXT,
    "displayFeatures" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "stripe_price_id" VARCHAR(255),
    "billing_interval" VARCHAR(20) NOT NULL DEFAULT 'month',
    "features" JSONB,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "platform_plans_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "platform_subscriptions" (
    "id" UUID NOT NULL,
    "firm_id" UUID NOT NULL,
    "plan_id" UUID NOT NULL,
    "status" VARCHAR(50) NOT NULL DEFAULT 'ACTIVE',
    "stripe_subscription_id" VARCHAR(255),
    "cancel_at_period_end" BOOLEAN NOT NULL DEFAULT false,
    "current_period_end" TIMESTAMP(3),
    "interval" TEXT NOT NULL DEFAULT 'MONTH',
    "seats" INTEGER NOT NULL DEFAULT 1,
    "discountPercent" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "discountEndsAt" TIMESTAMP(3),
    "unitPrice" DECIMAL(10,2),
    "canceledAt" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "platform_subscriptions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "platform_invoices" (
    "number" TEXT,
    "dueDate" TIMESTAMP(3),
    "paidAt" TIMESTAMP(3),
    "stripeInvoiceId" TEXT,
    "id" UUID NOT NULL,
    "firm_id" UUID NOT NULL,
    "amount" DECIMAL(10,2) NOT NULL,
    "status" VARCHAR(50) NOT NULL DEFAULT 'DUE',
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "platform_invoices_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "platform_leads" (
    "kind" TEXT NOT NULL DEFAULT 'CONTACT',
    "phone" TEXT,
    "firmSize" TEXT,
    "practiceAreas" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "preferredSlot" TEXT,
    "message" TEXT,
    "sourcePath" TEXT,
    "plan" TEXT,
    "lostReason" TEXT,
    "nextStepAt" TIMESTAMP(3),
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "ownerId" UUID,
    "firmId" UUID,
    "id" UUID NOT NULL,
    "full_name" VARCHAR(255) NOT NULL,
    "email" VARCHAR(255) NOT NULL,
    "firm_name" VARCHAR(255),
    "status" VARCHAR(50) NOT NULL DEFAULT 'NEW',
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "platform_leads_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "platform_tickets" (
    "number" SERIAL NOT NULL,
    "requesterName" TEXT NOT NULL DEFAULT '',
    "priority" TEXT NOT NULL DEFAULT 'NORMAL',
    "category" TEXT NOT NULL DEFAULT 'OTHER',
    "assigneeId" UUID,
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "id" UUID NOT NULL,
    "firm_id" UUID,
    "email" VARCHAR(255),
    "subject" VARCHAR(255) NOT NULL,
    "message" TEXT NOT NULL,
    "status" VARCHAR(50) NOT NULL DEFAULT 'OPEN',
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "platform_tickets_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "platform_content_entries" (
    "draft" JSONB,
    "publishedAt" TIMESTAMP(3),
    "id" UUID NOT NULL,
    "key" VARCHAR(120) NOT NULL,
    "title" VARCHAR(255),
    "body" JSONB NOT NULL,
    "published" BOOLEAN NOT NULL DEFAULT false,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "platform_content_entries_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "platform_settings" (
    "key" VARCHAR(120) NOT NULL,
    "value" JSONB NOT NULL,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "platform_settings_pkey" PRIMARY KEY ("key")
);

-- CreateTable
CREATE TABLE "platform_notes" (
    "id" UUID NOT NULL,
    "body" TEXT NOT NULL,
    "authorName" TEXT,
    "internal" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "leadId" UUID,
    "ticketId" UUID,

    CONSTRAINT "platform_notes_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "platform_releases" (
    "id" UUID NOT NULL,
    "snapshot" JSONB NOT NULL,
    "note" TEXT,
    "publishedBy" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "platform_releases_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "platform_audit" (
    "id" UUID NOT NULL,
    "summary" TEXT NOT NULL,
    "action" TEXT NOT NULL,
    "actorEmail" TEXT,
    "entityType" TEXT NOT NULL,
    "entityId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "platform_audit_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "affiliate_partners" (
    "id" UUID NOT NULL,
    "admin_user_id" UUID NOT NULL,
    "referral_code" VARCHAR(32) NOT NULL,
    "commission_rate" DECIMAL(5,2) NOT NULL DEFAULT 15.00,
    "status" "AffiliateStatus" NOT NULL DEFAULT 'ACTIVE',
    "payout_mode" "PayoutMode" NOT NULL DEFAULT 'ADMIN_APPROVAL',
    "stripe_account_id" VARCHAR(255),
    "stripe_onboarding_complete" BOOLEAN NOT NULL DEFAULT false,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "affiliate_partners_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "referral_attributions" (
    "id" UUID NOT NULL,
    "affiliate_id" UUID NOT NULL,
    "referral_code" VARCHAR(32) NOT NULL,
    "lead_id" UUID,
    "firm_id" UUID,
    "status" VARCHAR(50) NOT NULL DEFAULT 'LEAD_SUBMITTED',
    "attributed_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "referral_attributions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "affiliate_commissions" (
    "id" UUID NOT NULL,
    "affiliate_id" UUID NOT NULL,
    "firm_id" UUID NOT NULL,
    "platform_invoice_id" UUID NOT NULL,
    "gross_amount" DECIMAL(10,2) NOT NULL,
    "commission_rate" DECIMAL(5,2) NOT NULL,
    "commission_amount" DECIMAL(10,2) NOT NULL,
    "status" "CommissionStatus" NOT NULL DEFAULT 'PENDING',
    "stripe_transfer_id" VARCHAR(255),
    "stripe_payout_id" VARCHAR(255),
    "payout_reference" VARCHAR(255),
    "paid_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "affiliate_commissions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "sync_delivery_logs" (
    "id" UUID NOT NULL,
    "firm_id" UUID NOT NULL,
    "payload" JSONB NOT NULL,
    "status" VARCHAR(32) NOT NULL DEFAULT 'PENDING',
    "http_status" INTEGER,
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "last_error" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "sync_delivery_logs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "platform_processed_events" (
    "event_id" VARCHAR(255) NOT NULL,
    "processed_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "platform_processed_events_pkey" PRIMARY KEY ("event_id")
);

-- CreateIndex
CREATE UNIQUE INDEX "platform_admin_users_email_key" ON "platform_admin_users"("email");

-- CreateIndex
CREATE UNIQUE INDEX "sales_registrations_email_key" ON "sales_registrations"("email");

-- CreateIndex
CREATE INDEX "sales_registrations_status_created_at_idx" ON "sales_registrations"("status", "created_at");

-- CreateIndex
CREATE UNIQUE INDEX "platform_firms_slug_key" ON "platform_firms"("slug");

-- CreateIndex
CREATE UNIQUE INDEX "platform_firms_stripe_customer_id_key" ON "platform_firms"("stripe_customer_id");

-- CreateIndex
CREATE UNIQUE INDEX "platform_firms_license_key_hash_key" ON "platform_firms"("license_key_hash");

-- CreateIndex
CREATE INDEX "platform_firm_users_created_at_id_idx" ON "platform_firm_users"("created_at", "id");

-- CreateIndex
CREATE UNIQUE INDEX "platform_firm_users_firm_id_email_key" ON "platform_firm_users"("firm_id", "email");

-- CreateIndex
CREATE UNIQUE INDEX "platform_plans_key_key" ON "platform_plans"("key");

-- CreateIndex
CREATE UNIQUE INDEX "platform_subscriptions_stripe_subscription_id_key" ON "platform_subscriptions"("stripe_subscription_id");

-- CreateIndex
CREATE UNIQUE INDEX "platform_content_entries_key_key" ON "platform_content_entries"("key");

-- CreateIndex
CREATE INDEX "platform_notes_ticketId_idx" ON "platform_notes"("ticketId");

-- CreateIndex
CREATE INDEX "platform_notes_leadId_idx" ON "platform_notes"("leadId");

-- CreateIndex
CREATE INDEX "platform_audit_createdAt_idx" ON "platform_audit"("createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "affiliate_partners_admin_user_id_key" ON "affiliate_partners"("admin_user_id");

-- CreateIndex
CREATE UNIQUE INDEX "affiliate_partners_referral_code_key" ON "affiliate_partners"("referral_code");

-- CreateIndex
CREATE UNIQUE INDEX "referral_attributions_firm_id_key" ON "referral_attributions"("firm_id");

-- CreateIndex
CREATE INDEX "referral_attributions_affiliate_id_status_idx" ON "referral_attributions"("affiliate_id", "status");

-- CreateIndex
CREATE INDEX "affiliate_commissions_affiliate_id_status_idx" ON "affiliate_commissions"("affiliate_id", "status");

-- CreateIndex
CREATE INDEX "sync_delivery_logs_status_attempts_idx" ON "sync_delivery_logs"("status", "attempts");

-- AddForeignKey
ALTER TABLE "sales_registrations" ADD CONSTRAINT "sales_registrations_reviewed_by_id_fkey" FOREIGN KEY ("reviewed_by_id") REFERENCES "platform_admin_users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "platform_firm_users" ADD CONSTRAINT "platform_firm_users_firm_id_fkey" FOREIGN KEY ("firm_id") REFERENCES "platform_firms"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "platform_subscriptions" ADD CONSTRAINT "platform_subscriptions_firm_id_fkey" FOREIGN KEY ("firm_id") REFERENCES "platform_firms"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "platform_subscriptions" ADD CONSTRAINT "platform_subscriptions_plan_id_fkey" FOREIGN KEY ("plan_id") REFERENCES "platform_plans"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "platform_invoices" ADD CONSTRAINT "platform_invoices_firm_id_fkey" FOREIGN KEY ("firm_id") REFERENCES "platform_firms"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "platform_leads" ADD CONSTRAINT "platform_leads_ownerId_fkey" FOREIGN KEY ("ownerId") REFERENCES "platform_admin_users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "platform_leads" ADD CONSTRAINT "platform_leads_firmId_fkey" FOREIGN KEY ("firmId") REFERENCES "platform_firms"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "platform_tickets" ADD CONSTRAINT "platform_tickets_assigneeId_fkey" FOREIGN KEY ("assigneeId") REFERENCES "platform_admin_users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "platform_tickets" ADD CONSTRAINT "platform_tickets_firm_id_fkey" FOREIGN KEY ("firm_id") REFERENCES "platform_firms"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "platform_notes" ADD CONSTRAINT "platform_notes_leadId_fkey" FOREIGN KEY ("leadId") REFERENCES "platform_leads"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "platform_notes" ADD CONSTRAINT "platform_notes_ticketId_fkey" FOREIGN KEY ("ticketId") REFERENCES "platform_tickets"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "affiliate_partners" ADD CONSTRAINT "affiliate_partners_admin_user_id_fkey" FOREIGN KEY ("admin_user_id") REFERENCES "platform_admin_users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "referral_attributions" ADD CONSTRAINT "referral_attributions_affiliate_id_fkey" FOREIGN KEY ("affiliate_id") REFERENCES "affiliate_partners"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "referral_attributions" ADD CONSTRAINT "referral_attributions_lead_id_fkey" FOREIGN KEY ("lead_id") REFERENCES "platform_leads"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "referral_attributions" ADD CONSTRAINT "referral_attributions_firm_id_fkey" FOREIGN KEY ("firm_id") REFERENCES "platform_firms"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "affiliate_commissions" ADD CONSTRAINT "affiliate_commissions_affiliate_id_fkey" FOREIGN KEY ("affiliate_id") REFERENCES "affiliate_partners"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "affiliate_commissions" ADD CONSTRAINT "affiliate_commissions_firm_id_fkey" FOREIGN KEY ("firm_id") REFERENCES "platform_firms"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "affiliate_commissions" ADD CONSTRAINT "affiliate_commissions_platform_invoice_id_fkey" FOREIGN KEY ("platform_invoice_id") REFERENCES "platform_invoices"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "sync_delivery_logs" ADD CONSTRAINT "sync_delivery_logs_firm_id_fkey" FOREIGN KEY ("firm_id") REFERENCES "platform_firms"("id") ON DELETE CASCADE ON UPDATE CASCADE;
