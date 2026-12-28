// Run node postman/gateway/generate.cjs to regenerate the importable files.
const fs = require('node:fs'),
  path = require('node:path'),
  assert = require('node:assert/strict');
const read = (f) => fs.readFileSync(path.resolve(__dirname, f), 'utf8');
const roles = {
  public: 'Public access',
  firmAdmin: 'FIRM_ADMIN',
  superAdmin: 'SUPER_ADMIN',
  attorney: 'ATTORNEY',
  paralegal: 'PARALEGAL',
  caseManager: 'CASE_MANAGER',
  intakeSpecialist: 'INTAKE_SPECIALIST',
  billingStaff: 'BILLING_STAFF',
  staff: 'STAFF',
  client: 'CLIENT',
  platform: 'Platform administration',
  integrations: 'Signed integrations',
};
const users = ['firmAdmin', 'superAdmin', 'client'];
const groupRoles = ['superAdmin', 'firmAdmin', 'client', 'platform'];
const groups = Object.fromEntries(
  groupRoles.map((k, i) => [
    k,
    {
      name:
        String(i).padStart(2, '0') +
        '  ' +
        (k === 'superAdmin'
          ? 'SUPER ADMIN'
          : k === 'firmAdmin'
            ? 'FIRM ADMIN'
            : k === 'client'
              ? 'CLIENT'
              : 'PLATFORM ADMIN'),
      item: [],
      description:
        k === 'platform'
          ? 'Platform control-plane requests use the Express cookie session and platform permissions.'
          : k === 'client'
            ? 'Client portal requests use the CLIENT bearer token. Public registration, intake and booking are grouped here without bearer authentication.'
            : k === 'superAdmin'
              ? 'Firm-service requests use the SUPER_ADMIN bearer token. Tenant administration and guarded demo seeding are included.'
              : 'Firm workspace requests are grouped here. The bearer token is FIRM_ADMIN. Specialized staff capabilities are represented as permission notes on requests.',
    },
  ]),
);
const targetRole = {
  public: 'client',
  integrations: 'platform',
  attorney: 'firmAdmin',
  paralegal: 'firmAdmin',
  caseManager: 'firmAdmin',
  intakeSpecialist: 'firmAdmin',
  billingStaff: 'firmAdmin',
  staff: 'firmAdmin',
  firmAdmin: 'firmAdmin',
  superAdmin: 'superAdmin',
  client: 'client',
  platform: 'platform',
};
const roleFor = (role, spec = '') =>
  role === 'public' && spec.split(' ')[1]?.startsWith('platform/') ? 'platform' : targetRole[role] || 'firmAdmin';
const vars = new Map(),
  secrets = new Set();
