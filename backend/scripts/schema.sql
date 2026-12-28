-- ========================================================
-- SerawitLaw MySQL Database Schema
-- Modeled after Supabase PostgreSQL Schema
-- Engine: InnoDB, Charset: utf8mb4, Collation: utf8mb4_unicode_ci
-- ========================================================

CREATE DATABASE IF NOT EXISTS `serawitlaw_db`
  CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;

USE `serawitlaw_db`;

-- 1. Tenants (Law Firms)
CREATE TABLE IF NOT EXISTS `tenants` (
  `id` CHAR(36) NOT NULL,
  `name` VARCHAR(255) NOT NULL,
  `subdomain` VARCHAR(100) UNIQUE NULL,
  `logo_url` TEXT NULL,
  `tagline` VARCHAR(255) NULL,
  `branding` JSON NULL,
  `primary_color` VARCHAR(50) DEFAULT '#1e3a5f',
  `secondary_color` VARCHAR(50) DEFAULT '#d4a853',
  `contact_email` VARCHAR(255) NULL,
  `phone` VARCHAR(50) NULL,
  `address` TEXT NULL,
  `time_zone` VARCHAR(100) DEFAULT 'America/New_York',
  `enabled_modules` JSON NULL,
  `created_at` DATETIME DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB;

-- 2. Profiles (Firm staff / lawyers)
CREATE TABLE IF NOT EXISTS `profiles` (
  `id` CHAR(36) NOT NULL,
  `tenant_id` CHAR(36) NULL,
  `employee_id` CHAR(36) NULL,
  `email` VARCHAR(255) NOT NULL,
  `password_hash` VARCHAR(255) NULL,
  `full_name` VARCHAR(255) NULL,
  `role` ENUM('SUPER_ADMIN', 'FIRM_ADMIN', 'ATTORNEY', 'PARALEGAL', 'STAFF') DEFAULT 'STAFF',
  `permissions` JSON NULL,
  `avatar_url` TEXT NULL,
  `phone` VARCHAR(50) NULL,
  `created_at` DATETIME DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  CONSTRAINT `fk_profiles_tenant` FOREIGN KEY (`tenant_id`)
    REFERENCES `tenants` (`id`) ON DELETE SET NULL ON UPDATE CASCADE
) ENGINE=InnoDB;

-- 3. Clients (Portal users / clients)
CREATE TABLE IF NOT EXISTS `clients` (
  `id` CHAR(36) NOT NULL,
  `user_id` CHAR(36) NULL,
  `tenant_id` CHAR(36) NOT NULL,
  `email` VARCHAR(255) NOT NULL,
  `password_hash` VARCHAR(255) NULL,
  `full_name` VARCHAR(255) NOT NULL,
  `phone` VARCHAR(50) NULL,
  `address` TEXT NULL,
  `trust_balance` DECIMAL(12, 2) DEFAULT 0.00,
  `email_notifications` BOOLEAN DEFAULT TRUE,
  `verified_email` TINYINT(1) DEFAULT 0,
  `verified_phone` TINYINT(1) DEFAULT 0,
  `created_at` DATETIME DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  CONSTRAINT `fk_clients_tenant` FOREIGN KEY (`tenant_id`)
    REFERENCES `tenants` (`id`) ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB;
  `verified_phone` TINYINT(1) DEFAULT 0,
  `created_at` DATETIME DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  CONSTRAINT `fk_clients_tenant` FOREIGN KEY (`tenant_id`)
    REFERENCES `tenants` (`id`) ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB;

-- 4. Leads
CREATE TABLE IF NOT EXISTS `leads` (
  `id` CHAR(36) NOT NULL,
  `tenant_id` CHAR(36) NOT NULL,
  `full_name` VARCHAR(255) NOT NULL,
  `email` VARCHAR(255) NOT NULL,
  `phone` VARCHAR(50) NULL,
  `source` VARCHAR(100) NULL,
  `case_type` ENUM('GREEN_CARD', 'CITIZENSHIP', 'TPS', 'FAMILY_PETITION', 'ASYLUM', 'OTHER_IMMIGRATION', 'PERSONAL_INJURY', 'NOT_SURE') DEFAULT 'NOT_SURE',
  `status` ENUM('NEW', 'CONTACTED', 'CONSULT_SCHEDULED', 'RETAINED', 'CLOSED') DEFAULT 'NEW',
  `notes` TEXT NULL,
  `created_at` DATETIME DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  CONSTRAINT `fk_leads_tenant` FOREIGN KEY (`tenant_id`)
    REFERENCES `tenants` (`id`) ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB;

-- 5. Matters (Cases)
CREATE TABLE IF NOT EXISTS `matters` (
  `id` CHAR(36) NOT NULL,
  `tenant_id` CHAR(36) NOT NULL,
  `client_id` CHAR(36) NULL,
  `title` VARCHAR(255) NOT NULL,
  `case_type` VARCHAR(100) NOT NULL,
  `stage` VARCHAR(100) DEFAULT 'INTAKE',
  `current_stage_key` VARCHAR(100) NULL,
  `filing_number` VARCHAR(255) NULL,
  `assigned_staff_ids` JSON NULL,
  `metadata` JSON NULL,
  `created_at` DATETIME DEFAULT CURRENT_TIMESTAMP,
  `updated_at` DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  CONSTRAINT `fk_matters_tenant` FOREIGN KEY (`tenant_id`)
    REFERENCES `tenants` (`id`) ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT `fk_matters_client` FOREIGN KEY (`client_id`)
    REFERENCES `clients` (`id`) ON DELETE SET NULL ON UPDATE CASCADE
) ENGINE=InnoDB;

-- 6. Employees
CREATE TABLE IF NOT EXISTS `employees` (
  `id` CHAR(36) NOT NULL,
  `tenant_id` CHAR(36) NOT NULL,
  `full_name` VARCHAR(255) NOT NULL,
  `email` VARCHAR(255) NOT NULL,
  `phone` VARCHAR(50) NULL,
  `role` ENUM('ATTORNEY', 'PARALEGAL', 'INTAKE_SPECIALIST', 'CASE_MANAGER', 'BILLING_STAFF', 'ADMIN') NOT NULL,
  `permissions` JSON NULL,
  `department` VARCHAR(100) NULL,
  `status` VARCHAR(50) DEFAULT 'ACTIVE',
  `created_at` DATETIME DEFAULT CURRENT_TIMESTAMP,
  `updated_at` DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  CONSTRAINT `fk_employees_tenant` FOREIGN KEY (`tenant_id`)
    REFERENCES `tenants` (`id`) ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB;

-- 7. Case Assignments
CREATE TABLE IF NOT EXISTS `case_assignments` (
  `id` CHAR(36) NOT NULL,
  `tenant_id` CHAR(36) NOT NULL,
  `matter_id` CHAR(36) NOT NULL,
  `employee_id` CHAR(36) NOT NULL,
  `assignment_role` ENUM('ATTORNEY', 'PARALEGAL', 'CASE_MANAGER', 'INTAKE_SPECIALIST', 'BILLING_STAFF') NOT NULL,
  `status` VARCHAR(50) DEFAULT 'ACTIVE',
  `assigned_at` DATETIME DEFAULT CURRENT_TIMESTAMP,
  `assigned_by` CHAR(36) NULL,
  PRIMARY KEY (`id`),
  CONSTRAINT `fk_assignments_tenant` FOREIGN KEY (`tenant_id`)
    REFERENCES `tenants` (`id`) ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT `fk_assignments_matter` FOREIGN KEY (`matter_id`)
    REFERENCES `matters` (`id`) ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT `fk_assignments_employee` FOREIGN KEY (`employee_id`)
    REFERENCES `employees` (`id`) ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB;

-- 8. Tasks
CREATE TABLE IF NOT EXISTS `tasks` (
  `id` CHAR(36) NOT NULL,
  `tenant_id` CHAR(36) NOT NULL,
  `matter_id` CHAR(36) NULL,
  `assigned_to_user_id` CHAR(36) NULL,
  `assigned_employee_id` CHAR(36) NULL,
  `title` VARCHAR(255) NOT NULL,
  `description` TEXT NULL,
  `priority` ENUM('LOW', 'MED', 'HIGH') DEFAULT 'MED',
  `status` ENUM('OPEN', 'DONE', 'OVERDUE') DEFAULT 'OPEN',
  `due_date` DATETIME NULL,
  `created_at` DATETIME DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  CONSTRAINT `fk_tasks_tenant` FOREIGN KEY (`tenant_id`)
    REFERENCES `tenants` (`id`) ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT `fk_tasks_matter` FOREIGN KEY (`matter_id`)
    REFERENCES `matters` (`id`) ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT `fk_tasks_employee` FOREIGN KEY (`assigned_employee_id`)
    REFERENCES `employees` (`id`) ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT `fk_tasks_profile` FOREIGN KEY (`assigned_to_user_id`)
    REFERENCES `profiles` (`id`) ON DELETE SET NULL ON UPDATE CASCADE
) ENGINE=InnoDB;

-- 9. Documents
CREATE TABLE IF NOT EXISTS `documents` (
  `id` CHAR(36) NOT NULL,
  `tenant_id` CHAR(36) NOT NULL,
  `matter_id` CHAR(36) NULL,
  `client_id` CHAR(36) NULL,
  `file_name` VARCHAR(255) NOT NULL,
  `file_url` TEXT NOT NULL,
  `mime_type` VARCHAR(100) NULL,
  `document_type` ENUM('PASSPORT', 'BIRTH_CERTIFICATE', 'MARRIAGE_CERTIFICATE', 'DIVORCE_DECREE', 'NATIONAL_ID', 'VISA_PAGE', 'I94', 'IMMIGRATION_NOTICE', 'EMPLOYMENT_RECORDS', 'FINANCIAL_DOCUMENTS', 'MEDICAL_RECORDS', 'POLICE_REPORTS', 'EVIDENCE_SUPPORTING', 'PHOTOS', 'AFFIDAVITS', 'COURT_DOCUMENTS', 'OTHER') NOT NULL,
  `document_type_other_text` VARCHAR(255) NULL,
  `status` ENUM('PENDING', 'APPROVED', 'NEEDS_REVISION', 'REQUESTED') DEFAULT 'PENDING',
  `staff_comment` TEXT NULL,
  `uploaded_by` ENUM('CLIENT', 'STAFF') DEFAULT 'CLIENT',
  `created_at` DATETIME DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  CONSTRAINT `fk_documents_tenant` FOREIGN KEY (`tenant_id`)
    REFERENCES `tenants` (`id`) ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT `fk_documents_matter` FOREIGN KEY (`matter_id`)
    REFERENCES `matters` (`id`) ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT `fk_documents_client` FOREIGN KEY (`client_id`)
    REFERENCES `clients` (`id`) ON DELETE SET NULL ON UPDATE CASCADE
) ENGINE=InnoDB;

-- 10. Appointments
CREATE TABLE IF NOT EXISTS `appointments` (
  `id` CHAR(36) NOT NULL,
  `tenant_id` CHAR(36) NOT NULL,
  `client_id` CHAR(36) NULL,
  `matter_id` CHAR(36) NULL,
  `lead_id` CHAR(36) NULL,
  `application_type` ENUM('GREEN_CARD', 'CITIZENSHIP', 'TPS', 'FAMILY_PETITION', 'ASYLUM', 'OTHER_IMMIGRATION', 'PERSONAL_INJURY', 'NOT_SURE') NOT NULL,
  `appointment_type` ENUM('CONSULT', 'FOLLOW_UP', 'DOC_REVIEW') NOT NULL,
  `date_time` DATETIME NOT NULL,
  `status` ENUM('BOOKED', 'CANCELLED', 'COMPLETED', 'NO_SHOW') DEFAULT 'BOOKED',
  `client_note` TEXT NULL,
  `uscis_form_code` VARCHAR(50) NULL,
  `created_at` DATETIME DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  CONSTRAINT `fk_appointments_tenant` FOREIGN KEY (`tenant_id`)
    REFERENCES `tenants` (`id`) ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT `fk_appointments_client` FOREIGN KEY (`client_id`)
    REFERENCES `clients` (`id`) ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT `fk_appointments_matter` FOREIGN KEY (`matter_id`)
    REFERENCES `matters` (`id`) ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT `fk_appointments_lead` FOREIGN KEY (`lead_id`)
    REFERENCES `leads` (`id`) ON DELETE SET NULL ON UPDATE CASCADE
) ENGINE=InnoDB;

-- 11. Payment Plans
CREATE TABLE IF NOT EXISTS `payment_plans` (
  `id` CHAR(36) NOT NULL,
  `tenant_id` CHAR(36) NOT NULL,
  `client_id` CHAR(36) NOT NULL,
  `matter_id` CHAR(36) NULL,
  `total_amount` DECIMAL(10, 2) NOT NULL,
  `down_payment_amount` DECIMAL(10, 2) DEFAULT 0.00,
  `monthly_amount` DECIMAL(10, 2) NOT NULL,
  `number_of_months` INT NOT NULL,
  `billing_day_of_month` INT DEFAULT 1,
  `billing_start_date` DATE NOT NULL,
  `end_date` DATE NULL,
  `auto_charge_enabled` TINYINT(1) DEFAULT 0,
  `late_fee_enabled` TINYINT(1) DEFAULT 0,
  `late_fee_amount` DECIMAL(10, 2) NULL,
  `status` VARCHAR(50) DEFAULT 'ACTIVE',
  `reminder_schedule` JSON NULL,
  `stripe_customer_id` VARCHAR(255) NULL,
  `stripe_payment_method_id` VARCHAR(255) NULL,
  `notes` TEXT NULL,
  `created_by` CHAR(36) NULL,
  `created_at` DATETIME DEFAULT CURRENT_TIMESTAMP,
  `updated_at` DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  CONSTRAINT `fk_payment_plans_tenant` FOREIGN KEY (`tenant_id`)
    REFERENCES `tenants` (`id`) ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT `fk_payment_plans_client` FOREIGN KEY (`client_id`)
    REFERENCES `clients` (`id`) ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT `fk_payment_plans_matter` FOREIGN KEY (`matter_id`)
    REFERENCES `matters` (`id`) ON DELETE SET NULL ON UPDATE CASCADE
) ENGINE=InnoDB;

-- 12. Invoices
CREATE TABLE IF NOT EXISTS `invoices` (
  `id` CHAR(36) NOT NULL,
  `tenant_id` CHAR(36) NOT NULL,
  `client_id` CHAR(36) NOT NULL,
  `matter_id` CHAR(36) NULL,
  `payment_plan_id` CHAR(36) NULL,
  `invoice_number` VARCHAR(100) NULL,
  `amount` DECIMAL(10, 2) NOT NULL,
  `currency` VARCHAR(10) DEFAULT 'USD',
  `status` ENUM('DUE', 'PAID', 'OVERDUE', 'VOID') DEFAULT 'DUE',
  `due_date` DATETIME NULL,
  `paid_at` DATETIME NULL,
  `line_items` JSON NULL,
  `stripe_invoice_id` VARCHAR(255) NULL,
  `stripe_checkout_session_id` VARCHAR(255) NULL,
  `created_at` DATETIME DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  CONSTRAINT `fk_invoices_tenant` FOREIGN KEY (`tenant_id`)
    REFERENCES `tenants` (`id`) ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT `fk_invoices_client` FOREIGN KEY (`client_id`)
    REFERENCES `clients` (`id`) ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT `fk_invoices_matter` FOREIGN KEY (`matter_id`)
    REFERENCES `matters` (`id`) ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT `fk_invoices_plan` FOREIGN KEY (`payment_plan_id`)
    REFERENCES `payment_plans` (`id`) ON DELETE SET NULL ON UPDATE CASCADE
) ENGINE=InnoDB;

-- 13. Payments
CREATE TABLE IF NOT EXISTS `payments` (
  `id` CHAR(36) NOT NULL,
  `tenant_id` CHAR(36) NOT NULL,
  `invoice_id` CHAR(36) NOT NULL,
  `payment_plan_id` CHAR(36) NULL,
  `amount` DECIMAL(10, 2) NOT NULL,
  `status` ENUM('SUCCESS', 'FAILED', 'REFUNDED') DEFAULT 'SUCCESS',
  `provider` VARCHAR(50) NULL,
  `provider_payment_id` VARCHAR(255) NULL,
  `failure_reason` TEXT NULL,
  `paid_at` DATETIME DEFAULT CURRENT_TIMESTAMP,
  `created_at` DATETIME DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  CONSTRAINT `fk_payments_tenant` FOREIGN KEY (`tenant_id`)
    REFERENCES `tenants` (`id`) ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT `fk_payments_invoice` FOREIGN KEY (`invoice_id`)
    REFERENCES `invoices` (`id`) ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT `fk_payments_plan` FOREIGN KEY (`payment_plan_id`)
    REFERENCES `payment_plans` (`id`) ON DELETE SET NULL ON UPDATE CASCADE
) ENGINE=InnoDB;

-- 14. Payment Reminders
CREATE TABLE IF NOT EXISTS `payment_reminders` (
  `id` CHAR(36) NOT NULL,
  `tenant_id` CHAR(36) NOT NULL,
  `client_id` CHAR(36) NOT NULL,
  `invoice_id` CHAR(36) NOT NULL,
  `reminder_type` VARCHAR(50) NOT NULL,
  `scheduled_date` DATETIME NOT NULL,
  `sent_at` DATETIME NULL,
  `status` VARCHAR(50) DEFAULT 'PENDING',
  `message_template` TEXT NULL,
  `created_at` DATETIME DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  CONSTRAINT `fk_reminders_tenant` FOREIGN KEY (`tenant_id`)
    REFERENCES `tenants` (`id`) ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT `fk_reminders_client` FOREIGN KEY (`client_id`)
    REFERENCES `clients` (`id`) ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT `fk_reminders_invoice` FOREIGN KEY (`invoice_id`)
    REFERENCES `invoices` (`id`) ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB;

-- 15. Message Threads
CREATE TABLE IF NOT EXISTS `message_threads` (
  `id` CHAR(36) NOT NULL,
  `tenant_id` CHAR(36) NOT NULL,
  `client_id` CHAR(36) NULL,
  `matter_id` CHAR(36) NULL,
  `created_at` DATETIME DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  CONSTRAINT `fk_threads_tenant` FOREIGN KEY (`tenant_id`)
    REFERENCES `tenants` (`id`) ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT `fk_threads_client` FOREIGN KEY (`client_id`)
    REFERENCES `clients` (`id`) ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT `fk_threads_matter` FOREIGN KEY (`matter_id`)
    REFERENCES `matters` (`id`) ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB;

-- 16. Messages
CREATE TABLE IF NOT EXISTS `messages` (
  `id` CHAR(36) NOT NULL,
  `tenant_id` CHAR(36) NOT NULL,
  `thread_id` CHAR(36) NOT NULL,
  `sender_id` CHAR(36) NOT NULL,
  `sender_type` ENUM('CLIENT', 'STAFF') NOT NULL,
  `text` TEXT NOT NULL,
  `attachment_url` TEXT NULL,
  `created_at` DATETIME DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  CONSTRAINT `fk_messages_tenant` FOREIGN KEY (`tenant_id`)
    REFERENCES `tenants` (`id`) ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT `fk_messages_thread` FOREIGN KEY (`thread_id`)
    REFERENCES `message_threads` (`id`) ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB;

-- 17. Injury Case Details
CREATE TABLE IF NOT EXISTS `injury_case_details` (
  `id` CHAR(36) NOT NULL,
  `tenant_id` CHAR(36) NOT NULL,
  `matter_id` CHAR(36) NOT NULL,
  `injury_category` ENUM('AUTO_ACCIDENT', 'MEDICAL_MALPRACTICE', 'WORK_INJURY', 'OTHER_INJURY') NOT NULL,
  `accident_date` DATE NULL,
  `location` VARCHAR(255) NULL,
  `insurance_company` VARCHAR(255) NULL,
  `employer_name` VARCHAR(255) NULL,
  `medical_provider` VARCHAR(255) NULL,
  `injury_summary` TEXT NULL,
  `created_at` DATETIME DEFAULT CURRENT_TIMESTAMP,
  `updated_at` DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  CONSTRAINT `fk_injury_tenant` FOREIGN KEY (`tenant_id`)
    REFERENCES `tenants` (`id`) ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT `fk_injury_matter` FOREIGN KEY (`matter_id`)
    REFERENCES `matters` (`id`) ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB;

-- 18. Intake Responses
CREATE TABLE IF NOT EXISTS `intake_responses` (
  `id` CHAR(36) NOT NULL,
  `tenant_id` CHAR(36) NOT NULL,
  `matter_id` CHAR(36) NULL,
  `client_id` CHAR(36) NULL,
  `step_key` VARCHAR(100) NOT NULL,
  `responses` JSON NULL,
  `updated_at` DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  CONSTRAINT `fk_intake_tenant` FOREIGN KEY (`tenant_id`)
    REFERENCES `tenants` (`id`) ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT `fk_intake_matter` FOREIGN KEY (`matter_id`)
    REFERENCES `matters` (`id`) ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT `fk_intake_client` FOREIGN KEY (`client_id`)
    REFERENCES `clients` (`id`) ON DELETE SET NULL ON UPDATE CASCADE
) ENGINE=InnoDB;

-- 19. USCIS Forms Catalog
CREATE TABLE IF NOT EXISTS `uscis_forms` (
  `id` CHAR(36) NOT NULL,
  `code` VARCHAR(50) UNIQUE NOT NULL,
  `name` VARCHAR(255) NOT NULL,
  `fee` VARCHAR(50) DEFAULT '$0',
  `edition_date` VARCHAR(100) DEFAULT 'Ed. 2025',
  `last_checked_at` DATETIME NULL,
  `description` TEXT NULL,
  `instructions_url` TEXT NULL,
  `pdf_url` TEXT NULL,
  `filing_fee_url` TEXT NULL,
  `online_filing_available` TINYINT(1) DEFAULT 0,
  `related_case_types` JSON NULL,
  `created_at` DATETIME DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB;

-- 20. Audit Logs
CREATE TABLE IF NOT EXISTS `audit_logs` (
  `id` CHAR(36) NOT NULL,
  `tenant_id` CHAR(36) NULL,
  `actor_user_id` CHAR(36) NULL,
  `actor_role` ENUM('SUPER_ADMIN', 'FIRM_ADMIN', 'ATTORNEY', 'PARALEGAL', 'STAFF') NULL,
  `action` VARCHAR(100) NOT NULL,
  `entity_type` VARCHAR(100) NOT NULL,
  `entity_id` CHAR(36) NULL,
  `metadata` JSON NULL,
  `created_at` DATETIME DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  CONSTRAINT `fk_audit_tenant` FOREIGN KEY (`tenant_id`)
    REFERENCES `tenants` (`id`) ON DELETE SET NULL ON UPDATE CASCADE
) ENGINE=InnoDB;

-- 21. Practice Areas (Task 1: Canonical 8 Practices)
CREATE TABLE IF NOT EXISTS `practice_areas` (
  `id` CHAR(36) NOT NULL,
  `tenant_id` CHAR(36) NOT NULL,
  `key` VARCHAR(64) NOT NULL,
  `name` VARCHAR(120) NOT NULL,
  `icon` VARCHAR(64) NOT NULL DEFAULT 'Scale',
  `enabled` TINYINT(1) NOT NULL DEFAULT 1,
  `created_at` DATETIME DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  CONSTRAINT `fk_practice_areas_tenant` FOREIGN KEY (`tenant_id`)
    REFERENCES `tenants` (`id`) ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB;

-- 22. Matter Types (Canonical types per practice)
CREATE TABLE IF NOT EXISTS `matter_types` (
  `id` CHAR(36) NOT NULL,
  `tenant_id` CHAR(36) NOT NULL,
  `practice_area_id` CHAR(36) NOT NULL,
  `key` VARCHAR(80) NOT NULL,
  `name` VARCHAR(120) NOT NULL,
  `number_prefix` VARCHAR(20) NOT NULL DEFAULT 'MAT',
  `default_fee_model` VARCHAR(30) NOT NULL DEFAULT 'flat',
  `enabled` TINYINT(1) NOT NULL DEFAULT 1,
  `created_at` DATETIME DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  CONSTRAINT `fk_matter_types_tenant` FOREIGN KEY (`tenant_id`)
    REFERENCES `tenants` (`id`) ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT `fk_matter_types_practice` FOREIGN KEY (`practice_area_id`)
    REFERENCES `practice_areas` (`id`) ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB;

-- 23. Stage Templates (Task 2 & 3: Board Columns & Stages)
CREATE TABLE IF NOT EXISTS `stage_templates` (
  `id` CHAR(36) NOT NULL,
  `tenant_id` CHAR(36) NOT NULL,
  `matter_type_id` CHAR(36) NOT NULL,
  `sort_order` INT NOT NULL DEFAULT 0,
  `key` VARCHAR(80) NOT NULL,
  `name` VARCHAR(120) NOT NULL,
  `client_name` VARCHAR(120) NOT NULL,
  `client_explainer` TEXT NULL,
  `sla_days` INT NULL,
  `color_dot` VARCHAR(32) NULL,
  `created_at` DATETIME DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  CONSTRAINT `fk_stage_templates_tenant` FOREIGN KEY (`tenant_id`)
    REFERENCES `tenants` (`id`) ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT `fk_stage_templates_matter_type` FOREIGN KEY (`matter_type_id`)
    REFERENCES `matter_types` (`id`) ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB;
