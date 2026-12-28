/**
 * Automated End-to-End Workflow & 201 Created Status Verification
 * Tests every major API flow against http://localhost:5000/api
 */

const BASE_URL = 'http://localhost:5000/api';
const TENANT_ID = '00000000-0000-0000-0000-000000000001';

const headers = {
  'Content-Type': 'application/json',
  'x-tenant-id': TENANT_ID,
};

const results = [];

async function runStep(name, fn) {
  try {
    const res = await fn();
    results.push({ name, status: 'PASS', detail: res });
    console.log(`[PASS] ${name}`);
  } catch (err) {
    results.push({ name, status: 'FAIL', error: err.message });
    console.error(`[FAIL] ${name}: ${err.message}`);
  }
}

async function request(path, options = {}) {
  const url = `${BASE_URL}${path}`;
  const res = await fetch(url, {
    headers: { ...headers, ...(options.headers || {}) },
    ...options,
  });

  const contentType = res.headers.get('content-type') || '';
  let body = null;
  if (contentType.includes('application/json')) {
    body = await res.json();
  } else {
    body = await res.text();
  }

  return { status: res.status, ok: res.ok, body };
}

async function main() {
  console.log('=== Starting Verification of All API Flows (201 Created & Workflow Alignment) ===\n');

  let testContactLeadId = null;
  let testBookingLeadId = null;
  let testBookingApptId = null;
  let testClientId = null;
  let testMatterId = null;
  let testStaffApptId = null;
  let testTaskId = null;
  let testDocId = null;
  let testInvoiceId = null;
  let testPaymentId = null;
  let testThreadId = null;
  let testAuditLogId = null;

  // 1. Flow: Public Intake - Contact Form
  await runStep('Flow 1: Public Contact Intake (POST /api/intakes/public) returns 201', async () => {
    const res = await request('/intakes/public', {
      method: 'POST',
      body: JSON.stringify({
        kind: 'contact',
        name: 'AutoTest Contact Lead',
        email: 'autotest.contact@serawitlaw.test',
        phone: '206-555-0101',
        caseType: 'PERSONAL_INJURY',
        message: 'I need assistance regarding an auto injury case.',
      }),
    });

    if (res.status !== 201) throw new Error(`Expected 201 Created, got ${res.status}: ${JSON.stringify(res.body)}`);
    if (!res.body?.data?.lead?.id) throw new Error('Missing created lead in response');
    
    testContactLeadId = res.body.data.lead.id;
    return `Lead ID: ${testContactLeadId}`;
  });

  // Verify Lead is listed in Leads endpoint
  await runStep('Flow 1b: Verify Lead appears in GET /api/leads', async () => {
    const res = await request(`/leads`);
    if (res.status !== 200) throw new Error(`Expected 200 OK, got ${res.status}`);
    const found = res.body.data.some(l => l.id === testContactLeadId);
    if (!found) throw new Error('Created contact lead was not found in leads list');
    return 'Lead verified in CRM leads list';
  });

  // 2. Flow: Public Intake - Booking Consultation
  await runStep('Flow 2: Public Booking Consultation (POST /api/intakes/public) returns 201', async () => {
    const tomorrow = new Date();
    tomorrow.setDate(tomorrow.getDate() + 2);
    tomorrow.setHours(14, 0, 0, 0);

    const res = await request('/intakes/public', {
      method: 'POST',
      body: JSON.stringify({
        kind: 'booking',
        name: 'AutoTest Booking Lead',
        email: 'autotest.booking@serawitlaw.test',
        phone: '206-555-0102',
        appointmentType: 'CONSULT',
        applicationType: 'GREEN_CARD',
        uscisFormCode: 'I-485',
        dateTime: tomorrow.toISOString(),
        clientNote: 'Need consultation regarding I-485 status.',
      }),
    });

    if (res.status !== 201) throw new Error(`Expected 201 Created, got ${res.status}: ${JSON.stringify(res.body)}`);
    if (!res.body?.data?.lead?.id || !res.body?.data?.appointment?.id) {
      throw new Error('Missing created lead or appointment in response');
    }

    testBookingLeadId = res.body.data.lead.id;
    testBookingApptId = res.body.data.appointment.id;
    return `Lead ID: ${testBookingLeadId}, Appointment ID: ${testBookingApptId}`;
  });

  // Verify Appointment is linked to Lead and listed in Appointments endpoint
  await runStep('Flow 2b: Verify Booking Appointment appears in GET /api/appointments', async () => {
    const res = await request(`/appointments`);
    if (res.status !== 200) throw new Error(`Expected 200 OK, got ${res.status}`);
    const found = res.body.data.find(a => a.id === testBookingApptId);
    if (!found) throw new Error('Created booking appointment was not found in appointments list');
    if (found.lead_id !== testBookingLeadId) throw new Error(`lead_id mismatch: expected ${testBookingLeadId}, got ${found.lead_id}`);
    if (found.status !== 'BOOKED' && found.status !== 'REQUESTED') throw new Error(`expected status BOOKED or REQUESTED, got ${found.status}`);
    return `Appointment verified and properly linked to Lead (${found.lead?.full_name})`;
  });

  // 3. Flow: Staff Client & Matter Creation
  await runStep('Flow 3a: Staff creates Client (POST /api/clients) returns 201', async () => {
    const res = await request('/clients', {
      method: 'POST',
      body: JSON.stringify({
        tenant_id: TENANT_ID,
        full_name: 'AutoTest Retained Client',
        email: 'autotest.client@serawitlaw.test',
        phone: '206-555-0103',
        address: '100 Main St, Seattle, WA',
      }),
    });

    if (res.status !== 201) throw new Error(`Expected 201 Created, got ${res.status}: ${JSON.stringify(res.body)}`);
    testClientId = res.body.data.id;
    return `Client ID: ${testClientId}`;
  });

  await runStep('Flow 3b: Staff creates Matter for Client (POST /api/matters) returns 201', async () => {
    const res = await request('/matters', {
      method: 'POST',
      body: JSON.stringify({
        tenant_id: TENANT_ID,
        client_id: testClientId,
        title: 'Auto Accident Injury Claim - AutoTest',
        case_type: 'PERSONAL_INJURY',
        stage: 'INTAKE',
        filing_number: 'PI-2026-999',
      }),
    });

    if (res.status !== 201) throw new Error(`Expected 201 Created, got ${res.status}: ${JSON.stringify(res.body)}`);
    testMatterId = res.body.data.id;
    return `Matter ID: ${testMatterId}`;
  });

  // 4. Flow: Client Intake Responses
  await runStep('Flow 4a: Client saves initial Intake Step Response (POST /api/intakes) returns 201', async () => {
    const res = await request('/intakes', {
      method: 'POST',
      body: JSON.stringify({
        tenant_id: TENANT_ID,
        client_id: testClientId,
        matter_id: testMatterId,
        step_key: 'personal_info',
        responses: {
          fullName: 'AutoTest Retained Client',
          dob: '1990-01-01',
          city: 'Seattle',
        },
      }),
    });

    if (res.status !== 201) throw new Error(`Expected 201 Created, got ${res.status}: ${JSON.stringify(res.body)}`);
    return 'First step response created (201)';
  });

  await runStep('Flow 4b: Client updates Intake Step Response (POST /api/intakes) returns 200', async () => {
    const res = await request('/intakes', {
      method: 'POST',
      body: JSON.stringify({
        tenant_id: TENANT_ID,
        client_id: testClientId,
        matter_id: testMatterId,
        step_key: 'personal_info',
        responses: {
          fullName: 'AutoTest Retained Client',
          dob: '1990-01-01',
          city: 'Seattle',
          phoneUpdated: true,
        },
      }),
    });

    if (res.status !== 200) throw new Error(`Expected 200 OK for update, got ${res.status}: ${JSON.stringify(res.body)}`);
    return 'Step response updated idempotently (200)';
  });

  await runStep('Flow 4c: Load Intake Responses (GET /api/intakes?client_id=...&matter_id=...) returns 200', async () => {
    const res = await request(`/intakes?client_id=${testClientId}&matter_id=${testMatterId}`);
    if (res.status !== 200) throw new Error(`Expected 200 OK, got ${res.status}`);
    const found = res.body.data.find(r => r.step_key === 'personal_info');
    if (!found) throw new Error('Saved step response not retrieved');
    if (!found.responses?.phoneUpdated) throw new Error('Updated field not found');
    return 'Retrieved intake responses matching client & matter';
  });

  // 5. Flow: Personal Injury Case Details
  await runStep('Flow 5a: Save Injury Case Details (POST /api/intakes/injury/:matterId) returns 201', async () => {
    const res = await request(`/intakes/injury/${testMatterId}`, {
      method: 'POST',
      body: JSON.stringify({
        tenant_id: TENANT_ID,
        injury_category: 'AUTO_ACCIDENT',
        injury_summary: 'Rear-ended at traffic signal; severe neck strain and back injury.',
        treatment_status: 'Ongoing Physical Therapy',
      }),
    });

    if (res.status !== 201) throw new Error(`Expected 201 Created, got ${res.status}: ${JSON.stringify(res.body)}`);
    return 'Injury details created (201)';
  });

  await runStep('Flow 5b: Retrieve Injury Case Details (GET /api/intakes/injury/:matterId) returns 200', async () => {
    const res = await request(`/intakes/injury/${testMatterId}`);
    if (res.status !== 200) throw new Error(`Expected 200 OK, got ${res.status}`);
    if (res.body.data.injury_category !== 'AUTO_ACCIDENT') throw new Error(`Category mismatch: ${res.body.data.injury_category}`);
    return `Retrieved injury details for matter ${testMatterId}`;
  });

  // 6. Flow: Staff schedules follow-up appointment
  await runStep('Flow 6: Staff schedules Consultation Appointment (POST /api/appointments) returns 201', async () => {
    const apptDate = new Date();
    apptDate.setDate(apptDate.getDate() + 5);

    const res = await request('/appointments', {
      method: 'POST',
      body: JSON.stringify({
        tenant_id: TENANT_ID,
        client_id: testClientId,
        matter_id: testMatterId,
        appointment_type: 'CONSULT',
        application_type: 'PERSONAL_INJURY',
        date_time: apptDate.toISOString(),
        client_note: 'Discuss settlement demand and medical records.',
        status: 'BOOKED',
      }),
    });

    if (res.status !== 201) throw new Error(`Expected 201 Created, got ${res.status}: ${JSON.stringify(res.body)}`);
    testStaffApptId = res.body.data.id;
    return `Appointment ID: ${testStaffApptId}`;
  });

  // 7. Flow: Matter Task Assignment
  await runStep('Flow 7: Staff assigns Task for Matter (POST /api/tasks) returns 201', async () => {
    const dueDate = new Date();
    dueDate.setDate(dueDate.getDate() + 7);

    const res = await request('/tasks', {
      method: 'POST',
      body: JSON.stringify({
        tenant_id: TENANT_ID,
        matter_id: testMatterId,
        title: 'Request police collision report & ER medical billing',
        priority: 'HIGH',
        status: 'OPEN',
        due_date: dueDate.toISOString(),
      }),
    });

    if (res.status !== 201) throw new Error(`Expected 201 Created, got ${res.status}: ${JSON.stringify(res.body)}`);
    testTaskId = res.body.data.id;
    return `Task ID: ${testTaskId}`;
  });

  // 8. Flow: Document Record Registration
  await runStep('Flow 8: Client/Staff registers Document (POST /api/documents) returns 201', async () => {
    const res = await request('/documents', {
      method: 'POST',
      body: JSON.stringify({
        tenant_id: TENANT_ID,
        client_id: testClientId,
        matter_id: testMatterId,
        document_type: 'POLICE_REPORTS',
        status: 'PENDING',
        file_name: 'Seattle_PD_Incident_Report_999.pdf',
        file_url: 'documents/2026/police_report_999.pdf',
        mime_type: 'application/pdf',
      }),
    });

    if (res.status !== 201) throw new Error(`Expected 201 Created, got ${res.status}: ${JSON.stringify(res.body)}`);
    testDocId = res.body.data.id;
    return `Document ID: ${testDocId}`;
  });

  // 9. Flow: Billing - Invoice & Payment
  await runStep('Flow 9a: Create Invoice (POST /api/invoices) returns 201', async () => {
    const dueDate = new Date();
    dueDate.setDate(dueDate.getDate() + 30);

    const res = await request('/invoices', {
      method: 'POST',
      body: JSON.stringify({
        tenant_id: TENANT_ID,
        client_id: testClientId,
        matter_id: testMatterId,
        amount_cents: 150000, // $1,500.00
        balance_cents: 150000,
        status: 'DUE',
        due_date: dueDate.toISOString(),
      }),
    });

    if (res.status !== 201) throw new Error(`Expected 201 Created, got ${res.status}: ${JSON.stringify(res.body)}`);
    testInvoiceId = res.body.data.id;
    return `Invoice ID: ${testInvoiceId}`;
  });

  await runStep('Flow 9b: Record Payment for Invoice (POST /api/payments) returns 201', async () => {
    const res = await request('/payments', {
      method: 'POST',
      body: JSON.stringify({
        tenant_id: TENANT_ID,
        client_id: testClientId,
        matter_id: testMatterId,
        invoice_id: testInvoiceId,
        amount_cents: 50000, // $500.00
        payment_method: 'card',
        status: 'SUCCESS',
        reference_id: 'ch_test_card_12345',
      }),
    });

    if (res.status !== 201) throw new Error(`Expected 201 Created, got ${res.status}: ${JSON.stringify(res.body)}`);
    testPaymentId = res.body.data.id;
    return `Payment ID: ${testPaymentId}`;
  });

  // 10. Flow: Messaging Thread & Message
  await runStep('Flow 10a: Start Message Thread (POST /api/messages/threads) returns 201', async () => {
    const res = await request('/messages/threads', {
      method: 'POST',
      body: JSON.stringify({
        tenant_id: TENANT_ID,
        client_id: testClientId,
        matter_id: testMatterId,
        subject: 'Updates regarding your medical records request',
        initial_message: 'Hello, we have requested your clinic records from UW Medicine.',
        sender_type: 'STAFF',
      }),
    });

    if (res.status !== 201) throw new Error(`Expected 201 Created, got ${res.status}: ${JSON.stringify(res.body)}`);
    testThreadId = res.body.data.id;
    return `Thread ID: ${testThreadId}`;
  });

  await runStep('Flow 10b: Send Message in Thread (POST /api/messages/threads/:id/messages) returns 201', async () => {
    const res = await request(`/messages/threads/${testThreadId}/messages`, {
      method: 'POST',
      body: JSON.stringify({
        tenant_id: TENANT_ID,
        sender_type: 'CLIENT',
        text: 'Thank you! Let me know if you need my signature on any authorization form.',
      }),
    });

    if (res.status !== 201) throw new Error(`Expected 201 Created, got ${res.status}: ${JSON.stringify(res.body)}`);
    return `Message sent in thread ${testThreadId}`;
  });

  await runStep('Flow 10c: Send Message via direct endpoint (POST /api/messages) returns 201', async () => {
    const res = await request(`/messages`, {
      method: 'POST',
      body: JSON.stringify({
        tenant_id: TENANT_ID,
        thread_id: testThreadId,
        sender_type: 'STAFF',
        text: 'Will do! We will update you as soon as records arrive.',
      }),
    });

    if (res.status !== 201) throw new Error(`Expected 201 Created, got ${res.status}: ${JSON.stringify(res.body)}`);
    return `Direct message created (201)`;
  });

  await runStep('Flow 10d: Fetch Thread Messages (GET /api/messages/:threadId) returns 200', async () => {
    const res = await request(`/messages/${testThreadId}`);
    if (res.status !== 200) throw new Error(`Expected 200 OK, got ${res.status}`);
    if (res.body.count < 2) throw new Error(`Expected at least 2 messages in thread, found ${res.body.count}`);
    return `Retrieved ${res.body.count} messages from thread`;
  });

  // 11. Flow: Audit Log
  await runStep('Flow 11: Audit Log entry (POST /api/audit-logs) returns 201', async () => {
    const res = await request('/audit-logs', {
      method: 'POST',
      body: JSON.stringify({
        tenant_id: TENANT_ID,
        action: 'MATTER_UPDATED',
        resource_type: 'matter',
        resource_id: testMatterId,
        details: { note: 'Workflow automated test verification' },
      }),
    });

    if (res.status !== 201) throw new Error(`Expected 201 Created, got ${res.status}: ${JSON.stringify(res.body)}`);
    testAuditLogId = res.body.data.id;
    return `Audit Log ID: ${testAuditLogId}`;
  });

  // 12. Flow: Auth & USCIS Forms
  await runStep('Flow 12a: Staff Login (POST /api/auth/login) returns 200 with JWT token', async () => {
    const res = await request('/auth/login', {
      method: 'POST',
      body: JSON.stringify({
        email: 'attorney@serawitlaw.com',
        password: 'password123',
      }),
    });

    if (res.status !== 200) throw new Error(`Expected 200 OK, got ${res.status}`);
    if (!res.body.token) throw new Error('Missing JWT token');
    return `Logged in as attorney with valid token`;
  });

  await runStep('Flow 12b: USCIS Forms Catalog (GET /api/uscis-forms) returns 200', async () => {
    const res = await request('/uscis-forms');
    if (res.status !== 200) throw new Error(`Expected 200 OK, got ${res.status}`);
    if (!Array.isArray(res.body.data) || res.body.data.length === 0) {
      throw new Error('Expected list of USCIS forms');
    }
    return `Retrieved ${res.body.data.length} USCIS forms`;
  });

  // --- CLEANUP ---
  console.log('\n--- Cleaning up temporary test records ---');
  try {
    const { 
      Lead, Appointment, Client, Matter, IntakeResponse, InjuryCaseDetail,
      Task, Document, Invoice, Payment, MessageThread, Message, AuditLog 
    } = await import('../src/models/index.js');

    if (testAuditLogId) await AuditLog.destroy({ where: { id: testAuditLogId } });
    if (testThreadId) {
      await Message.destroy({ where: { thread_id: testThreadId } });
      await MessageThread.destroy({ where: { id: testThreadId } });
    }
    if (testPaymentId) await Payment.destroy({ where: { id: testPaymentId } });
    if (testInvoiceId) await Invoice.destroy({ where: { id: testInvoiceId } });
    if (testDocId) await Document.destroy({ where: { id: testDocId } });
    if (testTaskId) await Task.destroy({ where: { id: testTaskId } });
    if (testStaffApptId) await Appointment.destroy({ where: { id: testStaffApptId } });
    if (testBookingApptId) await Appointment.destroy({ where: { id: testBookingApptId } });
    if (testMatterId) {
      await InjuryCaseDetail.destroy({ where: { matter_id: testMatterId } });
      await IntakeResponse.destroy({ where: { matter_id: testMatterId } });
      await Matter.destroy({ where: { id: testMatterId } });
    }
    if (testClientId) await Client.destroy({ where: { id: testClientId } });
    if (testContactLeadId) await Lead.destroy({ where: { id: testContactLeadId } });
    if (testBookingLeadId) await Lead.destroy({ where: { id: testBookingLeadId } });

    console.log('[PASS] Test cleanup completed successfully.');
  } catch (cleanErr) {
    console.warn('[WARN] Cleanup error:', cleanErr.message);
  }

  // --- SUMMARY ---
  const passed = results.filter(r => r.status === 'PASS').length;
  const failed = results.filter(r => r.status === 'FAIL').length;
  console.log(`\n========================================`);
  console.log(`SUMMARY: ${passed} passed, ${failed} failed out of ${results.length} tests.`);
  console.log(`========================================`);

  if (failed > 0) {
    process.exit(1);
  } else {
    process.exit(0);
  }
}

main().catch(err => {
  console.error('Fatal test error:', err);
  process.exit(1);
});
