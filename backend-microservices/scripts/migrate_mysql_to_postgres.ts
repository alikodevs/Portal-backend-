import 'dotenv/config';
import { PrismaClient as UserPrisma } from '@prisma/client/user';
import { PrismaClient as PracticePrisma } from '@prisma/client/practice';
import { PrismaClient as CommPrisma } from '@prisma/client/communication';
import { PrismaClient as BillingPrisma } from '@prisma/client/billing';

type MysqlConnection = {
  query: (sql: string) => Promise<[any[], any]>;
  end: () => Promise<void>;
};

function toBool(v: unknown, fallback = false): boolean {
  if (v === undefined || v === null) return fallback;
  return v === true || v === 1 || v === '1';
}

function toJson(v: unknown): any {
  if (v === undefined || v === null) return null;
  if (typeof v === 'string') {
    try {
      return JSON.parse(v);
    } catch {
      return v;
    }
  }
  return v;
}

async function fetchRows(mysql: MysqlConnection, table: string): Promise<any[]> {
  try {
    const [rows] = await mysql.query(`SELECT * FROM \`${table}\``);
    return Array.isArray(rows) ? rows : [];
  } catch (error: any) {
    if (error?.code !== 'ER_NO_SUCH_TABLE') throw error;
    console.warn(`[ETL] Skipping missing legacy table: ${table}`);
    return [];
  }
}

