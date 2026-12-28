import dotenv from 'dotenv';
import { pathToFileURL } from 'node:url';
import ensureClientSyncSchema from '../src/config/schemaSync.js';
import { hashPassword } from '../src/controllers/authController.js';
import { seedPracticeMatters } from './seed_all_practices.js';
import {
  sequelize,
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
} from '../src/models/index.js';

dotenv.config();

const TENANT_ID = '00000000-0000-0000-0000-000000000001';

export async function runSeed() {
  console.log('[Seed] Syncing models with MySQL database...');
  await sequelize.sync();

    console.log('[Seed] Seeding rich legal practice dataset...');

    // 1. TENANT
    const [tenant] = await Tenant.findOrCreate({
      where: { id: TENANT_ID },
      defaults: {
        id: TENANT_ID,
        name: 'Practice Portal& Practice Management Portal',
        subdomain: 'portal',
        primary_color: '#1e3a5f',
        secondary_color: '#0f2744',
        contact_email: 'contact@practiceportal.com',
        phone: '+1 (555) 234-5678',
        address: '123 Justice Way, Suite 400, New York, NY 10001',
        time_zone: 'America/New_York',
        enabled_modules: [
          'GREEN_CARD',
          'CITIZENSHIP',
          'TPS',
          'FAMILY_PETITION',
          'ASYLUM',
          'PERSONAL_INJURY',
        ],
      },
    });
    console.log(`[Seed] ✅ Tenant ready: ${tenant.name}`);

    // 2. STAFF PROFILES & USERS
    const staffProfilesData = [
      {
        email: 'admin@practiceportal.com',
        full_name: 'Managing Partner',
        role: 'SUPER_ADMIN',
        phone: '+1 (555) 234-5681',
        password_hash: 'ef8f8df855365a6473805a909ebd1c7b583f246e9da259a0bf3d38a608aa5aa5cdec028ee3cc2ec2104a99f96fa9701b8f639e04198bf7cc2ba8e1295eecd721', // admin123
      },
      {
        email: 'attorney@practiceportal.com',
        full_name: 'Dawit Mengistu, Esq.',
        role: 'ATTORNEY',
        phone: '+1 (555) 234-5679',
        password_hash: '0816e08eb96522653a09f1ec144ff5f1a095d7185a488aeeb636eb4cdb3ab5b0b8bccd0919ca23f7352b50f494bfa2be1c66a68bb5b4b2e25a1bd8b765bc7bfc', // attorney123
      },
      {
        email: 'elena.rostova@practiceportal.com',
        full_name: 'Elena Rostova, Esq.',
        role: 'ATTORNEY',
        phone: '+1 (555) 234-5680',
        password_hash: '0816e08eb96522653a09f1ec144ff5f1a095d7185a488aeeb636eb4cdb3ab5b0b8bccd0919ca23f7352b50f494bfa2be1c66a68bb5b4b2e25a1bd8b765bc7bfc', // attorney123
      },
      {
        email: 'sarah.paralegal@practiceportal.com',
        full_name: 'Sarah Jenkins (Paralegal)',
        role: 'PARALEGAL',
        phone: '+1 (555) 234-5682',
        password_hash: '74a81fbc8fe997aa9f8fbc15e049c505b0b8c657fb6461786fc730051c058de229de832255d84fe6ef633812d642f2f4160515a2abe04891cfe959b3316ac9a1', // staff123
      },
    ];

    const staffProfiles = [];
    for (const p of staffProfilesData) {
      const [prof, created] = await Profile.findOrCreate({
        where: { email: p.email },
        defaults: { ...p, tenant_id: tenant.id },
      });
      if (!created && p.password_hash) {
        await prof.update({ password_hash: p.password_hash, role: p.role, full_name: p.full_name });
      }
      staffProfiles.push(prof);
    }
    const leadAttorney = staffProfiles[1];

    // 3. EMPLOYEES
    const employeesData = [
      {
        full_name: 'Sara Tadesse',
        email: 'staff@practiceportal.com',
        role: 'PARALEGAL',
        department: 'Immigration Law',
        status: 'ACTIVE',
      },
      {
        full_name: 'Marcus Vance',
        email: 'marcus.v@practiceportal.com',
        role: 'INTAKE_SPECIALIST',
        department: 'Client Intake',
        status: 'ACTIVE',
      },
      {
        full_name: 'Amina Yusuf',
        email: 'amina.y@practiceportal.com',
        role: 'CASE_MANAGER',
        department: 'Litigation & Personal Injury',
        status: 'ACTIVE',
      },
      {
        full_name: 'David Chen',
        email: 'david.c@practiceportal.com',
        role: 'BILLING_STAFF',
        department: 'Finance & Billing',
        status: 'ACTIVE',
      },
      {
        full_name: 'Carlos Mendez',
        email: 'carlos.m@practiceportal.com',
        role: 'PARALEGAL',
        department: 'Asylum & TPS',
        status: 'ACTIVE',
      },
    ];

    const employees = [];
    for (const e of employeesData) {
      const [emp] = await Employee.findOrCreate({
        where: { email: e.email },
        defaults: { ...e, tenant_id: tenant.id },
      });
      employees.push(emp);
    }
    console.log(`[Seed] ✅ Seeded ${employees.length} employees`);

    // 4. CLIENTS
    const clientsData = [
      {
        full_name: 'Johnathan Doe',
        email: 'client.john@example.com',
        phone: '+1 (555) 987-6543',
        verified_email: true,
        verified_phone: true,
      },
      {
        full_name: 'Fatima Al-Mansoor',
        email: 'fatima.almansoor@example.com',
        phone: '+1 (555) 876-5432',
        verified_email: true,
        verified_phone: true,
      },
      {
        full_name: 'Mateo Hernandez',
        email: 'mateo.hernandez@example.com',
        phone: '+1 (555) 765-4321',
        verified_email: true,
        verified_phone: false,
      },
      {
        full_name: 'Beatrice Dubois',
        email: 'beatrice.dubois@example.com',
        phone: '+1 (555) 654-3210',
        verified_email: true,
        verified_phone: true,
      },
      {
        full_name: 'Kofi Mensah',
        email: 'kofi.mensah@example.com',
        phone: '+1 (555) 543-2109',
        verified_email: false,
        verified_phone: true,
      },
      {
        full_name: 'Ananya Sharma',
        email: 'ananya.sharma@example.com',
        phone: '+1 (555) 432-1098',
        verified_email: true,
        verified_phone: true,
      },
      {
        full_name: 'Samuel Berhe',
        email: 'samuel.berhe@example.com',
        phone: '+1 (555) 321-0987',
        verified_email: true,
        verified_phone: true,
      },
      {
        full_name: 'Elena Gomez',
        email: 'elena.gomez@example.com',
        phone: '+1 (555) 210-9876',
        verified_email: true,
        verified_phone: false,
      },
    ];

    const clients = [];
    const defaultClientPasswordHash = hashPassword('client123');
    for (const c of clientsData) {
      const [cli] = await Client.findOrCreate({
        where: { email: c.email },
        defaults: { ...c, tenant_id: tenant.id, password_hash: defaultClientPasswordHash },
      });
      if (!cli.password_hash) {
        await cli.update({ password_hash: defaultClientPasswordHash });
      }
      clients.push(cli);
    }
    console.log(`[Seed] ✅ Seeded ${clients.length} clients (default password: client123)`);

    // 5. LEADS
    const leadsData = [
      {
        full_name: 'Maria Rodriguez',
        email: 'lead.maria@example.com',
        phone: '+1 (555) 345-6789',
        source: 'Website Intake Form',
        case_type: 'ASYLUM',
        status: 'NEW',
        notes: 'Requested urgent consultation regarding affirmative asylum process and work authorization.',
      },
      {
        full_name: 'Li Wei Zhang',
        email: 'liwei.zhang@example.com',
        phone: '+1 (555) 456-7890',
        source: 'Google Search',
        case_type: 'GREEN_CARD',
        status: 'CONTACTED',
        notes: 'Inquiring about EB-2 National Interest Waiver eligibility and publication citations.',
      },
      {
        full_name: 'Ibrahim Diallo',
        email: 'ibrahim.diallo@example.com',
        phone: '+1 (555) 567-8901',
        source: 'Referral',
        case_type: 'TPS',
        status: 'CONSULT_SCHEDULED',
        notes: 'Seeking re-registration assistance and travel authorization advance parole.',
      },
      {
        full_name: 'Olga Fedorova',
        email: 'olga.fedorova@example.com',
        phone: '+1 (555) 678-9012',
        source: 'Phone Inquiry',
        case_type: 'CITIZENSHIP',
        status: 'CONTACTED',
        notes: 'Has held LPR status for 5 years, ready to prepare Form N-400 naturalization package.',
      },
      {
        full_name: 'Darius Washington',
        email: 'darius.w@example.com',
        phone: '+1 (555) 789-0123',
        source: 'Website Intake Form',
        case_type: 'PERSONAL_INJURY',
        status: 'NEW',
        notes: 'Rear-ended by commercial truck on Queens Blvd. Suffered cervical disc herniation.',
      },
      {
        full_name: 'Alejandro Morales',
        email: 'alejandro.m@example.com',
        phone: '+1 (555) 890-1234',
        source: 'Community Outreach',
        case_type: 'FAMILY_PETITION',
        status: 'RETAINED',
        notes: 'Seeking petition for elderly parents living abroad under immediate relative classification.',
      },
    ];

    const leads = [];
    for (const l of leadsData) {
      const [ld] = await Lead.findOrCreate({
        where: { email: l.email },
        defaults: { ...l, tenant_id: tenant.id },
      });
      leads.push(ld);
    }
    console.log(`[Seed] ✅ Seeded ${leads.length} leads`);

    // 6. MATTERS
    const mattersData = [
      {
        client_id: clients[0].id,
        title: 'Johnathan Doe - Marriage Green Card Petition',
        case_type: 'GREEN_CARD',
        stage: 'PREP',
        assigned_staff_ids: [leadAttorney.id],
      },
      {
        client_id: clients[1].id,
        title: 'Fatima Al-Mansoor - Affirmative Asylum Application',
        case_type: 'ASYLUM',
        stage: 'REVIEW',
        assigned_staff_ids: [leadAttorney.id],
      },
      {
        client_id: clients[2].id,
        title: 'Mateo Hernandez - Commercial Truck Collision Injury',
        case_type: 'PERSONAL_INJURY',
        stage: 'FILED',
        assigned_staff_ids: [staffProfiles[1].id],
      },
      {
        client_id: clients[3].id,
        title: 'Beatrice Dubois - N-400 Naturalization & Interview Prep',
        case_type: 'CITIZENSHIP',
        stage: 'DECISION',
        assigned_staff_ids: [leadAttorney.id],
      },
      {
        client_id: clients[4].id,
        title: 'Kofi Mensah - TPS Re-Registration & EAD Renewal',
        case_type: 'TPS',
        stage: 'INTAKE',
        assigned_staff_ids: [leadAttorney.id],
      },
      {
        client_id: clients[5].id,
        title: 'Ananya Sharma - I-130 Sibling Preference Petition',
        case_type: 'FAMILY_PETITION',
        stage: 'PREP',
        assigned_staff_ids: [staffProfiles[1].id],
      },
      {
        client_id: clients[6].id,
        title: 'Samuel Berhe - EB-2 NIW Physician Petition',
        case_type: 'GREEN_CARD',
        stage: 'FILED',
        assigned_staff_ids: [leadAttorney.id],
      },
      {
        client_id: clients[7].id,
        title: 'Elena Gomez - Pedestrian Crosswalk Injury Claim',
        case_type: 'PERSONAL_INJURY',
        stage: 'INTAKE',
        assigned_staff_ids: [staffProfiles[1].id],
      },
    ];

    const matters = [];
    for (const m of mattersData) {
      const [mat] = await Matter.findOrCreate({
        where: { title: m.title },
        defaults: { ...m, tenant_id: tenant.id },
      });
      matters.push(mat);
    }
    console.log(`[Seed] ✅ Seeded ${matters.length} active legal matters`);

    // 7. CASE ASSIGNMENTS
    const assignmentsData = [
      { matter_id: matters[0].id, employee_id: employees[0].id, assignment_role: 'PARALEGAL' },
      { matter_id: matters[1].id, employee_id: employees[4].id, assignment_role: 'PARALEGAL' },
      { matter_id: matters[2].id, employee_id: employees[2].id, assignment_role: 'CASE_MANAGER' },
      { matter_id: matters[3].id, employee_id: employees[0].id, assignment_role: 'PARALEGAL' },
      { matter_id: matters[4].id, employee_id: employees[4].id, assignment_role: 'PARALEGAL' },
      { matter_id: matters[5].id, employee_id: employees[1].id, assignment_role: 'INTAKE_SPECIALIST' },
      { matter_id: matters[6].id, employee_id: employees[0].id, assignment_role: 'PARALEGAL' },
      { matter_id: matters[7].id, employee_id: employees[2].id, assignment_role: 'CASE_MANAGER' },
    ];

    for (const a of assignmentsData) {
      await CaseAssignment.findOrCreate({
        where: { matter_id: a.matter_id, employee_id: a.employee_id },
        defaults: { ...a, tenant_id: tenant.id, status: 'ACTIVE' },
      });
    }

    // 8. TASKS
    const tasksData = [
      {
        matter_id: matters[0].id,
        assigned_employee_id: employees[0].id,
        assigned_to_user_id: leadAttorney.id,
        title: 'Review I-130 and I-485 supporting documents',
        description: 'Verify translation certs for marriage certificate and birth certificate.',
        priority: 'HIGH',
        status: 'OPEN',
        due_date: new Date(Date.now() + 4 * 86400000),
      },
      {
        matter_id: matters[1].id,
        assigned_employee_id: employees[4].id,
        assigned_to_user_id: leadAttorney.id,
        title: 'Compile country condition reports for asylum declaration',
        description: 'Gather Amnesty International & State Dept reports validating applicant fears.',
        priority: 'HIGH',
        status: 'OPEN',
        due_date: new Date(Date.now() + 2 * 86400000),
      },
      {
        matter_id: matters[2].id,
        assigned_employee_id: employees[2].id,
        assigned_to_user_id: staffProfiles[1].id,
        title: 'Request certified police collision report & MRI imaging CD',
        description: 'Contact NYPD Highway Safety Division and Mount Sinai Radiology.',
        priority: 'HIGH',
        status: 'OPEN',
        due_date: new Date(Date.now() + 3 * 86400000),
      },
      {
        matter_id: matters[3].id,
        assigned_employee_id: employees[0].id,
        assigned_to_user_id: leadAttorney.id,
        title: 'Conduct mock USCIS naturalization interview',
        description: 'Review 100 civics questions, English reading/writing, and N-400 answers.',
        priority: 'MED',
        status: 'OPEN',
        due_date: new Date(Date.now() + 5 * 86400000),
      },
      {
        matter_id: matters[4].id,
        assigned_employee_id: employees[4].id,
        assigned_to_user_id: leadAttorney.id,
        title: 'Complete Form I-821 and Form I-765 for TPS renewal',
        description: 'Ensure fee waiver eligibility or prepare filing check.',
        priority: 'MED',
        status: 'OPEN',
        due_date: new Date(Date.now() + 6 * 86400000),
      },
      {
        matter_id: matters[6].id,
        assigned_employee_id: employees[0].id,
        assigned_to_user_id: leadAttorney.id,
        title: 'Draft expert recommendation letters for NIW petition',
        description: 'Finalize 5 independent peer review letters highlighting clinical research impact.',
        priority: 'HIGH',
        status: 'OPEN',
        due_date: new Date(Date.now() + 8 * 86400000),
      },
      {
        matter_id: matters[7].id,
        assigned_employee_id: employees[2].id,
        assigned_to_user_id: staffProfiles[1].id,
        title: 'Send formal preservation of evidence spoliation letter',
        description: 'Demand surveillance camera footage from adjacent commercial storefronts.',
        priority: 'HIGH',
        status: 'OPEN',
        due_date: new Date(Date.now() + 1 * 86400000),
      },
      {
        matter_id: matters[0].id,
        assigned_employee_id: employees[0].id,
        assigned_to_user_id: leadAttorney.id,
        title: 'Obtain Form I-693 sealed medical examination',
        description: 'Ensure client visited certified civil surgeon and has sealed envelope.',
        priority: 'LOW',
        status: 'DONE',
        due_date: new Date(Date.now() - 3 * 86400000),
      },
    ];

    for (const t of tasksData) {
      await Task.findOrCreate({
        where: { title: t.title },
        defaults: { ...t, tenant_id: tenant.id },
      });
    }
    console.log(`[Seed] ✅ Seeded ${tasksData.length} legal tasks`);

    // 9. APPOINTMENTS
    const now = new Date();
    const todayMorning = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 10, 30, 0);
    const todayAfternoon = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 14, 0, 0);

    const appointmentsData = [
      {
        client_id: clients[0].id,
        matter_id: matters[0].id,
        application_type: 'GREEN_CARD',
        appointment_type: 'DOC_REVIEW',
        date_time: todayMorning,
        status: 'BOOKED',
        client_note: 'Final document signing and passport photo verification.',
      },
      {
        client_id: clients[2].id,
        matter_id: matters[2].id,
        application_type: 'PERSONAL_INJURY',
        appointment_type: 'CONSULT',
        date_time: todayAfternoon,
        status: 'BOOKED',
        client_note: 'Review insurance policy limits and medical treatment progress.',
      },
      {
        lead_id: leads[0].id,
        application_type: 'ASYLUM',
        appointment_type: 'CONSULT',
        date_time: new Date(Date.now() + 1 * 86400000 + 3600000 * 11),
        status: 'BOOKED',
        client_note: 'Initial consultation on affirmative asylum application process.',
      },
      {
        client_id: clients[1].id,
        matter_id: matters[1].id,
        application_type: 'ASYLUM',
        appointment_type: 'FOLLOW_UP',
        date_time: new Date(Date.now() + 2 * 86400000 + 3600000 * 15),
        status: 'BOOKED',
        client_note: 'Follow-up on declaration draft revisions.',
      },
      {
        client_id: clients[3].id,
        matter_id: matters[3].id,
        application_type: 'CITIZENSHIP',
        appointment_type: 'DOC_REVIEW',
        date_time: new Date(Date.now() + 4 * 86400000 + 3600000 * 13),
        status: 'BOOKED',
        client_note: 'Pre-interview dress rehearsal and naturalization questionnaire walkthrough.',
      },
      {
        client_id: clients[6].id,
        matter_id: matters[6].id,
        application_type: 'GREEN_CARD',
        appointment_type: 'FOLLOW_UP',
        date_time: new Date(Date.now() + 5 * 86400000 + 3600000 * 16),
        status: 'BOOKED',
        client_note: 'Review final petition index and exhibit compilation.',
      },
      {
        client_id: clients[4].id,
        matter_id: matters[4].id,
        application_type: 'TPS',
        appointment_type: 'CONSULT',
        date_time: new Date(Date.now() - 2 * 86400000 + 3600000 * 10),
        status: 'COMPLETED',
        client_note: 'Initial intake completed and eligibility confirmed.',
      },
    ];

    for (const apt of appointmentsData) {
      await Appointment.findOrCreate({
        where: {
          date_time: apt.date_time,
          application_type: apt.application_type,
        },
        defaults: { ...apt, tenant_id: tenant.id },
      });
    }
    console.log(`[Seed] ✅ Seeded ${appointmentsData.length} appointments`);

    // 10. INVOICES & PAYMENT PLANS
    const invoicesData = [
      {
        client_id: clients[0].id,
        matter_id: matters[0].id,
        invoice_number: 'INV-2026-001',
        amount: 2500.0,
        currency: 'USD',
        status: 'DUE',
        due_date: new Date(Date.now() + 14 * 86400000),
        line_items: [
          { description: 'Attorney Legal Representation Fee (I-130 / I-485)', amount: 2000.0 },
          { description: 'Biometrics and Case Filing Preparation', amount: 500.0 },
        ],
      },
      {
        client_id: clients[1].id,
        matter_id: matters[1].id,
        invoice_number: 'INV-2026-002',
        amount: 3200.0,
        currency: 'USD',
        status: 'PAID',
        paid_at: new Date(Date.now() - 5 * 86400000),
        due_date: new Date(Date.now() - 3 * 86400000),
        line_items: [
          { description: 'Asylum Application Retainer Fee', amount: 2500.0 },
          { description: 'Country Conditions Research and Expert Compilation', amount: 700.0 },
        ],
      },
      {
        client_id: clients[3].id,
        matter_id: matters[3].id,
        invoice_number: 'INV-2026-003',
        amount: 1200.0,
        currency: 'USD',
        status: 'OVERDUE',
        due_date: new Date(Date.now() - 8 * 86400000),
        line_items: [
          { description: 'N-400 Preparation & Interview Appearance', amount: 1200.0 },
        ],
      },
      {
        client_id: clients[6].id,
        matter_id: matters[6].id,
        invoice_number: 'INV-2026-004',
        amount: 4500.0,
        currency: 'USD',
        status: 'DUE',
        due_date: new Date(Date.now() + 21 * 86400000),
        line_items: [
          { description: 'EB-2 NIW Professional Brief Drafting', amount: 3500.0 },
          { description: 'Evidence Indexing and Recommendation Letters Revision', amount: 1000.0 },
        ],
      },
      {
        client_id: clients[5].id,
        matter_id: matters[5].id,
        invoice_number: 'INV-2026-005',
        amount: 1500.0,
        currency: 'USD',
        status: 'DUE',
        due_date: new Date(Date.now() + 10 * 86400000),
        line_items: [
          { description: 'Family Preference Immigrant Visa Petition Retainer', amount: 1500.0 },
        ],
      },
    ];

    const invoices = [];
    for (const inv of invoicesData) {
      const [invoice] = await Invoice.findOrCreate({
        where: { invoice_number: inv.invoice_number },
        defaults: { ...inv, tenant_id: tenant.id },
      });
      invoices.push(invoice);
    }

    // Payment Plan for Johnathan Doe
    await PaymentPlan.findOrCreate({
      where: { client_id: clients[0].id, matter_id: matters[0].id },
      defaults: {
        tenant_id: tenant.id,
        client_id: clients[0].id,
        matter_id: matters[0].id,
        total_amount: 2500.0,
        down_payment_amount: 500.0,
        monthly_amount: 500.0,
        number_of_months: 4,
        billing_day_of_month: 15,
        billing_start_date: new Date(),
        status: 'ACTIVE',
        auto_charge_enabled: true,
      },
    });

    // Payment record for Fatima Al-Mansoor
    await Payment.findOrCreate({
      where: { invoice_id: invoices[1].id },
      defaults: {
        tenant_id: tenant.id,
        invoice_id: invoices[1].id,
        amount: 3200.0,
        status: 'SUCCESS',
        provider: 'STRIPE',
        provider_payment_id: 'pi_3M92837482910',
        paid_at: new Date(Date.now() - 5 * 86400000),
      },
    });

    // Payment reminder for overdue invoice
    await PaymentReminder.findOrCreate({
      where: { invoice_id: invoices[2].id },
      defaults: {
        tenant_id: tenant.id,
        invoice_id: invoices[2].id,
        client_id: clients[3].id,
        reminder_type: 'OVERDUE_NOTICE',
        scheduled_date: new Date(Date.now() - 2 * 86400000),
        status: 'SENT',
        sent_at: new Date(Date.now() - 2 * 86400000),
        message_template: 'Automated notice sent for overdue invoice INV-2026-003.',
      },
    });
    console.log(`[Seed] ✅ Seeded ${invoices.length} invoices, payment plans, and transactions`);

    // 11. DOCUMENTS
    const docsData = [
      {
        client_id: clients[0].id,
        matter_id: matters[0].id,
        file_name: 'Passport_Copy_Johnathan_Doe.pdf',
        file_url: '/uploads/Passport_Copy_Johnathan_Doe.pdf',
        document_type: 'PASSPORT',
        status: 'APPROVED',
        mime_type: 'application/pdf',
        uploaded_by: 'CLIENT',
      },
      {
        client_id: clients[0].id,
        matter_id: matters[0].id,
        file_name: 'Marriage_Certificate_Certified.pdf',
        file_url: '/uploads/Marriage_Certificate_Certified.pdf',
        document_type: 'MARRIAGE_CERTIFICATE',
        status: 'APPROVED',
        mime_type: 'application/pdf',
        uploaded_by: 'CLIENT',
      },
      {
        client_id: clients[1].id,
        matter_id: matters[1].id,
        file_name: 'Asylum_Personal_Declaration_Draft_v2.pdf',
        file_url: '/uploads/Asylum_Personal_Declaration_Draft_v2.pdf',
        document_type: 'AFFIDAVITS',
        status: 'PENDING',
        mime_type: 'application/pdf',
        uploaded_by: 'STAFF',
      },
      {
        client_id: clients[2].id,
        matter_id: matters[2].id,
        file_name: 'NYPD_Police_Accident_Report_MV104.pdf',
        file_url: '/uploads/NYPD_Police_Accident_Report_MV104.pdf',
        document_type: 'POLICE_REPORTS',
        status: 'APPROVED',
        mime_type: 'application/pdf',
        uploaded_by: 'STAFF',
      },
      {
        client_id: clients[2].id,
        matter_id: matters[2].id,
        file_name: 'MRI_Lumbar_Spine_Mount_Sinai.pdf',
        file_url: '/uploads/MRI_Lumbar_Spine_Mount_Sinai.pdf',
        document_type: 'MEDICAL_RECORDS',
        status: 'APPROVED',
        mime_type: 'application/pdf',
        uploaded_by: 'CLIENT',
      },
      {
        client_id: clients[3].id,
        matter_id: matters[3].id,
        file_name: 'IRS_Tax_Transcripts_Past_5_Years.pdf',
        file_url: '/uploads/IRS_Tax_Transcripts_Past_5_Years.pdf',
        document_type: 'FINANCIAL_DOCUMENTS',
        status: 'APPROVED',
        mime_type: 'application/pdf',
        uploaded_by: 'CLIENT',
      },
      {
        client_id: clients[4].id,
        matter_id: matters[4].id,
        file_name: 'Previous_TPS_Approval_Notice_I797.pdf',
        file_url: '/uploads/Previous_TPS_Approval_Notice_I797.pdf',
        document_type: 'IMMIGRATION_NOTICE',
        status: 'NEEDS_REVISION',
        staff_comment: 'Scan is blurry on bottom margin; please re-upload in high resolution.',
        mime_type: 'application/pdf',
        uploaded_by: 'CLIENT',
      },
    ];

    for (const d of docsData) {
      await Document.findOrCreate({
        where: { file_name: d.file_name, client_id: d.client_id },
        defaults: { ...d, tenant_id: tenant.id },
      });
    }
    console.log(`[Seed] ✅ Seeded ${docsData.length} legal documents`);

    // 12. MESSAGE THREADS & MESSAGES
    const [thread1] = await MessageThread.findOrCreate({
      where: { client_id: clients[0].id, matter_id: matters[0].id },
      defaults: {
        tenant_id: tenant.id,
        client_id: clients[0].id,
        matter_id: matters[0].id,
        title: 'Marriage Green Card Packet Status',
      },
    });

    const messagesThread1 = [
      {
        thread_id: thread1.id,
        sender_type: 'CLIENT',
        sender_id: clients[0].id,
        text: 'Hello Attorney Mengistu, I uploaded the joint bank account statements and certified marriage certificate.',
      },
      {
        thread_id: thread1.id,
        sender_type: 'STAFF',
        sender_id: leadAttorney.id,
        text: 'Excellent Johnathan, our paralegal Sara is verifying the translation seal and we will review the packet today.',
      },
    ];

    for (const m of messagesThread1) {
      await Message.findOrCreate({
        where: { thread_id: m.thread_id, text: m.text },
        defaults: { ...m, tenant_id: tenant.id },
      });
    }

    // 13. PERSONAL INJURY CASE DETAILS
    await InjuryCaseDetail.findOrCreate({
      where: { matter_id: matters[2].id },
      defaults: {
        tenant_id: tenant.id,
        matter_id: matters[2].id,
        injury_category: 'AUTO_ACCIDENT',
        accident_date: '2026-09-15',
        location: 'Queens Blvd & 48th Street, Queens, NY',
        insurance_company: 'Travelers Commercial (Policy #TRV-88219)',
        employer_name: 'Metropolitan Logistics Inc',
        medical_provider: 'Mount Sinai Queens Orthopedics',
        injury_summary: 'C5-C6 cervical disc herniation with radiculopathy and severe lumbar strain.',
      },
    });

    // 14. INTAKE RESPONSES
    await IntakeResponse.findOrCreate({
      where: { client_id: clients[0].id, step_key: 'personal_info' },
      defaults: {
        tenant_id: tenant.id,
        client_id: clients[0].id,
        matter_id: matters[0].id,
        step_key: 'personal_info',
        responses: {
          current_address: '450 West 42nd St, Apt 12B, New York, NY 10036',
          dob: '1992-06-15',
          country_of_birth: 'Canada',
          citizenship: 'Canadian',
          us_entry_date: '2023-01-10',
          entry_status: 'TN-1 Visa',
        },
      },
    });

    // 15. EXPANDED USCIS FORMS
    const uscisFormsData = [
      {
        code: 'I-130',
        name: 'Petition for Alien Relative',
        description: 'Used by a U.S. citizen or permanent resident to establish relationship to foreign citizen.',
        instructions_url: 'https://www.uscis.gov/i-130',
        online_filing_available: true,
        related_case_types: ['GREEN_CARD', 'FAMILY_PETITION'],
      },
      {
        code: 'I-485',
        name: 'Application to Register Permanent Residence or Adjust Status',
        description: 'Used by a person in the U.S. to apply for lawful permanent resident status.',
        instructions_url: 'https://www.uscis.gov/i-485',
        online_filing_available: false,
        related_case_types: ['GREEN_CARD', 'ASYLUM'],
      },
      {
        code: 'N-400',
        name: 'Application for Naturalization',
        description: 'Used by eligible lawful permanent residents to apply for U.S. citizenship.',
        instructions_url: 'https://www.uscis.gov/n-400',
        online_filing_available: true,
        related_case_types: ['CITIZENSHIP'],
      },
      {
        code: 'I-589',
        name: 'Application for Asylum and Withholding of Removal',
        description: 'Used to apply for affirmative or defensive asylum in the United States.',
        instructions_url: 'https://www.uscis.gov/i-589',
        online_filing_available: true,
        related_case_types: ['ASYLUM'],
      },
      {
        code: 'I-765',
        name: 'Application for Employment Authorization',
        description: 'Used by certain foreign nationals who are in the U.S. to request employment authorization.',
        instructions_url: 'https://www.uscis.gov/i-765',
        online_filing_available: true,
        related_case_types: ['GREEN_CARD', 'ASYLUM', 'TPS'],
      },
      {
        code: 'I-131',
        name: 'Application for Travel Document',
        description: 'Used to apply for re-entry permit, refugee travel document, or advance parole.',
        instructions_url: 'https://www.uscis.gov/i-131',
        online_filing_available: true,
        related_case_types: ['GREEN_CARD', 'ASYLUM', 'TPS'],
      },
      {
        code: 'I-821',
        name: 'Application for Temporary Protected Status',
        description: 'Used by eligible nationals of designated countries to register or re-register for TPS.',
        instructions_url: 'https://www.uscis.gov/i-821',
        online_filing_available: true,
        related_case_types: ['TPS'],
      },
      {
        code: 'I-864',
        name: 'Affidavit of Support Under Section 213A of the INA',
        description: 'Legally enforceable contract showing sponsoring relative has adequate financial resources.',
        instructions_url: 'https://www.uscis.gov/i-864',
        online_filing_available: false,
        related_case_types: ['GREEN_CARD', 'FAMILY_PETITION'],
      },
    ];

    for (const f of uscisFormsData) {
      await USCISForm.findOrCreate({
        where: { code: f.code },
        defaults: f,
      });
    }

    // 16. AUDIT LOGS
    const auditLogsData = [
      {
        action: 'matter.created',
        entity_type: 'matter',
        entity_id: matters[0].id,
        metadata: { title: matters[0].title, case_type: matters[0].case_type },
      },
      {
        action: 'matter.stage_changed',
        entity_type: 'matter',
        entity_id: matters[1].id,
        metadata: { from: 'INTAKE', to: 'REVIEW' },
      },
      {
        action: 'document.uploaded',
        entity_type: 'document',
        entity_id: docsData[0].file_name,
        metadata: { client: clients[0].full_name, file: docsData[0].file_name },
      },
      {
        action: 'appointment.scheduled',
        entity_type: 'appointment',
        entity_id: appointmentsData[0].appointment_type,
        metadata: { client: clients[0].full_name, type: appointmentsData[0].appointment_type },
      },
    ];

    for (const log of auditLogsData) {
      await AuditLog.create({
        ...log,
        tenant_id: tenant.id,
        user_id: leadAttorney.id,
      });
    }

    // 17. Seed 8 canonical practices, 72 matter types & 643 workflow stages
    console.log('[Seed] Syncing 8 canonical practices, matter types, and stages...');
    await ensureClientSyncSchema();

    // 18. Seed matters for all 8 practices
    console.log('[Seed] Seeding sample matters across all 8 practices...');
    await seedPracticeMatters();

    console.log('[Seed] 🚀 All comprehensive demo data seeded successfully!');
}

const isDirectRun =
  process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href;

if (isDirectRun) {
  runSeed()
    .then(() => process.exit(0))
    .catch((err) => {
      console.error('[Seed ❌ Error]', err);
      process.exit(1);
    });
}