function v(key, value = '', secret = false) {
  if (!vars.has(key)) vars.set(key, value);
  if (secret) secrets.add(key);
  return '{{' + key + '}}';
}
const secret = (k) => v(k, '', true);
v('baseUrl', 'http://localhost:3000/api');
const slug = v('tenantSlug', 'serawit');
v('allowWrites', 'false');
for (const role of [...users, 'platform']) {
  v(role + 'Email', role === 'firmAdmin' ? 'admin@serawitlaw.com' : '');
  secret(role + 'Password');
  if (role !== 'platform') secret(role + 'Token');
}
const event = (listen, code) => ({
  listen,
  script: { type: 'text/javascript', exec: code.trim().split(/\r?\n/) },
});
// Keep the Postman sandbox scripts executable in the offline checks.
const script = (fn) => fn.toString().slice(fn.toString().indexOf('{') + 1, -1);
function prepare() {
  const url = pm.request.url.toString();
  const write = pm.request.method !== 'GET' && !url.endsWith('/auth/login');
  const inputs = [url, ...pm.request.headers.all().map((h) => h.value)];
  if (pm.request.body?.raw) inputs.push(pm.request.body.raw);
  if (pm.request.body?.formdata) pm.request.body.formdata.each((f) => inputs.push(f.value || ''));
  if (pm.request.auth?.type === 'bearer') inputs.push(pm.request.auth.parameters().get('token'));
  const keys = [...new Set(inputs.join(' ').match(/{{\w+}}/g) || [])].map((x) => x.slice(2, -2));
  const platformLogin = url.endsWith('/platform/admin/auth/login');
  const missing = keys.filter((k) => !(k === 'platformCode' && platformLogin) && !pm.variables.get(k));
  if (write && pm.variables.get('allowWrites') !== 'true') {
    console.warn('Skipped write. Enable allowWrites for individual test requests.');
    pm.execution.skipRequest();
  } else if (missing.length) {
    console.warn('Set environment variables first', missing.join(', '));
    pm.execution.skipRequest();
  } else {
    for (const key of keys) {
      if (pm.request.body?.raw?.includes('"{{' + key + '}}"')) {
        const escaped = JSON.stringify(String(pm.variables.get(key) ?? '')).slice(1, -1);
        if (escaped !== pm.variables.get(key)) pm.variables.set(key, escaped);
      }
    }
  }
}
function testResponse() {
  pm.test('Successful HTTP response', () => pm.expect(pm.response.code).to.be.within(200, 299));
  if ((pm.response.headers.get('Content-Type') || '').includes('application/json')) {
    pm.test('Valid JSON without a reported failure', () => {
      const result = pm.response.json();
      if (result) pm.expect(result.success).not.to.equal(false);
    });
  }
}
const collection = {
  info: {
    name: 'SerawitLaw | Gateway by role',
    schema: 'https://schema.getpostman.com/json/collection/v2.1.0/collection.json',
    description:
      'Select Gateway Local. The collection has four role folders: SUPER ADMIN, FIRM ADMIN, CLIENT and PLATFORM ADMIN. Writes except sign-in require allowWrites=true. Send mutations individually in a test workspace. Resource IDs are shared within one firm. Platform uses a cookie session. See postman/gateway/README.md.',
  },
  item: Object.values(groups),
  event: [event('prerequest', script(prepare)), event('test', script(testResponse))],
};
const header = (key, value) => ({ key, value, type: 'text' });
const file = (fields = {}, image = false) => ({
  mode: 'formdata',
  formdata: [
    {
      key: 'file',
      type: 'file',
      src: image ? null : 'postman/sample-upload.pdf',
      description: image ? 'Select a JPEG or PNG.' : 'Choose a local file or use the sample PDF.',
    },
    ...Object.entries(fields).map(([key, value]) => header(key, value)),
  ],
});
const json = (raw) => ({ mode: 'raw', raw, options: { raw: { language: 'json' } } });
const save = (key, field = 'data.id') => ({ save: { [key]: field } });
const query = (query) => ({ query });
const note = (note) => ({ note });
function add(who, section, spec, title, template, opts = {}) {
  for (const rawRole of who.split(' ')) {
    const role = roleFor(rawRole, spec);
    let body = template;
    const root = groups[role];
    if (!root) throw new Error('No exported role group for ' + rawRole);
    let folder = root.item.find((x) => x.name === section);
    if (!folder) {
      folder = { name: section, item: [] };
      root.item.push(folder);
    }
    const [method, pattern] = spec.split(' ');
    const urlPath = pattern.replace(/:(\w+)/g, (_, key) => v(key));
    const filters = Object.entries(opts.query || {}).map(([key, value]) => ({ key, value, disabled: true }));
    const url = {
      raw: '{{baseUrl}}/' + urlPath,
      host: ['{{baseUrl}}'],
      path: urlPath.split('/'),
      ...(filters.length ? { query: filters } : {}),
    };
    if (
      folder.item.some((existing) => existing.request?.method === method && existing.request?.url?.raw === url.raw)
    ) {
      continue;
    }
    const headers = [];
    if (rawRole === 'platform' && method !== 'GET') headers.push(header('x-pp-admin', '1'));
    if (
      rawRole !== 'platform' &&
      rawRole !== 'integrations' &&
      !pattern.startsWith('platform/') &&
      pattern !== 'health'
    )
      headers.push(header('x-tenant-slug', slug));
    const auth =
      users.includes(role) && !opts.login && rawRole !== 'public'
        ? { type: 'bearer', bearer: [header('token', secret(role + 'Token'))] }
        : { type: 'noauth' };
    if (auth.bearer) auth.bearer[0].type = 'string';
    if (
      role !== 'client' &&
      pattern === 'documents/upload' &&
      body?.mode === 'formdata' &&
      !body.formdata.some((f) => f.key === 'replace_document_id')
    ) {
      body = {
        ...body,
        formdata: [...body.formdata.filter((f) => f.key !== 'client_id'), header('client_id', client)],
      };
    }
    const request = {
      method,
      url,
      auth,
      header: headers,
      description:
        [
          opts.note,
          opts.save ? 'Saves ' + Object.keys(opts.save).join(', ') + ' in the selected environment.' : '',
          body?.mode === 'formdata' ? body.formdata[0].description : '',
        ]
          .filter(Boolean)
          .join('\n\n') || title + '.',
    };
    if (body) {
      request.body = body.mode ? body : json(JSON.stringify(body, null, 2));
      if (request.body.mode === 'raw') headers.push(header('Content-Type', 'application/json'));
    }
    for (const [key, value] of Object.entries(opts.headers || {})) headers.push(header(key, value));
    const item = { name: title, request };
    const events = [];
    if (opts.login) events.push(event('prerequest', "pm.environment.unset('" + role + "Token');"));
    if (opts.save || opts.test) {
      const lines = [
        'if (pm.response.code >= 200 && pm.response.code < 300) {',
        '  const result = pm.response.json();',
      ];
      if (opts.test) lines.push(opts.test);
      if (opts.save)
        for (const [key, field] of Object.entries(opts.save)) {
          v(key);
          lines.push(
            "  pm.test('Save " + key + "', () => {",
            '    const value = result.' + field + ';',
            "    pm.expect(value).to.be.a('string').and.not.empty;",
            "    pm.environment.set('" + key + "', value);",
            '  });',
          );
        }
      lines.push('}');
      events.push(event('test', lines.join('\n')));
    }
    if (opts.logout)
      events.push(event('test', "if (pm.response.code < 300) pm.environment.unset('" + role + "Token');"));
    if (events.length) item.event = events;
    folder.item.push(item);
  }
}
const rows = (who, section, data) => data.forEach((row) => add(who, section, ...row));
const full = 'Jamie Rivera',
  firm = 'Example Law',
  phone = '+12025550123',
  email = v('contactEmail', 'person@example.com');
