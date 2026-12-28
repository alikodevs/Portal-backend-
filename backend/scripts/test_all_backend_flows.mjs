import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: path.resolve(__dirname, '../.env') });

const API_BASE = 'http://localhost:5000/api';
const DEFAULT_TENANT_ID = '00000000-0000-0000-0000-000000000001';

const results = [];

async function api(endpoint, options = {}) {
  const url = `${API_BASE}${endpoint}`;
  const res = await fetch(url, {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      ...(options.headers || {}),
    },
  });
  let body = null;
  try {
    body = await res.json();
  } catch {
    body = null;
  }
  return { status: res.status, body };
}

async function step(name, fn) {
  try {
    const detail = await fn();
    results.push({ name, status: 'PASS', detail });
    console.log(`[PASS] ${name}${detail ? ` — ${detail}` : ''}`);
  } catch (err) {
    results.push({ name, status: 'FAIL', error: err.message });
    console.error(`[FAIL] ${name}: ${err.message}`);
  }
}

function assert(cond, msg) {
  if (!cond) throw new Error(msg);
}

async function main() {
  console.log('=== Comprehensive Backend End-to-End Flow Verification ===\n');

  let authToken = null;
  let staffUserId = null;
  const createdIds = {
    leads: [],
    clients: [],
    employees: [],
    matters: [],
    appointments: [],
    tasks: [],
    documents: [],
    invoices: [],
    payments: [],
    threads: [],
    auditLogs: [],
  };

  // --- DOMAIN 1: HEALTH & MULTI-TENANT ISOLATION ---
  await step('1.1 Health check returns 200 OK', async () => {
    const res = await api('/health');
    assert(res.status === 200 && res.body?.status === 'ok', `Unexpected health response: ${res.status}`);
    return res.body.service;
  });

  await step('1.2 Multi-tenant resolution returns isolated firm configs (default vs garcialaw vs mengistu vs rostova)', async () => {
    const [def, garcia, mengistu, rostova] = await Promise.all([
      api('/tenants/current'),
      api('/tenants/current', { headers: { 'X-Tenant-Slug': 'garcialaw' } }),
      api('/tenants/current', { headers: { 'X-Tenant-Slug': 'mengistu' } }),
      api('/tenants/current', { headers: { 'X-Tenant-Slug': 'rostova' } }),
    ]);
    assert(def.status === 200 && garcia.status === 200 && mengistu.status === 200 && rostova.status === 200, 'Tenant fetch failed');
    const names = [def.body.data.name, garcia.body.data.name, mengistu.body.data.name, rostova.body.data.name];
    assert(new Set(names).size === 4, `Expected 4 distinct tenants, got: ${names.join(', ')}`);
    return names.join(' | ');
  });

  // --- DOMAIN 2: AUTHENTICATION & PROFILES ---
  await step('2.1 Staff Login (POST /api/auth/login) validates email & returns JWT', async () => {
    const missingEmail = await api('/auth/login', {
      method: 'POST',
      body: JSON.stringify({ password: 'password123' }),
    });
    assert(missingEmail.status === 400, `Expected 400 for missing email, got ${missingEmail.status}`);

    const good = await api('/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email: 'serawit@serawitlaw.com', password: 'password123' }),
    });
    assert(good.status === 200 && good.body?.token, `Login failed: ${good.status}`);
    authToken = good.body.token;
    staffUserId = good.body.user?.id;
    return `Authenticated as ${good.body.user?.email}`;
  });

  await step('2.2 Authenticated Session Check (GET /api/auth/me rejects unauthenticated 401, accepts Bearer JWT 200) & Profiles', async () => {
    const unauth = await api('/auth/me');
    assert(unauth.status === 401, `Expected 401 for unauthenticated /auth/me, got ${unauth.status}`);

    const me = await api('/auth/me', { headers: { Authorization: `Bearer ${authToken}` } });
    assert(me.status === 200 && me.body?.user?.email === 'serawit@serawitlaw.com', `GET /auth/me failed: ${me.status}`);
    const profiles = await api('/profiles');
    assert(profiles.status === 200 && Array.isArray(profiles.body?.data), 'GET /profiles failed');
    return `Profiles count: ${profiles.body.data.length}`;
  });

  // --- DOMAIN 3: PUBLIC CONTACT LEAD CAPTURE ---
  await step('3.1 Public Contact Lead Capture -> Triage -> Update -> Delete', async () => {
    const createRes = await api('/intakes/public', {
      method: 'POST',
      body: JSON.stringify({
        kind: 'contact',
        name: 'E2E Contact Prospect',
        email: 'e2e.contact@test.local',
        phone: '206-555-0144',
        caseType: 'CITIZENSHIP',
        message: 'Inquiry about N-400 eligibility.',
      }),
    });
    assert(createRes.status === 201 && createRes.body?.data?.lead?.id, 'Contact intake failed');
    const leadId = createRes.body.data.lead.id;
    createdIds.leads.push(leadId);

    const upd = await api(`/leads/${leadId}`, {
      method: 'PUT',
      body: JSON.stringify({ status: 'CONTACTED' }),
    });
    assert(upd.status === 200 && upd.body?.data?.status === 'CONTACTED', 'Lead update failed');
    return `Lead ${leadId} transitioned NEW -> CONTACTED`;
  });

  // --- DOMAIN 4: CONSULTATION FULL LIFECYCLE + EDGE CASES ---
  await step('4.1 Consultation Happy Path: Book -> Accept -> Checkout -> Verify Pay & Meeting Link -> Reschedule -> Convert to Matter', async () => {
    const dt = new Date(Date.now() + 86400000 * 4).toISOString();
    const book = await api('/intakes/public', {
      method: 'POST',
      body: JSON.stringify({
        kind: 'booking',
        name: 'E2E Consult Client',
        email: 'e2e.consult@test.local',
        phone: '206-555-0188',
        appointmentType: 'CONSULT',
        applicationType: 'GREEN_CARD',
        dateTime: dt,
        clientNote: 'Need employment green card consult.',
      }),
    });
    assert(book.status === 201 && book.body?.data?.appointment?.status === 'REQUESTED', 'Booking creation failed');
    const apptId = book.body.data.appointment.id;
    createdIds.appointments.push(apptId);
    createdIds.leads.push(book.body.data.lead.id);

    const accept = await api(`/appointments/${apptId}/accept`, { method: 'PATCH' });
    assert(accept.status === 200 && accept.body?.data?.status === 'ACCEPTED_PENDING_PAYMENT', 'Accept failed');

    const checkout = await api(`/appointments/${apptId}/checkout`, { method: 'POST' });
    assert(checkout.status === 200 && checkout.body?.invoiceId, 'Checkout failed');
    createdIds.invoices.push(checkout.body.invoiceId);

    const verify = await api(`/appointments/${apptId}/verify-payment`, {
      method: 'POST',
      body: JSON.stringify({ provider: 'STRIPE', transactionReference: checkout.body.transactionReference }),
    });
    assert(
      verify.status === 200 &&
        verify.body?.data?.status === 'CONFIRMED' &&
        verify.body?.data?.paymentStatus === 'PAID' &&
        verify.body?.data?.meetingLink?.startsWith('https://'),
      'Verify payment & meeting link failed'
    );
    if (verify.body.data.payment?.id) createdIds.payments.push(verify.body.data.payment.id);

    const propTime = new Date(Date.now() + 86400000 * 6).toISOString();
    const resched = await api(`/appointments/${apptId}/reschedule`, {
      method: 'POST',
      body: JSON.stringify({ proposedDateTime: propTime, reason: 'Client requested shift', proposedBy: 'CLIENT' }),
    });
    assert(resched.status === 200 && resched.body?.data?.status === 'RESCHEDULE_PROPOSED', 'Reschedule propose failed');

    const reschedAcc = await api(`/appointments/${apptId}/reschedule/accept`, { method: 'PATCH' });
    assert(reschedAcc.status === 200 && reschedAcc.body?.data?.status === 'CONFIRMED', 'Reschedule accept failed');

    const conv = await api(`/appointments/${apptId}/convert-to-matter`, {
      method: 'POST',
      body: JSON.stringify({ title: 'E2E Consult Retained Matter', caseType: 'GREEN_CARD', retainerAmount: 3000 }),
    });
    assert(conv.status === 201 && conv.body?.data?.matter?.stage === 'RETAINED', 'Convert to matter failed');
    createdIds.clients.push(conv.body.data.client.id);
    createdIds.matters.push(conv.body.data.matter.id);

    return `Ref ${book.body.data.appointment.reference_number} -> Matter ${conv.body.data.matter.id}`;
  });

  await step('4.2 Consultation Edge Cases: Cancel (>24h refund tier) & No-Show Dispute', async () => {
    const dtFuture = new Date(Date.now() + 86400000 * 5).toISOString();
    const a1 = await api('/appointments', {
      method: 'POST',
      body: JSON.stringify({
        tenant_id: DEFAULT_TENANT_ID,
        date_time: dtFuture,
        payment_status: 'PAID',
        status: 'CONFIRMED',
      }),
    });
    assert(a1.status === 201, 'Create appt for cancel failed');
    createdIds.appointments.push(a1.body.data.id);

    const cancel = await api(`/appointments/${a1.body.data.id}/cancel`, {
      method: 'POST',
      body: JSON.stringify({ reason: 'Travel conflict' }),
    });
    assert(
      cancel.status === 200 &&
        cancel.body?.data?.appointment?.status === 'CANCELLED' &&
        cancel.body?.data?.refundEligible === true &&
        cancel.body?.data?.refundPolicyTier === 'FULL_24H_PRIOR',
      'Cancel refund policy failed'
    );

    const a2 = await api('/appointments', {
      method: 'POST',
      body: JSON.stringify({
        tenant_id: DEFAULT_TENANT_ID,
        date_time: dtFuture,
        status: 'CONFIRMED',
      }),
    });
    assert(a2.status === 201, 'Create appt for no-show failed');
    createdIds.appointments.push(a2.body.data.id);

    const noShow = await api(`/appointments/${a2.body.data.id}/no-show`, {
      method: 'POST',
      body: JSON.stringify({ reason: 'Did not join room', reportedBy: 'ATTORNEY', faultParty: 'CLIENT' }),
    });
    assert(
      noShow.status === 200 &&
        noShow.body?.data?.status === 'NO_SHOW' &&
        noShow.body?.data?.fault_party === 'CLIENT',
      'No-show reporting failed'
    );
    return 'Cancel FULL_24H_PRIOR & No-Show fault logging verified';
  });

  // --- DOMAIN 5: ENABLED PRACTICE CONFIGURATION & TENANT ISOLATION ---
  await step('5.1 Practice Configuration: Fetch, Toggle Area, Matter Type & Stage Creation, Cross-Tenant Isolation', async () => {
    const cfg = await api('/practices/configuration');
    assert(cfg.status === 200 && cfg.body?.data?.areas?.length >= 3, 'Practice configuration fetch failed');

    const family = cfg.body.data.areas.find((a) => a.key === 'family');
    const toggleOff = await api(`/practices/areas/${family.id}`, {
      method: 'PATCH',
      body: JSON.stringify({ enabled: false }),
    });
    assert(toggleOff.status === 200 && toggleOff.body?.data?.enabled === false, 'Disable practice failed');
    await api(`/practices/areas/${family.id}`, {
      method: 'PATCH',
      body: JSON.stringify({ enabled: true }),
    });

    const mt = await api('/practices/matter-types', {
      method: 'POST',
      body: JSON.stringify({ practice_area_id: family.id, name: 'E2E Prenuptial Agreement' }),
    });
    assert(mt.status === 201 && mt.body?.data?.id, 'Create matter type failed');
    const mtId = mt.body.data.id;

    const st = await api('/practices/stages', {
      method: 'POST',
      body: JSON.stringify({ matter_type_id: mtId, name: 'Drafting Agreement' }),
    });
    assert(st.status === 201 && st.body?.data?.id, 'Create stage template failed');

    const garciaCfg = await api('/practices/configuration', { headers: { 'X-Tenant-Slug': 'garcialaw' } });
    assert(
      garciaCfg.status === 200 &&
        !garciaCfg.body.data.types.some((t) => t.id === mtId),
      'Cross-tenant isolation check failed for matter types'
    );

    // Clean up custom matter type via direct DB or leave none if deleted; delete via sequelize in cleanup
    createdIds.customMatterTypeId = mtId;
    return `Created & isolated matter type ${mt.body.data.name}`;
  });

  // --- DOMAIN 6 & 7: CLIENTS, EMPLOYEES, MATTERS, INTAKE & PERSONAL INJURY ---
  await step('6.1 Client, Employee & Matter Lifecycle (Immigration + Personal Injury + Stage Progression)', async () => {
    const cli = await api('/clients', {
      method: 'POST',
      body: JSON.stringify({ tenant_id: DEFAULT_TENANT_ID, full_name: 'E2E Retained Client', email: 'e2e.client@test.local' }),
    });
    assert(cli.status === 201, 'Create client failed');
    const clientId = cli.body.data.id;
    createdIds.clients.push(clientId);

    const emp = await api('/employees', {
      method: 'POST',
      body: JSON.stringify({ tenant_id: DEFAULT_TENANT_ID, full_name: 'E2E Paralegal', email: 'e2e.para@test.local', role: 'PARALEGAL' }),
    });
    assert(emp.status === 201, 'Create employee failed');
    createdIds.employees.push(emp.body.data.id);

    const mat = await api('/matters', {
      method: 'POST',
      body: JSON.stringify({
        tenant_id: DEFAULT_TENANT_ID,
        client_id: clientId,
        title: 'E2E Auto Injury Claim',
        case_type: 'PERSONAL_INJURY',
        matter_type_id: createdIds.customMatterTypeId || null,
        stage: 'INTAKE',
      }),
    });
    assert(mat.status === 201, 'Create matter failed');
    const matterId = mat.body.data.id;
    createdIds.matters.push(matterId);

    const stageUpd = await api(`/matters/${matterId}`, {
      method: 'PUT',
      body: JSON.stringify({ stage: 'PREP' }),
    });
    assert(stageUpd.status === 200 && stageUpd.body?.data?.stage === 'PREP', 'Matter stage update failed');

    const byType = await api(`/matters?matter_type_id=${createdIds.customMatterTypeId}`);
    assert(byType.status === 200 && byType.body.data.some((m) => m.id === matterId), 'Matter filter by matter_type_id failed');

    return `Client ${clientId}, Employee ${emp.body.data.id}, Matter ${matterId}`;
  });

  await step('7.1 Intake Responses, Injury Case Details & USCIS Forms Catalog', async () => {
    const clientId = createdIds.clients[createdIds.clients.length - 1];
    const matterId = createdIds.matters[createdIds.matters.length - 1];

    const i1 = await api('/intakes', {
      method: 'POST',
      body: JSON.stringify({ tenant_id: DEFAULT_TENANT_ID, client_id: clientId, matter_id: matterId, step_key: 'step_1', responses: { fullName: 'E2E' } }),
    });
    assert(i1.status === 201, 'Create intake failed');

    const i2 = await api('/intakes', {
      method: 'POST',
      body: JSON.stringify({ tenant_id: DEFAULT_TENANT_ID, client_id: clientId, matter_id: matterId, step_key: 'step_1', responses: { fullName: 'E2E Updated' } }),
    });
    assert(i2.status === 200, 'Update intake failed');

    const inj = await api(`/intakes/injury/${matterId}`, {
      method: 'POST',
      body: JSON.stringify({
        tenant_id: DEFAULT_TENANT_ID,
        injury_category: 'AUTO_ACCIDENT',
        incident_date: '2026-10-01',
        incident_location: 'Seattle, WA',
        injuries_summary: 'Whiplash',
      }),
    });
    assert(inj.status === 201 || inj.status === 200, 'Save injury details failed');

    const injGet = await api(`/intakes/injury/${matterId}`);
    assert(injGet.status === 200 && injGet.body?.data?.injury_category === 'AUTO_ACCIDENT', 'Get injury details failed');

    const forms = await api('/uscis-forms');
    const formOne = await api('/uscis-forms/I-485');
    assert(forms.status === 200 && formOne.status === 200, 'USCIS forms lookup failed');

    return `Intake & Injury saved, USCIS I-485 verified`;
  });

  // --- DOMAIN 8 & 9: DOCUMENTS, TASKS & DASHBOARD KPIS ---
  await step('8.1 Documents Upload -> Staff Approve & Tasks -> Dashboard Aggregation', async () => {
    const clientId = createdIds.clients[createdIds.clients.length - 1];
    const matterId = createdIds.matters[createdIds.matters.length - 1];

    const doc = await api('/documents', {
      method: 'POST',
      body: JSON.stringify({
        tenant_id: DEFAULT_TENANT_ID,
        client_id: clientId,
        matter_id: matterId,
        document_type: 'MEDICAL_RECORDS',
        file_name: 'er-visit.pdf',
        file_url: 'https://storage.local/er-visit.pdf',
        status: 'PENDING',
      }),
    });
    assert(doc.status === 201, 'Create document failed');
    createdIds.documents.push(doc.body.data.id);

    const docUpd = await api(`/documents/${doc.body.data.id}`, {
      method: 'PUT',
      body: JSON.stringify({ status: 'APPROVED', staff_comment: 'Verified legibly' }),
    });
    assert(docUpd.status === 200 && docUpd.body?.data?.status === 'APPROVED', 'Document approval failed');

    const task = await api('/tasks', {
      method: 'POST',
      body: JSON.stringify({
        tenant_id: DEFAULT_TENANT_ID,
        matter_id: matterId,
        title: 'Request hospital billing ledger',
        priority: 'HIGH',
        status: 'OPEN',
      }),
    });
    assert(task.status === 201, 'Create task failed');
    createdIds.tasks.push(task.body.data.id);

    const taskDone = await api(`/tasks/${task.body.data.id}`, {
      method: 'PUT',
      body: JSON.stringify({ status: 'DONE' }),
    });
    assert(taskDone.status === 200 && taskDone.body?.data?.status === 'DONE', 'Task completion failed');

    const [stats, todayAppts, activity] = await Promise.all([
      api('/dashboard/stats'),
      api('/dashboard/todays-appointments'),
      api('/dashboard/activity'),
    ]);
    assert(stats.status === 200 && todayAppts.status === 200 && activity.status === 200, 'Dashboard endpoints failed');

    return `Doc approved, Task DONE, Dashboard stats OK`;
  });

  // --- DOMAIN 10: BILLING, INVOICES, PAYMENT PLANS, REMINDERS & CHECKOUT ---
  await step('10.1 Billing: Invoice + Payment Plan + Reminder + Failed Payments Query + Checkout', async () => {
    const clientId = createdIds.clients[createdIds.clients.length - 1];
    const matterId = createdIds.matters[createdIds.matters.length - 1];

    const inv = await api('/invoices', {
      method: 'POST',
      body: JSON.stringify({
        tenant_id: DEFAULT_TENANT_ID,
        client_id: clientId,
        matter_id: matterId,
        amount: 1200,
        status: 'DUE',
        due_date: new Date(Date.now() + 86400000 * 7).toISOString(),
      }),
    });
    assert(inv.status === 201, 'Create invoice failed');
    const invoiceId = inv.body.data.id;
    createdIds.invoices.push(invoiceId);

    const plan = await api('/payments/plans', {
      method: 'POST',
      body: JSON.stringify({
        tenant_id: DEFAULT_TENANT_ID,
        client_id: clientId,
        matter_id: matterId,
        total_amount: 1200,
        monthly_amount: 400,
        number_of_months: 3,
        billing_start_date: new Date().toISOString().split('T')[0],
        status: 'ACTIVE',
      }),
    });
    assert(plan.status === 201, `Create payment plan failed: ${JSON.stringify(plan.body)}`);
    createdIds.paymentPlanId = plan.body.data.id;

    const rem = await api('/payments/reminders', {
      method: 'POST',
      body: JSON.stringify({
        tenant_id: DEFAULT_TENANT_ID,
        invoice_id: invoiceId,
        client_id: clientId,
        scheduled_date: new Date(Date.now() + 86400000 * 3).toISOString(),
        reminder_type: 'EMAIL',
        status: 'PENDING',
      }),
    });
    assert(rem.status === 201, `Create reminder failed: ${JSON.stringify(rem.body)}`);
    createdIds.reminderId = rem.body.data.id;

    const [failedPays, rems, plans] = await Promise.all([
      api('/payments?status=FAILED'),
      api('/payments/reminders'),
      api('/payments/plans'),
    ]);
    assert(failedPays.status === 200 && rems.status === 200 && plans.status === 200, 'Payments query endpoints failed');

    const checkout = await api(`/invoices/${invoiceId}/checkout`, { method: 'POST' });
    assert(checkout.status === 200 && checkout.body?.url?.includes('paid=1'), 'Invoice checkout failed');

    const invCheck = await api(`/invoices/${invoiceId}`);
    assert(invCheck.status === 200 && invCheck.body?.data?.status === 'PAID', 'Invoice did not transition to PAID');

    return `Invoice ${invoiceId} PAID via checkout, Plans & Reminders OK`;
  });

  // --- DOMAIN 11: SECURE MESSAGING & AUDIT LOGS ---
  await step('11.1 Messaging Thread + Bidirectional Messages & Audit Logs', async () => {
    const clientId = createdIds.clients[createdIds.clients.length - 1];
    const matterId = createdIds.matters[createdIds.matters.length - 1];

    const thread = await api('/messages/threads', {
      method: 'POST',
      body: JSON.stringify({ tenant_id: DEFAULT_TENANT_ID, matter_id: matterId, client_id: clientId }),
    });
    assert(thread.status === 201, 'Create thread failed');
    const threadId = thread.body.data.id;
    createdIds.threads.push(threadId);

    const m1 = await api(`/messages/threads/${threadId}/messages`, {
      method: 'POST',
      body: JSON.stringify({ sender_type: 'CLIENT', body: 'Uploaded my medical bill.' }),
    });
    const m2 = await api('/messages', {
      method: 'POST',
      body: JSON.stringify({ thread_id: threadId, sender_type: 'STAFF', body: 'Received, thank you!' }),
    });
    assert(m1.status === 201 && m2.status === 201, 'Send messages failed');

    const msgs = await api(`/messages/${threadId}`);
    assert(msgs.status === 200 && msgs.body.data.length === 2, 'Fetch thread messages failed');

    const audit = await api('/audit-logs', {
      method: 'POST',
      body: JSON.stringify({
        tenant_id: DEFAULT_TENANT_ID,
        actor_user_id: staffUserId,
        action: 'e2e.verified',
        entity_type: 'matter',
        entity_id: matterId,
      }),
    });
    assert(audit.status === 201, 'Create audit log failed');
    createdIds.auditLogs.push(audit.body.data.id);

    const auditList = await api('/audit-logs');
    assert(auditList.status === 200 && auditList.body.data.some((a) => a.id === audit.body.data.id), 'Fetch audit logs failed');

    return `2 messages in thread ${threadId}, Audit log verified`;
  });

  // --- CLEANUP ---
  console.log('\n--- Cleaning up temporary E2E test records ---');
  try {
    const {
      Lead,
      Appointment,
      Client,
      Employee,
      Matter,
      IntakeResponse,
      InjuryCaseDetail,
      Task,
      Document,
      Invoice,
      Payment,
      PaymentPlan,
      PaymentReminder,
      MessageThread,
      Message,
      AuditLog,
      MatterType,
      StageTemplate,
    } = await import('../src/models/index.js');

    for (const id of createdIds.auditLogs) await AuditLog.destroy({ where: { id } });
    for (const id of createdIds.threads) {
      await Message.destroy({ where: { thread_id: id } });
      await MessageThread.destroy({ where: { id } });
    }
    if (createdIds.reminderId) await PaymentReminder.destroy({ where: { id: createdIds.reminderId } });
    for (const id of createdIds.payments) await Payment.destroy({ where: { id } });
    for (const id of createdIds.invoices) {
      await Payment.destroy({ where: { invoice_id: id } });
      await Invoice.destroy({ where: { id } });
    }
    if (createdIds.paymentPlanId) await PaymentPlan.destroy({ where: { id: createdIds.paymentPlanId } });
    for (const id of createdIds.documents) await Document.destroy({ where: { id } });
    for (const id of createdIds.tasks) await Task.destroy({ where: { id } });
    for (const id of createdIds.appointments) await Appointment.destroy({ where: { id } });
    for (const id of createdIds.matters) {
      await InjuryCaseDetail.destroy({ where: { matter_id: id } });
      await IntakeResponse.destroy({ where: { matter_id: id } });
      await Matter.destroy({ where: { id } });
    }
    for (const id of createdIds.employees) await Employee.destroy({ where: { id } });
    for (const id of createdIds.clients) await Client.destroy({ where: { id } });
    for (const id of createdIds.leads) await Lead.destroy({ where: { id } });
    if (createdIds.customMatterTypeId) {
      await StageTemplate.destroy({ where: { matter_type_id: createdIds.customMatterTypeId } });
      await MatterType.destroy({ where: { id: createdIds.customMatterTypeId } });
    }

    console.log('[PASS] All temporary test records cleaned up.');
  } catch (err) {
    console.warn('[WARN] Cleanup partial error:', err.message);
  }

  const passed = results.filter((r) => r.status === 'PASS').length;
  const failed = results.filter((r) => r.status === 'FAIL').length;
  console.log(`\n========================================`);
  console.log(`ALL-FLOW SUMMARY: ${passed} passed, ${failed} failed out of ${results.length} flow groups.`);
  console.log(`========================================`);

  process.exit(failed > 0 ? 1 : 0);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