async function main() {
  // Dynamically require mysql2 so the monorepo builds even if mysql2 is installed only for ETL
  // eslint-disable-next-line @typescript-eslint/no-var-requires
  const mysql2 = require(
    require.resolve('mysql2/promise', { paths: [__dirname, require('path').resolve(__dirname, '../../backend')] }),
  );
  const mysql: MysqlConnection = await mysql2.createConnection({
    host: process.env.LEGACY_DB_HOST || process.env.DB_HOST || '127.0.0.1',
    port: Number(process.env.LEGACY_DB_PORT || process.env.DB_PORT || 3306),
    user: process.env.LEGACY_DB_USER || process.env.DB_USER || 'root',
    password: process.env.LEGACY_DB_PASSWORD || process.env.DB_PASSWORD || '',
    database: process.env.LEGACY_DB_NAME || process.env.DB_NAME || 'serawitlaw_db',
  });

  const userDb = new UserPrisma();
  const practiceDb = new PracticePrisma();
  const commDb = new CommPrisma();
  const billingDb = new BillingPrisma();

  try {
    // 1. user_db
    const tenants = await fetchRows(mysql, 'tenants');
    if (tenants.length) {
      await userDb.tenant.createMany({
        data: tenants.map((t) => ({
          id: t.id,
          name: t.name,
          subdomain: t.subdomain ?? null,
          logoUrl: t.logo_url ?? null,
          tagline: t.tagline ?? null,
          branding: toJson(t.branding),
          primaryColor: t.primary_color ?? '#1e3a5f',
          secondaryColor: t.secondary_color ?? '#d4a853',
          contactEmail: t.contact_email ?? null,
          phone: t.phone ?? null,
          address: t.address ?? null,
          timeZone: t.time_zone ?? 'America/New_York',
          enabledModules: toJson(t.enabled_modules),
          createdAt: t.created_at ? new Date(t.created_at) : new Date(),
        })),
        skipDuplicates: true,
      });
    }

    const profiles = await fetchRows(mysql, 'profiles');
    if (profiles.length) {
      await userDb.profile.createMany({
        data: profiles.map((p) => ({
          id: p.id,
          tenantId: p.tenant_id ?? null,
          employeeId: p.employee_id ?? null,
          email: String(p.email).toLowerCase(),
          passwordHash: p.password_hash ?? null,
          fullName: p.full_name ?? null,
          role: p.role || 'STAFF',
          permissions: toJson(p.permissions),
          emailNotifications: toBool(p.email_notifications, true),
          avatarUrl: p.avatar_url ?? null,
          phone: p.phone ?? null,
          createdAt: p.created_at ? new Date(p.created_at) : new Date(),
        })),
        skipDuplicates: true,
      });
    }

    const clients = await fetchRows(mysql, 'clients');
    if (clients.length) {
      await userDb.client.createMany({
        data: clients.map((c) => ({
          id: c.id,
          userId: c.user_id ?? null,
          tenantId: c.tenant_id,
          email: String(c.email).toLowerCase(),
          passwordHash: c.password_hash ?? null,
          fullName: c.full_name,
          phone: c.phone ?? null,
          address: c.address ?? null,
          avatarUrl: c.avatar_url ?? null,
          trustBalance: c.trust_balance ?? 0,
          emailNotifications: toBool(c.email_notifications, true),
          verifiedEmail: toBool(c.verified_email, false),
          verifiedPhone: toBool(c.verified_phone, false),
          createdAt: c.created_at ? new Date(c.created_at) : new Date(),
        })),
        skipDuplicates: true,
      });
    }

    const employees = await fetchRows(mysql, 'employees');
    if (employees.length) {
      await userDb.employee.createMany({
        data: employees.map((e) => ({
          id: e.id,
          tenantId: e.tenant_id,
          fullName: e.full_name,
          email: String(e.email).toLowerCase(),
          phone: e.phone ?? null,
          role: e.role || 'ATTORNEY',
          permissions: toJson(e.permissions),
          department: e.department ?? null,
          status: e.status ?? 'ACTIVE',
        })),
        skipDuplicates: true,
      });
    }

    // 2. practice_db
    const practiceAreas = await fetchRows(mysql, 'practice_areas');
    if (practiceAreas.length) {
      await practiceDb.practiceArea.createMany({
        data: practiceAreas.map((a) => ({
          id: a.id,
          tenantId: a.tenant_id,
          key: a.key,
          name: a.name,
          icon: a.icon ?? 'Scale',
          enabled: toBool(a.enabled, true),
        })),
        skipDuplicates: true,
      });
    }

    const matterTypes = await fetchRows(mysql, 'matter_types');
    if (matterTypes.length) {
      await practiceDb.matterType.createMany({
        data: matterTypes.map((mt) => ({
          id: mt.id,
          tenantId: mt.tenant_id,
          practiceAreaId: mt.practice_area_id,
          key: mt.key,
          name: mt.name,
          numberPrefix: mt.number_prefix ?? 'MAT',
          defaultFeeModel: mt.default_fee_model ?? 'flat',
          enabled: toBool(mt.enabled, true),
        })),
        skipDuplicates: true,
      });
    }

    const leads = await fetchRows(mysql, 'leads');
    if (leads.length) {
      await practiceDb.lead.createMany({
        data: leads.map((l) => ({
          id: l.id,
          tenantId: l.tenant_id,
          fullName: l.full_name,
          email: String(l.email).toLowerCase(),
          phone: l.phone ?? null,
          source: l.source ?? null,
          caseType: l.case_type || 'NOT_SURE',
          status: l.status || 'NEW',
          notes: l.notes ?? null,
        })),
        skipDuplicates: true,
      });
    }

    const matters = await fetchRows(mysql, 'matters');
    if (matters.length) {
      await practiceDb.matter.createMany({
        data: matters.map((m) => ({
          id: m.id,
          tenantId: m.tenant_id,
          clientId: m.client_id ?? null,
          matterTypeId: m.matter_type_id ?? null,
          referenceNumber: m.reference_number ?? null,
          feeModel: m.fee_model ?? null,
          totalFee: m.total_fee ?? null,
          title: m.title,
          caseType: m.case_type,
          stage: m.stage ?? 'INTAKE',
          currentStageKey: m.current_stage_key ?? null,
          filingNumber: m.filing_number ?? null,
          assignedStaffIds: toJson(m.assigned_staff_ids),
          metadata: toJson(m.metadata),
        })),
        skipDuplicates: true,
      });
    }

    const tasks = await fetchRows(mysql, 'tasks');
    if (tasks.length) {
      await practiceDb.task.createMany({
        data: tasks.map((t) => ({
          id: t.id,
          tenantId: t.tenant_id,
          matterId: t.matter_id ?? null,
          assignedToUserId: t.assigned_to_user_id ?? null,
          assignedEmployeeId: t.assigned_employee_id ?? null,
          clientVisible: toBool(t.client_visible),
          title: t.title,
          description: t.description ?? null,
          priority: t.priority || 'MED',
          status: t.status || 'OPEN',
          dueDate: t.due_date ? new Date(t.due_date) : null,
        })),
        skipDuplicates: true,
      });
    }

    const appointments = await fetchRows(mysql, 'appointments');
    if (appointments.length) {
      await practiceDb.appointment.createMany({
        data: appointments.map((a) => ({
          id: a.id,
          tenantId: a.tenant_id,
          clientId: a.client_id ?? null,
          matterId: a.matter_id ?? null,
          leadId: a.lead_id ?? null,
          applicationType: a.application_type || 'NOT_SURE',
          referenceNumber: a.reference_number ?? null,
          consultationType: a.consultation_type || 'VIDEO',
          consultationFee: a.consultation_fee ?? 0,
          paymentStatus: a.payment_status || 'UNPAID',
          invoiceId: a.invoice_id ?? null,
          paymentId: a.payment_id ?? null,
          meetingLink: a.meeting_link ?? null,
          bookingDetails: toJson(a.booking_details),
          proposedDateTime: a.proposed_date_time ? new Date(a.proposed_date_time) : null,
          proposedBy: a.proposed_by ?? null,
          rescheduleCount: a.reschedule_count ?? 0,
          reminderSentAt: a.reminder_sent_at ? new Date(a.reminder_sent_at) : null,
          appointmentType: a.appointment_type || 'CONSULT',
          dateTime: new Date(a.date_time),
          status: a.status || 'BOOKED',
          clientNote: a.client_note ?? null,
          uscisFormCode: a.uscis_form_code ?? null,
        })),
        skipDuplicates: true,
      });
    }

    // 3. billing_db
    const plans = await fetchRows(mysql, 'payment_plans');
    if (plans.length) {
      await billingDb.paymentPlan.createMany({
        data: plans.map((p) => ({
          id: p.id,
          tenantId: p.tenant_id,
          clientId: p.client_id,
          matterId: p.matter_id ?? null,
          totalAmount: p.total_amount,
          downPaymentAmount: p.down_payment_amount ?? 0,
          monthlyAmount: p.monthly_amount,
          numberOfMonths: p.number_of_months,
          billingDayOfMonth: p.billing_day_of_month ?? 1,
          billingStartDate: new Date(p.billing_start_date),
          endDate: p.end_date ? new Date(p.end_date) : null,
          autoChargeEnabled: toBool(p.auto_charge_enabled, false),
          lateFeeEnabled: toBool(p.late_fee_enabled, false),
          lateFeeAmount: p.late_fee_amount ?? null,
          status: p.status ?? 'ACTIVE',
          stripeCustomerId: p.stripe_customer_id ?? null,
          stripePaymentMethodId: p.stripe_payment_method_id ?? null,
          notes: p.notes ?? null,
        })),
        skipDuplicates: true,
      });
    }

    const invoices = await fetchRows(mysql, 'invoices');
    if (invoices.length) {
      await billingDb.invoice.createMany({
        data: invoices.map((i) => ({
          id: i.id,
          tenantId: i.tenant_id,
          clientId: i.client_id,
          matterId: i.matter_id ?? null,
          paymentPlanId: i.payment_plan_id ?? null,
          invoiceNumber: i.invoice_number ?? null,
          amount: i.amount,
          currency: i.currency ?? 'USD',
          status: i.status || 'DUE',
          dueDate: i.due_date ? new Date(i.due_date) : null,
          paidAt: i.paid_at ? new Date(i.paid_at) : null,
          lineItems: toJson(i.line_items),
          stripeInvoiceId: i.stripe_invoice_id ?? null,
          stripeCheckoutSessionId: i.stripe_checkout_session_id ?? null,
        })),
        skipDuplicates: true,
      });
    }

    const payments = await fetchRows(mysql, 'payments');
    if (payments.length) {
      await billingDb.payment.createMany({
        data: payments.map((p) => ({
          id: p.id,
          tenantId: p.tenant_id,
          invoiceId: p.invoice_id,
          paymentPlanId: p.payment_plan_id ?? null,
          amount: p.amount,
          status: p.status || 'SUCCESS',
          provider: p.provider ?? null,
          providerPaymentId: p.provider_payment_id ?? null,
          failureReason: p.failure_reason ?? null,
          paidAt: p.paid_at ? new Date(p.paid_at) : new Date(),
        })),
        skipDuplicates: true,
      });
    }

    // 4. communication_db
    const threads = await fetchRows(mysql, 'message_threads');
    if (threads.length) {
      await commDb.messageThread.createMany({
        data: threads.map((t) => ({
          subject: t.subject ?? null,
          createdAt: t.created_at || undefined,
          id: t.id,
          tenantId: t.tenant_id,
          clientId: t.client_id ?? null,
          matterId: t.matter_id ?? null,
        })),
        skipDuplicates: true,
      });
    }

    const messages = await fetchRows(mysql, 'messages');
    if (messages.length) {
      await commDb.message.createMany({
        data: messages.map((m) => ({
          id: m.id,
          tenantId: m.tenant_id,
          createdAt: m.created_at || undefined,
          threadId: m.thread_id,
          senderId: m.sender_id,
          senderType: m.sender_type || 'CLIENT',
          text: m.text,
          attachmentUrl: m.attachment_url ?? null,
          readAt: m.read_at ? new Date(m.read_at) : null,
        })),
        skipDuplicates: true,
      });
    }

    // Copy supplemental tables after all of their parent records are available.
    const customRoles = await fetchRows(mysql, 'custom_roles');
    await userDb.customRole.createMany({
      skipDuplicates: true,
      data: customRoles.map((r) => {
        if (!r.tenant_id) throw new Error('Custom role ' + r.id + ' needs an explicit firm assignment');
        return {
          id: r.id,
          tenantId: r.tenant_id,
          key: r.key,
          name: r.name,
          description: r.description,
          color: r.color,
          permissions: toJson(r.permissions) ?? [],
          createdAt: r.created_at || undefined,
        };
      }),
    });
    const audit = await fetchRows(mysql, 'audit_logs');
    await userDb.auditLog.createMany({
      skipDuplicates: true,
      data: audit.map((a) => ({
        id: a.id,
        tenantId: a.tenant_id,
        actorUserId: a.actor_user_id,
        actorRole: a.actor_role,
        action: a.action,
        entityType: a.entity_type,
        entityId: a.entity_id,
        metadata: toJson(a.metadata),
        createdAt: a.created_at || undefined,
      })),
    });
    const templates = await fetchRows(mysql, 'stage_templates');
    await practiceDb.stageTemplate.createMany({
      skipDuplicates: true,
      data: templates.map((s) => ({
        id: s.id,
        tenantId: s.tenant_id,
        matterTypeId: s.matter_type_id,
        sortOrder: s.sort_order,
        key: s.key,
        name: s.name,
        clientName: s.client_name || s.name,
        clientExplainer: s.client_explainer,
        slaDays: s.sla_days,
        createdAt: s.created_at || undefined,
      })),
    });
    const forms = await fetchRows(mysql, 'uscis_forms');
    await practiceDb.uSCISForm.createMany({
      skipDuplicates: true,
      data: forms.map((f) => ({
        id: f.id,
        code: f.code,
        name: f.name,
        description: f.description,
        fee: f.fee,
        editionDate: f.edition_date,
        lastCheckedAt: f.last_checked_at,
        relatedCaseTypes: toJson(f.related_case_types),
        pdfUrl: f.pdf_url,
        filingFeeUrl: f.filing_fee_url,
        instructionsUrl: f.instructions_url,
        onlineFilingAvailable: toBool(f.online_filing_available),
        createdAt: f.created_at || undefined,
      })),
    });
    const assignments = await fetchRows(mysql, 'case_assignments');
    await practiceDb.caseAssignment.createMany({
      skipDuplicates: true,
      data: assignments.map((a) => ({
        id: a.id,
        tenantId: a.tenant_id,
        matterId: a.matter_id,
        employeeId: a.employee_id,
        assignmentRole: a.assignment_role,
        status: a.status || 'ACTIVE',
        assignedAt: a.assigned_at || undefined,
        assignedBy: a.assigned_by,
      })),
    });
    const docs = await fetchRows(mysql, 'documents');
    await practiceDb.document.createMany({
      skipDuplicates: true,
      data: docs.map((d) => ({
        id: d.id,
        tenantId: d.tenant_id,
        matterId: d.matter_id,
        clientId: d.client_id,
        fileName: d.file_name,
        fileUrl: d.file_url,
        mimeType: d.mime_type,
        documentType: d.document_type,
        documentTypeOtherText: d.document_type_other_text,
        status: d.status || 'PENDING',
        staffComment: d.staff_comment,
        uploadedBy: d.uploaded_by || 'CLIENT',
        createdAt: d.created_at || undefined,
      })),
    });
    const intakes = await fetchRows(mysql, 'intake_responses');
    await practiceDb.intakeResponse.createMany({
      skipDuplicates: true,
      data: intakes.map((r) => ({
        id: r.id,
        tenantId: r.tenant_id,
        matterId: r.matter_id,
        clientId: r.client_id,
        stepKey: r.step_key,
        responses: toJson(r.responses),
        updatedAt: r.updated_at || new Date(),
      })),
    });
    const injuries = await fetchRows(mysql, 'injury_case_details');
    await practiceDb.injuryCaseDetail.createMany({
      skipDuplicates: true,
      data: injuries.map((i) => ({
        id: i.id,
        tenantId: i.tenant_id,
        matterId: i.matter_id,
        injuryCategory: i.injury_category,
        accidentDate: i.accident_date ? new Date(i.accident_date) : null,
        location: i.location,
        insuranceCompany: i.insurance_company,
        employerName: i.employer_name,
        medicalProvider: i.medical_provider,
        injurySummary: i.injury_summary,
        createdAt: i.created_at || undefined,
        updatedAt: i.updated_at || new Date(),
      })),
    });
    const reminders = await fetchRows(mysql, 'payment_reminders');
    await billingDb.paymentReminder.createMany({
      skipDuplicates: true,
      data: reminders.map((r) => ({
        id: r.id,
        tenantId: r.tenant_id,
        invoiceId: r.invoice_id,
        clientId: r.client_id,
        reminderType: r.reminder_type,
        scheduledDate: new Date(r.scheduled_date),
        sentAt: r.sent_at,
        status: r.status || 'PENDING',
        messageTemplate: r.message_template,
        createdAt: r.created_at || undefined,
      })),
    });
    const notifications = await fetchRows(mysql, 'notifications');
    await commDb.notification.createMany({
      skipDuplicates: true,
      data: notifications.map((n) => ({
        id: n.id,
        tenantId: n.tenant_id,
        recipientType: n.recipient_type,
        recipientId: n.recipient_id,
        type: n.type,
        title: n.title,
        description: n.description,
        link: n.link,
        readAt: n.read_at,
        createdAt: n.created_at || undefined,
      })),
    });
    console.log(
      `[ETL Complete] Migrated tenants=${tenants.length}, clients=${clients.length}, matters=${matters.length}, invoices=${invoices.length}, messages=${messages.length}`,
    );
  } finally {
    await mysql.end();
    await Promise.all([
      userDb.$disconnect(),
      practiceDb.$disconnect(),
      commDb.$disconnect(),
      billingDb.$disconnect(),
    ]);
  }
}

main().catch((err) => {
  console.error('ETL failed:', err);
  process.exit(1);
});