const client = v('clientId'),
  matter = v('matterId'),
  invoice = v('invoiceId');
const appointment = v('appointmentDate', '2030-05-08T15:00:00.000Z'),
  due = v('dueDate', '2030-06-01T00:00:00.000Z');
const booking = {
  name: full,
  email,
  phone,
  appointmentType: 'CONSULT',
  applicationType: 'GREEN_CARD',
  consultationType: 'VIDEO',
  dateTime: appointment,
};
v('uscisFormCode', 'I-485');
rows('public', 'Start here', [
  ['GET health', 'Check gateway health'],
  ['GET tenants/current', 'Resolve firm by slug', null, save('tenantId')],
  ['GET auth/google/config', 'Get Google sign-in configuration'],
  ['GET payments/stripe/config', 'Get Stripe configuration'],
  ['GET uscis-forms', 'List USCIS forms', null, query({ case_type: 'GREEN_CARD' })],
  ['GET uscis-forms/:uscisFormCode', 'Get USCIS form'],
  ['GET auth/avatars/:avatarFile', 'Download avatar'],
]);
const reset = { email: v('resetEmail'), tenant_slug: slug };
rows('public', 'Client registration and password recovery', [
  [
    'POST auth/register',
    'Register client',
    { full_name: full, email: v('clientEmail'), password: secret('clientPassword'), tenant_slug: slug },
    save('signedInClientId', 'user.id'),
  ],
  ['POST auth/forgot-password', 'Request reset code', { ...reset, user_type: v('resetUserType', 'client') }],
  ['POST auth/verify-reset-code', 'Check emailed code', { email: reset.email, code: secret('resetCode') }],
  [
    'POST auth/reset-password',
    'Set new password',
    { ...reset, code: secret('resetCode'), new_password: secret('newPassword') },
  ],
]);
rows('public', 'Intake and booking', [
  [
    'POST leads',
    'Create lead',
    { full_name: full, email, phone, source: 'web', case_type: 'GREEN_CARD' },
    save('leadId'),
  ],
  [
    'POST intakes/public',
    'Submit contact form',
    { kind: 'contact', name: full, email, message: 'Please call me about a consultation.' },
    save('leadId', 'data.lead.id'),
  ],
  [
    'POST intakes/public',
    'Book consultation',
    { kind: 'booking', ...booking },
    save('appointmentId', 'data.appointment.id'),
  ],
]);
rows('public', 'Stripe checkout', [
  [
    'POST payments/stripe/create-payment-intent',
    'Create test payment intent',
    { amount: 100, email },
    save('paymentIntentId', 'paymentIntentId'),
  ],
  [
    'POST payments/stripe/public-booking-session',
    'Start paid booking checkout',
    booking,
    {
      ...save('sessionId', 'sessionId'),
      note: 'Use an available slot and a firm with a consultation fee. Complete checkout at the returned URL before verification.',
    },
  ],
  ['POST payments/stripe/verify-session', 'Verify completed checkout', { session_id: v('sessionId') }],
]);
for (const role of users) {
  const signIn = (google = false) =>
    add(
      role,
      'Sign in',
      'POST auth/' + (google ? 'google' : 'login'),
      google ? 'Sign in with Google' : 'Sign in as ' + roles[role],
      google
        ? {
            id_token: secret('firebaseIdToken'),
            portal: role === 'client' ? 'client' : 'staff',
            tenant_slug: slug,
          }
        : { email: v(role + 'Email'), password: secret(role + 'Password'), tenant_slug: slug },
      {
        login: true,
        note: 'Only a successful ' + roles[role] + ' login saves ' + role + 'Token.',
        test: [
          "  pm.test('Confirm " + roles[role] + " identity', () => {",
          "    pm.expect(result.user.role).to.equal('" + roles[role] + "');",
          "    pm.expect(result.token).to.be.a('string').and.not.empty;",
          "    pm.environment.set('" + role + "Token',result.token);",
          "    pm.environment.set('tenantId',result.user.tenant_id || result.user.tenantId);",
          role === 'client' ? "    pm.environment.set('signedInClientId',result.user.id);" : '',
          '  });',
        ].join('\n'),
      },
    );
  signIn();
  add(role, 'Sign in', 'GET auth/me', 'Check signed-in identity', null, {
    test: "  pm.test('Expected role', () => pm.expect(result.user.role).to.equal('" + roles[role] + "'));",
  });
  if (['client', 'staff'].includes(role)) signIn(true);
}
const admins = 'firmAdmin superAdmin',
  team = 'firmAdmin attorney paralegal caseManager',
  caseUsers = team + ' client';
const finance = 'billingStaff firmAdmin',
  consult = 'attorney firmAdmin',
  leadUsers = 'intakeSpecialist attorney caseManager firmAdmin';
const allStaff = users.filter((x) => x !== 'client').join(' ');
rows(allStaff, 'Dashboard', [
  ['GET dashboard/overview', 'View dashboard overview', null, query({ timeframe: '7d' })],
  ['GET dashboard/stats', 'Get firm statistics'],
  ['GET dashboard/todays-appointments', 'List today appointments'],
  ['GET dashboard/activity', 'View activity'],
]);
rows(leadUsers, 'Leads', [
  ['GET leads', 'List leads', null, query({ status: 'NEW' })],
  ['GET leads/:leadId', 'Get lead'],
  ['PUT leads/:leadId', 'Update lead', { status: 'CONTACTED', notes: 'Consultation requested.' }],
]);
add('firmAdmin', 'Leads', 'DELETE leads/:leadId', 'Delete lead');
add(
  'firmAdmin',
  'Clients',
  'POST clients',
  'Create client',
  { full_name: full, email: 'client+{{$timestamp}}@example.com', phone },
  save('clientId'),
);
add('firmAdmin attorney caseManager billingStaff', 'Clients', 'GET clients', 'List clients');
add('firmAdmin attorney caseManager billingStaff', 'Clients', 'GET clients/:clientId', 'Get client');
add('firmAdmin', 'Clients', 'PUT clients/:clientId', 'Update client', { phone, address: '123 Example Street' });
add('firmAdmin', 'Clients', 'DELETE clients/:clientId', 'Delete client');
add('client', 'My contact details', 'GET clients/:signedInClientId', 'Get my client record');
add('client', 'My contact details', 'PUT clients/:signedInClientId', 'Edit my contact details', { phone });

rows(consult, 'Appointments', [
  [
    'POST appointments',
    'Schedule consultation',
    {
      client_id: client,
      application_type: 'GREEN_CARD',
      appointment_type: 'CONSULT',
      consultation_type: 'VIDEO',
      date_time: appointment,
      consultation_fee: 0,
    },
    save('appointmentId'),
  ],
  ['PATCH appointments/:appointmentId/accept', 'Accept appointment'],
  ['PUT appointments/:appointmentId', 'Update appointment status', { status: 'BOOKED' }],
  ['POST appointments/:appointmentId/send-meeting-email', 'Send confirmed meeting details'],
  [
    'POST appointments/:appointmentId/convert-to-matter',
    'Convert to matter',
    { title: 'New consultation matter', caseType: 'GREEN_CARD', retainerAmount: 500 },
    save('matterId', 'data.matter.id'),
  ],
  ['POST appointments/:appointmentId/no-show', 'Record no-show'],
  ['DELETE appointments/:appointmentId', 'Delete appointment without payment history'],
]);
rows(consult + ' client', 'Appointments', [
  [
    'GET appointments',
    'List appointments',
    null,
    query({ status: 'CONFIRMED', date_from: '2030-05-01', date_to: '2030-05-31' }),
  ],
  ['GET appointments/:appointmentId', 'Get appointment'],
  [
    'POST appointments/:appointmentId/checkout',
    'Start checkout for unpaid appointment',
    null,
    save('sessionId', 'sessionId'),
  ],
  [
    'POST appointments/:appointmentId/reschedule',
    'Propose another time',
    { proposedDateTime: v('proposedDate', '2030-05-10T16:00:00.000Z'), reason: 'Scheduling conflict' },
  ],
  ['PATCH appointments/:appointmentId/reschedule/accept', 'Accept a proposal from the other party'],
  ['PATCH appointments/:appointmentId/cancel', 'Cancel appointment'],
  ['POST appointments/:appointmentId/cancel', 'Cancel appointment using POST'],
]);
rows(team, 'Matters', [
  [
    'POST matters',
    'Create matter',
    { title: 'Residency application', case_type: 'GREEN_CARD', client_id: client, practice_key: 'immigration' },
    save('matterId'),
  ],
  ['PUT matters/:matterId', 'Rename matter', { title: 'Residency application review' }],
  [
    'POST matters/assignments',
    'Assign employee',
    { matter_id: matter, employee_id: v('employeeId'), assignment_role: 'PARALEGAL' },
    save('assignmentId'),
  ],
  ['DELETE matters/assignments/:assignmentId', 'Remove assignment'],
]);
rows(caseUsers, 'Matters', [
  ['GET matters', 'List matters', null, query({ case_type: 'GREEN_CARD', stage: 'INTAKE' })],
  ['GET matters/:matterId', 'Get matter'],
]);
add('firmAdmin', 'Matters', 'DELETE matters/:matterId', 'Delete matter');
const injury = {
  injury_category: 'AUTO_ACCIDENT',
  accident_date: '2026-05-01',
  location: 'Example Avenue',
  injury_summary: 'Vehicle collision',
};
rows(caseUsers, 'Intake responses', [
  ['GET intakes', 'List intake responses', null, query({ matter_id: matter })],
  ['POST intakes', 'Save intake step', { matter_id: matter, step_key: 'contact', responses: { phone } }],
  ['GET intakes/injury/:matterId', 'Get injury details'],
  ['POST intakes/injury/:matterId', 'Save injury details', injury],
  ['PUT intakes/injury/:matterId', 'Update injury details', { ...injury, insurance_company: 'Example Insurance' }],
]);
rows(team, 'Tasks', [
  [
    'POST tasks',
    'Create client-visible task',
    { title: 'Upload identity document', matter_id: matter, client_visible: true, priority: 'MED', due_date: due },
    save('taskId'),
  ],
  ['PUT tasks/:taskId', 'Update task priority', { priority: 'HIGH' }],
]);
rows(caseUsers, 'Tasks', [
  ['GET tasks', 'List tasks', null, query({ matter_id: matter, status: 'OPEN' })],
  ['GET tasks/:taskId', 'Get task'],
  ['PATCH tasks/:taskId/complete', 'Toggle task completion'],
]);
add('firmAdmin', 'Tasks', 'DELETE tasks/:taskId', 'Delete task');
rows(caseUsers, 'Documents', [
  ['GET documents', 'List documents', null, query({ matter_id: matter })],
  [
    'POST documents/upload',
    'Upload document',
    file({ matter_id: matter, document_type: 'OTHER' }),
    save('documentId'),
  ],
  [
    'POST documents/upload',
    'Replace document',
    file({ matter_id: matter, document_type: 'OTHER', replace_document_id: v('documentId') }),
    save('documentId'),
  ],
  ['GET documents/:documentId', 'Get document metadata'],
  ['GET documents/:documentId/download', 'Download document'],
]);
rows(team, 'Documents', [
  [
    'POST documents',
    'Register existing document',
    {
      matter_id: matter,
      client_id: client,
      file_name: 'sample-upload.pdf',
      file_url: v('existingFileUrl'),
      mime_type: 'application/pdf',
      document_type: 'OTHER',
    },
    save('documentId'),
  ],
  ['PUT documents/:documentId', 'Update description', { document_type_other_text: 'Proof of residence' }],
  ['PATCH documents/:documentId/status', 'Approve document', { status: 'APPROVED', staff_comment: 'Reviewed' }],
]);
add('firmAdmin', 'Documents', 'DELETE documents/:documentId', 'Delete document');
rows(caseUsers, 'Messages', [
  ['GET messages/threads', 'List threads', null, query({ matter_id: matter })],
  ['GET messages/threads/:threadId', 'Get thread'],
  ['GET messages/:threadId', 'List thread messages'],
  ['POST messages/threads/:threadId/messages', 'Send reply', { text: 'Please confirm the appointment time.' }],
  [
    'POST messages/attachments',
    'Upload attachment',
    file(),
    {
      save: {
        attachmentUrl: 'url',
        attachmentFolder: "url.split('/').at(-2)",
        attachmentFile: "url.split('/').at(-1)",
      },
    },
  ],
  ['GET messages/attachments/:attachmentFolder/:attachmentFile', 'Download attachment'],
  [
    'POST messages',
    'Send an attachment',
    { thread_id: v('threadId'), text: 'Please see the attachment.', attachment_url: v('attachmentUrl') },
  ],
  ['PATCH messages/threads/:threadId/read', 'Mark thread read'],
]);
for (const role of caseUsers.split(' ')) {
  add(
    role,
    'Messages',
    'POST messages/threads',
    'Open thread',
    {
      ...(role === 'client' ? {} : { client_id: client }),
      matter_id: matter,
      subject: 'Case review',
      initial_message: 'Ready for review.',
    },
    save('threadId'),
  );
}
rows(finance, 'Invoices', [
  [
    'POST invoices',
    'Issue invoice',
    { client_id: client, amount: 300, currency: 'USD', due_date: due, invoice_number: 'TEST-{{$timestamp}}' },
    save('invoiceId'),
  ],
  ['PUT invoices/:invoiceId', 'Update unpaid invoice', { amount: 350, due_date: due }],
  ['POST invoices/:invoiceId/request-payment', 'Request payment'],
  ['POST invoices/:invoiceId/send-due-notice', 'Send due notice', { reminder_type: 'DUE_DATE_EMAIL' }],
]);
rows(finance + ' client', 'Invoices', [
  ['GET invoices', 'List invoices', null, query({ status: 'DUE', client_id: client })],
  ['GET invoices/:invoiceId', 'Get invoice'],
  ['POST invoices/:invoiceId/checkout', 'Start invoice checkout', null, save('sessionId', 'sessionId')],
  [
    'POST invoices/checkout',
    'Start checkout by invoice ID',
    { invoice_id: invoice },
    save('sessionId', 'sessionId'),
  ],
  ['GET invoices/:invoiceId/receipt', 'View HTML receipt'],
]);
rows(finance, 'Invoice adjustments', [
  ['PATCH invoices/:invoiceId/void', 'Void unpaid invoice'],
  ['DELETE invoices/:invoiceId', 'Delete unpaid invoice'],
]);
rows(finance, 'Payments', [
  [
    'POST payments',
    'Record partial manual payment',
    { invoice_id: invoice, amount: 50, provider: 'manual', provider_payment_id: 'test-{{$guid}}' },
    save('paymentId'),
  ],
  [
    'POST payments/plans',
    'Create payment plan',
    { client_id: client, total_amount: 300, monthly_amount: 100, number_of_months: 3, billing_start_date: due },
    save('paymentPlanId'),
  ],
]);
rows(finance + ' client', 'Payments', [
  ['GET payments', 'List payments'],
  ['GET payments/:paymentId', 'Get payment'],
  ['GET payments/plans', 'List payment plans'],
  ['GET payments/reminders', 'List reminders'],
]);
rows(finance, 'Reminder operations', [
  [
    'POST payments/reminders',
    'Schedule reminder',
    { invoice_id: invoice, scheduled_date: due, reminder_type: 'DUE_DATE_EMAIL' },
    save('reminderId'),
  ],
  ['PATCH payments/reminders/:reminderId/send', 'Send reminder now'],
  ['GET invoices/cron-status', 'Check billing worker status'],
  ['POST payments/reminders/process-due', 'Process due reminders', { force: false }],
  ['POST invoices/process-due-notifications', 'Process invoice notifications', { force: false }],
]);
rows('firmAdmin', 'Employees', [
  ['GET employees', 'List employees'],
  [
    'POST employees',
    'Add employee',
    { full_name: full, email: 'staff+{{$timestamp}}@example.com', role: 'PARALEGAL' },
    save('employeeId'),
  ],
  ['GET employees/:employeeId', 'Get employee'],
  ['PUT employees/:employeeId', 'Update department', { department: 'Case management' }],
  [
    'POST employees/:employeeId/credentials',
    'Configure staff access',
    { password: secret('employeePassword'), role: 'PARALEGAL', notify_email: false },
  ],
  ['POST employees/:employeeId/send-credentials', 'Email sign-in instructions', {}],
  ['GET employees/:employeeId/cases', 'List assigned matters'],
  [
    'POST employees/:employeeId/cases',
    'Replace all case assignments',
    { matter_ids: [matter], assignment_role: 'PARALEGAL' },
  ],
  ['DELETE employees/:employeeId', 'Delete employee'],
]);
rows('firmAdmin', 'Staff profiles and roles', [
  ['GET profiles', 'List staff profiles'],
  [
    'POST profiles',
    'Create staff profile',
    { email: 'profile+{{$timestamp}}@example.com', full_name: full, role: 'STAFF' },
    save('profileId'),
  ],
  ['GET profiles/:profileId', 'Get staff profile'],
  ['PUT profiles/:profileId', 'Update staff profile', { phone }],
  ['GET roles', 'List custom roles'],
  [
    'POST roles',
    'Create custom role',
    { name: 'Case reviewer', permissions: ['view_dashboard', 'manage_tasks'] },
    save('roleId'),
  ],
  [
    'PUT roles/:roleId',
    'Update custom permissions',
    { permissions: ['view_dashboard', 'manage_tasks', 'manage_documents'] },
  ],
  ['DELETE roles/:roleId', 'Delete custom role'],
]);
rows('firmAdmin', 'Practice setup', [
  ['GET practices', 'List practice areas'],
  [
    'GET practices/configuration',
    'Get practice configuration',
    null,
    note('Choose a practiceAreaId from the response.'),
  ],
  ['PATCH practices/areas/:practiceAreaId', 'Enable practice area', { enabled: true }],
  [
    'POST practices/matter-types',
    'Add matter type',
    {
      practice_area_id: v('practiceAreaId'),
      key: 'review_{{$timestamp}}',
      name: 'Application review',
      number_prefix: 'REV',
    },
    save('matterTypeId'),
  ],
  ['PATCH practices/matter-types/:matterTypeId', 'Rename matter type', { name: 'Application assessment' }],
  [
    'POST practices/stages',
    'Add stage',
    { matter_type_id: v('matterTypeId'), key: 'review', name: 'Review', client_name: 'In review', sort_order: 1 },
    save('stageId'),
  ],
  ['PATCH practices/stages/:stageId', 'Update stage', { client_name: 'Under review' }],
  ['DELETE practices/stages/:stageId', 'Delete stage'],
  ['PATCH uscis-forms/:uscisFormCode', 'Edit USCIS form', { description: 'Application for permanent residence' }],
]);
rows(admins, 'Audit trail', [
  ['GET audit-logs', 'List activity logs', null, query({ entity_type: 'matter' })],
  ['POST audit-logs', 'Record review', { entity_type: 'matter', entity_id: matter, action: 'REVIEWED' }],
]);
rows('firmAdmin', 'Firm settings', [
  ['PUT tenants/current', 'Update current firm', { tagline: 'Serving our community' }],
  ['GET tenants/smtp', 'Get mail configuration'],
  ['PUT tenants/smtp', 'Configure test SMTP', { host: v('smtpHost', 'localhost'), port: 1025, secure: false }],
  ['POST tenants/smtp/test', 'Check SMTP connection', { to: email }],
]);
rows('superAdmin', 'Tenant administration', [
  ['GET tenants', 'List firms'],
  [
    'POST tenants',
    'Create empty firm',
    { name: firm, subdomain: 'sample-{{$timestamp}}' },
    save('targetTenantId'),
  ],
  ['GET tenants/:targetTenantId', 'Get selected firm'],
  ['PUT tenants/:targetTenantId', 'Update selected firm', { time_zone: 'America/New_York' }],
  ['DELETE tenants/:targetTenantId', 'Delete empty firm'],
  [
    'POST tenants/provision',
    'Provision firm and administrator',
    { name: firm, slug: 'example-{{$timestamp}}', adminEmail: email, adminName: full },
    save('provisionedTenantId', 'tenantId'),
  ],
  [
    'POST seed',
    'Seed demo workspace',
    null,
    note('Requires explicit server-side demo seed flags. Use only in a demo workspace.'),
  ],
]);
rows(users.join(' '), 'Notifications', [
  ['GET notifications', 'List notifications'],
  ['PATCH notifications/:notificationId/read', 'Mark one read'],
  ['PATCH notifications/read-all', 'Mark all read'],
]);
rows('client staff', 'Push devices', [
  ['POST notifications/devices', 'Register push device', { token: secret('deviceToken'), platform: 'android' }],
  ['DELETE notifications/devices/:deviceToken', 'Unregister device'],
]);
rows('client staff firmAdmin', 'My account', [
  ['PUT auth/profile', 'Update notification preference', { email_notifications: true }],
  ['POST auth/avatar', 'Upload avatar', file({}, true), save('avatarFile', "avatar_url.split('/').pop()")],
]);
add(users.join(' '), 'End session', 'POST auth/logout', 'Sign out and clear this token', null, { logout: true });

// Platform admin uses one pp_admin cookie session. Read the permission on each route.
const platformRoutes = read('../../backend/src/routes/platformRoutes.js');
const rbac = read('../../backend/src/utils/platformRbac.js');
const permissions = Object.fromEntries(
  ['OWNER', 'ADMIN', 'SALES', 'SUPPORT', 'FINANCE', 'CONTENT'].map((role) => {
    const spec = rbac
      .split('export const ROLE_PERMISSIONS = {')[1]
      .split(role + ': ')[1]
      .split('\n')[0];
    const all = rbac.split('export const PERMISSIONS = [')[1].split('];')[0];
    return [
      role,
      [...(spec.startsWith('ALL') ? all : spec).matchAll(/'([^']+)'/g)]
        .map((m) => m[1])
        .filter((p) => !spec.includes("!== '" + p + "'")),
    ];
  }),
);
const sub = { planId: v('platformPlanId'), interval: 'MONTH', seats: 3 };
const bodies = {
  submitPublicLead: { kind: 'demo', full_name: full, firm_name: firm, email },
  submitPublicSupport: {
    name: full,
    email,
    subject: 'Getting started',
    message: 'Please send setup instructions.',
  },
  login: { email: v('platformEmail'), password: secret('platformPassword'), code: secret('platformCode') },
  updateMe: { name: full, email: v('platformEmail'), password: secret('platformPassword') },
  changePassword: { current: secret('platformPassword'), next: secret('nextPlatformPassword') },
  enable2fa: { code: secret('platformCode') },
  disable2fa: { password: secret('platformPassword') },
  acceptInvite: { token: secret('inviteToken'), name: full, password: secret('platformPassword') },
  createFirm: { name: firm, ownerName: full, ownerEmail: email },
  updateFirm: { city: 'Boston', state: 'MA' },
  setFirmStatus: { status: 'ACTIVE', reason: 'Completed onboarding' },
  addFirmUser: { name: full, email, role: 'ATTORNEY' },
  updateFirmUser: { status: 'ACTIVE' },
  upsertSubscription: sub,
  cancelSubscription: { atPeriodEnd: true },
  firmCheckoutLink: { ...sub, email: false },
  recordInvoice: { amount: 300, dueDate: due },
  updateInvoice: { status: 'OPEN' },
  createPlan: {
    code: 'test-{{$timestamp}}',
    name: 'Example team',
    tagline: 'Team workspace',
    monthlyPrice: 50,
    yearlyPrice: 40,
    features: ['Practice management'],
    highlight: false,
    status: 'COMING_SOON',
    sortOrder: 5,
    minSeats: 1,
    maxSeats: 20,
  },
  updatePlan: { name: 'Practice team' },
  createLead: { kind: 'DEMO', fullName: full, firmName: firm, email },
  updateLead: { phone },
  addLeadNote: { body: 'Follow up next week.' },
  createTicket: {
    requesterName: full,
    requesterEmail: email,
    subject: 'Getting started',
    body: 'How do I configure my practice?',
  },
  updateTicket: { priority: 'NORMAL' },
  addTicketMessage: { body: 'Reviewing this request.', internal: true },
  saveContentDraft: {
    value: [{ icon: 'calendar-check', title: 'Appointments', text: 'Coordinate consultation times.' }],
  },
  publishContent: { note: 'Publish approved changes' },
  inviteTeamMember: { email, name: full, role: 'SUPPORT' },
  updateTeamMember: { name: full },
  updatePlatformSettings: {
    leadNotifyEmails: [],
    supportEmail: email,
    foundingPlaces: 25,
    foundingDiscountPercent: 20,
    foundingDiscountMonths: 12,
    trialDays: 30,
    stripeFoundingCouponId: '',
    sendLeadAutoReply: true,
  },
};
const ids = {
  firms: 'platformFirmId',
  plans: 'platformPlanId',
  billing: 'platformInvoiceId',
  leads: 'platformLeadId',
  support: 'ticketId',
  team: 'teamMemberId',
  content: 'releaseId',
};
const captures = {
  createFirm: ids.firms,
  convertLead: ids.firms,
  recordInvoice: ids.billing,
  createPlan: ids.plans,
  createLead: ids.leads,
  createTicket: ids.support,
  addFirmUser: 'firmUserId',
  inviteTeamMember: ids.team,
};
const sections = {
  auth: 'Sign in and account',
  metrics: 'Overview',
  firms: 'Firms',
  users: 'User directory',
  plans: 'Plans',
  billing: 'Billing',
  leads: 'Sales leads',
  support: 'Support tickets',
  team: 'Team',
  audit: 'Audit',
  content: 'Website content',
  settings: 'Settings',
};
const titles = {
  login: 'Sign in to platform',
  me: 'Check platform identity',
  logout: 'Sign out of platform',
  updateMe: 'Update account',
  overview: 'Get metrics overview',
  setup2fa: 'Set up two-factor authentication',
  enable2fa: 'Enable two-factor authentication',
  disable2fa: 'Disable two-factor authentication',
  resetTeamMember2fa: 'Reset team member two-factor authentication',
};
v('contentKey', 'addons');
let platformCount = 0;
for (const [, mount, verb, route, handlers] of platformRoutes.matchAll(
  /(router|admin)\.(get|post|patch|put|delete)\('([^']+)', (.+)\);/g,
)) {
  const op = route === '/health' ? 'health' : handlers.split(', ').pop();
  const perm = handlers.match(/requirePlatformPerm\('([^']+)'\)/)?.[1];
  const eligible = perm ? Object.keys(permissions).filter((r) => permissions[r].includes(perm)) : [];
  if (perm) assert(eligible.length, perm);
  const subpath = route.replace(/^\/admin\//, '/'),
    key = subpath.split('/')[1];
  const admin = mount === 'admin' || route.startsWith('/admin/');
  const pattern =
    'platform' +
    (admin ? '/admin' : '') +
    subpath
      .replace(':id', ':' + ids[key])
      .replace(':userId', ':firmUserId')
      .replace(':token', ':inviteToken')
      .replace(':key', ':contentKey');
  const section = !admin
    ? 'Platform website'
    : op === 'logout'
      ? 'End session'
      : key === 'firms' && /subscription|checkout-link|portal-link|invoices/.test(route)
        ? 'Firm billing'
        : sections[key];
  assert(section, op);
  const options = note(
    perm
      ? 'Requires ' + perm + '. Eligible roles include ' + eligible.join(', ') + '.'
      : admin
        ? 'Uses the platform cookie jar. Complete two-factor authentication when required.'
        : 'Public platform route via Express.',
  );
  if (captures[op])
    Object.assign(
      options,
      save(captures[op], ['addFirmUser', 'inviteTeamMember'].includes(op) ? 'user.id' : 'id'),
    );
  if (op === 'login')
    options.test =
      "  pm.test('Platform login complete. If needsCode is true, set platformCode and retry.', () => pm.expect(result.ok).to.equal(true));";
  if (op === 'saveContentDraft') options.note += ' The example is for the addons content key.';
  if (op === 'updatePlatformSettings')
    options.note += ' Replaces the settings document. Review the current values first.';
  if (['listFirms', 'listLeads', 'listTickets', 'listInvoices'].includes(op))
    options.query = { page: '1', pageSize: '20' };
  const name = op.replace(/([a-z])([A-Z])/g, '$1 $2').toLowerCase();
  add(
    admin ? 'platform' : 'public',
    section,
    verb.toUpperCase() + ' ' + pattern,
    titles[op] || name[0].toUpperCase() + name.slice(1),
    bodies[op],
    options,
  );
  platformCount++;
}
assert.equal(platformCount, 69);
groups.platform.item.push(
  groups.platform.item.splice(
    groups.platform.item.findIndex((x) => x.name === 'End session'),
    1,
  )[0],
);
const signed =
  'Supply the exact unmodified JSON test event and matching fresh signature in the environment. No signing secret is needed in this collection.';
for (const [route, key] of [
  ['payments/stripe/webhook', 'billing'],
  ['platform/webhooks/stripe', 'platform'],
]) {
  add(
    'integrations',
    'Stripe',
    'POST ' + route,
    'Receive ' + key + ' Stripe event',
    json(secret(key + 'EventJson')),
    { note: signed, headers: { 'Stripe-Signature': secret(key + 'StripeSignature') } },
  );
}
add(
  'integrations',
  'Subscription sync',
  'POST internal/subscription-sync',
  'Receive signed subscription status',
  json(secret('subscriptionEventJson')),
  {
    note: signed,
    headers: {
      'X-Platform-Timestamp': v('subscriptionTimestamp'),
      'X-Platform-Signature': secret('subscriptionSignature'),
    },
  },
);
const environment = {
  name: 'SerawitLaw | Gateway Local',
  values: [...vars.entries()].map(([key, value]) => ({
    key,
    value,
    type: secrets.has(key) ? 'secret' : 'default',
    enabled: true,
  })),
  _postman_variable_scope: 'environment',
};
const output = (file, data) => {
  const text = JSON.stringify(data, null, 2) + '\n';
  if (process.argv.includes('--check'))
    assert.equal(read(file).replace(/\r\n/g, '\n'), text, file + ' is out of date');
  else fs.writeFileSync(path.resolve(__dirname, file), text);
};
output('SerawitLaw_Gateway.postman_collection.json', collection);
output('SerawitLaw_Gateway_Local.postman_environment.json', environment);
