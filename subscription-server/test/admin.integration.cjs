// Run after "npm run build" against a local development database with the current schema.
// Roll back all test writes. Do not send mail, create portal workspaces or contact Stripe.
const assert = require('node:assert/strict');
const { randomUUID, randomBytes } = require('node:crypto');
const { PrismaClient } = require('@prisma/client');
const { Test } = require('@nestjs/testing');
const { ValidationPipe } = require('@nestjs/common');
const request = require('supertest');
const bcrypt = require('bcryptjs');
const { authenticator } = require('otplib');
const origin = new URL(process.env.DATABASE_URL);
assert.ok(
  ['localhost', '127.0.0.1', 'postgres'].includes(origin.hostname) && origin.pathname === '/platform_db',
);
Object.assign(process.env, {
  SMTP_ENABLED: 'false',
  STRIPE_SECRET_KEY: '',
  PORTAL_SERVICE_URL: '',
  JWT_PLATFORM_SECRET: randomBytes(32).toString('hex'),
});
const { AppModule } = require('../dist/src/app.module');
const { PrismaService } = require('../dist/src/prisma/prisma.service');
const { GlobalHttpExceptionFilter } = require('../dist/src/common/filters/http-exception.filter');
const db = new PrismaClient();
const rollback = Error('Rollback integration records');

async function exercise(tx) {
  const testDb = new Proxy(tx, {
    get(target, key) {
      if (key === '$transaction')
        return (work) => (typeof work === 'function' ? work(tx) : Promise.all(work));
      if (key === 'onModuleInit' || key === 'onModuleDestroy') return undefined;
      return target[key];
    },
  });
  const ref = await Test.createTestingModule({ imports: [AppModule] })
    .overrideProvider(PrismaService)
    .useValue(testDb)
    .compile();
  const app = ref.createNestApplication();
  app.useGlobalPipes(new ValidationPipe({ transform: true, whitelist: true }));
  app.useGlobalFilters(new GlobalHttpExceptionFilter());
  await app.init();
  try {
    const email = randomUUID() + '@example.test';
    const password = randomUUID();
    await tx.platformAdminUser.create({
      data: { email, fullName: 'Integration Admin', passwordHash: await bcrypt.hash(password, 4) },
    });
    let token;
    let count = 0;
    async function call(method, path, data, status, session = token) {
      const url = '/api/platform/' + (path.startsWith('/') ? 'admin' + path : path);
      let req = request(app.getHttpServer())[method](url);
      if (session) req = req.auth(session, { type: 'bearer' });
      if (data) req = req.send(data);
      const response = await req;
      count++;
      if (status ? response.status !== status : response.status >= 300) {
        throw Error(
          method +
            ' ' +
            path.split('/invite/')[0] +
            ' ' +
            response.status +
            ' ' +
            String(response.body.message || '').slice(0, 140),
        );
      }
      return response.body;
    }
    const get = (path) => call('get', path);
    const post = (path, data = {}) => call('post', path, data);
    const patch = (path, data) => call('patch', path, data);
    const put = (path, data) => call('put', path, data);
    const del = (path) => call('delete', path);
    token = (await post('/auth/login', { email, password })).token;
    const me = await get('/auth/me');
    assert.equal(me.admin.email, email);
    const config = (await get('/settings')).settings;
    await put('/settings', { ...config, trialDays: 18, leadNotifyEmails: [], sendLeadAutoReply: false });
    const plan = await post('/plans', {
      name: 'Temporary plan',
      code: randomUUID(),
      monthlyPrice: 55,
      yearlyPrice: 45,
      minSeats: 1,
      maxSeats: 5,
      sortOrder: 2,
      status: 'ACTIVE',
      features: ['Cases'],
      highlight: false,
      tagline: 'Example',
    });
    await patch('/plans/' + plan.id, { monthlyPrice: 61 });
    const unused = await post('/plans', { key: randomUUID(), name: 'Unused', monthly_price: 9 });
    await del('/plans/' + unused.data.id);
    const firm = await post('/firms', {
      name: 'Temporary firm',
      ownerEmail: email,
      ownerName: 'Example Owner',
    });
    const base = '/firms/' + firm.id;
    await patch(base, { city: 'Boston' });
    assert.equal((await get(base)).city, 'Boston');
    await post(base + '/status', { status: 'TRIAL' });
    const owner = (await get(base)).users[0];
    await call('delete', base + '/users/' + owner.id, undefined, 409);
    await call('patch', base + '/users/' + owner.id, { role: 'STAFF' }, 409);
    await call('patch', base + '/users/' + owner.id, { status: 'DISABLED' }, 409);
    await patch(base + '/users/' + owner.id, { name: 'Changed Owner' });
    assert.equal((await get(base)).ownerName, 'Changed Owner');
    const member = await post(base + '/users', {
      name: 'Test Staff',
      email: 'contact@example.test',
      role: 'STAFF',
    });
    await patch(base + '/users/' + member.id, { status: 'DISABLED' });
    assert.equal(
      (await get('/users?q=contact%40example.test&status=DISABLED')).items.some((u) => u.id === member.id),
      true,
    );
    await del(base + '/users/' + member.id);
    await del(base);
    const lead = await post('/leads', {
      fullName: 'Example Lead',
      email,
      firmName: 'Example Practice',
      kind: 'PILOT',
    });
    const leadPath = '/leads/' + lead.id;
    await call('patch', leadPath, { stage: 'LOST', lostReason: '  ' }, 400);
    await patch(leadPath, { stage: 'LOST', lostReason: 'Timing' });
    await patch(leadPath, { stage: 'CONTACTED', ownerId: me.admin.id });
    await post(leadPath + '/notes', { body: 'Ready for trial' });
    assert.equal((await get(leadPath)).notes.length, 1);
    await call('delete', leadPath, undefined, 409);
    const batch = randomUUID();
    await tx.platformLead.createMany({ data: Array.from({ length: 26 }, (_, i) => ({
      fullName: batch, email: i + '@example.test', kind: 'DEMO', status: 'NEW',
    })) });
    const listUrl = '/leads?sort=fullName&direction=asc&stage=NEW&q=' + batch + '&pageSize=25&page=';
    const firstPage = await get(listUrl + '1');
    const secondPage = await get(listUrl + '2');
    assert.equal(firstPage.total, 26);
    assert.equal(firstPage.items.length, 25);
    assert.equal(secondPage.items.length, 1);
    assert.equal(new Set([...firstPage.items, ...secondPage.items].map(row => row.id)).size, 26);
    assert.equal((await get(listUrl + '1&board=true')).items.length, 25);
    await call('get', '/leads?sort=invalid', undefined, 400);
    await call('get', '/support?direction=sideways', undefined, 400);
    const converted = await post(leadPath + '/convert');
    assert.equal((await post(leadPath + '/convert')).id, converted.id);
    assert.equal((await get(leadPath)).stage, 'WON');
    const other = await post('public/leads', { full_name: 'Public lead', email, kind: 'demo' });
    await del('/leads/' + other.data.id);
    const path = '/firms/' + converted.id;
    await put(path + '/subscription', {
      planId: plan.id,
      interval: 'MONTH',
      seats: 2,
      status: 'ACTIVE',
      discountPercent: 10,
    });
    assert.equal((await get(path)).mrr, 10980);
    await post(path + '/subscription/cancel', { atPeriodEnd: true });
    assert.equal((await get(path)).subscription.cancelAtPeriodEnd, true);
    await post(path + '/subscription/resume');
    assert.ok(Array.isArray(await get('/billing/subscriptions')));
    const subscriptions = await get('/billing/subscriptions?q=Temporary%20plan&sort=seats&pageSize=1');
    assert.equal(subscriptions.items.length, 1);
    const ref = randomUUID();
    const invoice = await post(path + '/invoices', { amount: 27.95, number: ref, dueDate: '2020-01-01' });
    const overdue = '/billing/invoices?status=OVERDUE&sort=dueDate&q=' + ref;
    assert.equal((await get(overdue)).items[0].id, invoice.id);
    assert.equal((await get('/billing/invoices?status=OVERDUE')).total, (await get('/metrics/overview')).overdue.count);
    assert.equal(invoice.amountDue, 2795);
    await call('patch', '/billing/invoices/' + invoice.id, { status: 'PAID' }, 400);
    await patch('/billing/invoices/' + invoice.id, { status: 'VOID' });
    assert.equal((await get(overdue)).total, 0);
    await post(path + '/subscription/cancel', { atPeriodEnd: false });
    assert.equal((await get(path)).status, 'CANCELLED');
    const t = await post('/support', {
      firmId: converted.id,
      subject: 'Ticket',
      body: 'Initial question',
      requesterName: 'Contact',
      requesterEmail: email,
    });
    await patch('/support/' + t.id, { priority: 'HIGH', assigneeId: me.admin.id });
    assert.ok((await get('/support?priority=HIGH,URGENT&q=' + encodeURIComponent(email))).items.some(row => row.id === t.id));
    await post('/support/' + t.id + '/messages', { body: 'Private note', internal: true });
    await post('/support/' + t.id + '/messages', { body: 'Reply', internal: false, status: 'RESOLVED' });
    assert.equal((await get('/support/' + t.id)).messages.length, 3);
    const site = (await get('/content')).entries.find((e) => e.key === 'site');
    const title = 'Integration ' + randomUUID();
    await put('/content/site', { value: { ...site.draft, name: title } });
    assert.notEqual((await get('public/site')).site?.name, title);
    await post('/content/site/discard');
    await put('/content/site', { value: { ...site.draft, name: title } });
    const release = await post('/content/publish', { note: 'Temporary revision' });
    assert.equal((await get('public/site')).site.name, title);
    await post('/content/releases/' + release.id + '/restore');
    const applicantEmail = randomUUID() + '@example.test';
    const applicantPassword = randomUUID();
    await call('post', 'public/sales/register', {
      full_name: 'Self Registered Sales',
      email: applicantEmail,
      password: applicantPassword,
    }, undefined, null);
    const application = (await get('/sales-registrations')).items.find((row) => row.email === applicantEmail);
    assert.ok(application);
    await post('/sales-registrations/' + application.id + '/approve');
    const applicantToken = (await call('post', '/auth/login', {
      email: applicantEmail,
      password: applicantPassword,
    }, undefined, null)).token;
    const applicantProfile = await call('get', 'sales/me', undefined, undefined, applicantToken);
    assert.equal(applicantProfile.success, true);
    const salesEmail = randomUUID() + '@example.test';
    const link = await post('/team', { email: salesEmail, name: 'Sales Test', role: 'SALES' });
    const sales = (await get('/team')).find((u) => u.email === salesEmail);
    await post('/team/' + sales.id + '/revoke-invite');
    assert.equal((await get('/team?status=REVOKED&page=1&q=' + encodeURIComponent(salesEmail))).items[0].id, sales.id);
    await call('get', '/auth/invite/' + new URL(link.inviteUrl).searchParams.get('token'), undefined, 404);
    const second = await post('/team/' + sales.id + '/reinvite');
    for (const invite of [link, second]) {
      assert.equal(invite.delivery, 'disabled');
      assert.equal(invite.emailed, false);
    }
    const inviteToken = (url) => new URL(url).searchParams.get('token');
    await call('get', '/auth/invite/' + inviteToken(link.inviteUrl), undefined, 404);
    const accept = { token: inviteToken(second.inviteUrl), name: 'Sales Test', email: salesEmail, password };
    await call('post', '/auth/accept-invite', { ...accept, email }, 400);
    const salesToken = (await post('/auth/accept-invite', accept)).token;
    await call('post', '/auth/accept-invite', accept, 400);
    await call('get', 'sales/me', undefined, 200, salesToken);
    assert.equal((await call('get', 'sales/stripe/status', undefined, 200, salesToken)).mode, null);
    const partner = (await get('/affiliates')).data.find((row) => row.adminUserId === sales.id);
    await patch('/affiliates/' + partner.id, { commission_rate: 19 });
    assert.equal((await call('get', 'sales/me', undefined, 200, salesToken)).data.commissionRate, 19);
    assert.ok(Array.isArray((await get('/commissions')).data));
    await call('get', '/users', undefined, 403, salesToken);
    await call('get', '/team?page=1', undefined, 403, salesToken);
    const profile = (await call('get', 'sales/me', undefined, 200, salesToken)).data;
    const code = new URL(profile.referralLink).searchParams.get('ref');
    const referred = await post('public/leads', { full_name: 'Referred', email, kind: 'demo', referral_code: code });
    await call('delete', '/leads/' + referred.data.id, undefined, 409);
    const signup = await post('/leads/' + referred.data.id + '/convert');
    assert.equal((await tx.referralAttribution.findUnique({ where: { firmId: signup.id } })).affiliateId, partner.id);
    await patch('/team/' + sales.id, { status: 'DISABLED' });
    await call('get', 'sales/me', undefined, 401, salesToken);
    const setup = await post('/auth/2fa/setup');
    token = (await post('/auth/2fa/enable', { code: authenticator.generate(setup.secret) })).token;
    assert.equal((await post('/auth/login', { email, password })).needsCode, true);
    token = (await post('/auth/2fa/disable', { password })).token;
    token = (await patch('/auth/me', { name: 'Updated Admin' })).token;
    token = (await post('/auth/password', { current: password, next: randomUUID() })).token;
    assert.ok((await get('/audit')).total > 10);
    await post('/auth/logout');
    await call('get', '/auth/me', undefined, 401);
    console.log(count + ' admin workflow requests passed');
  } finally {
    await app.close();
  }
  throw rollback;
}
db.$transaction(exercise, { timeout: 90000 })
  .catch((e) => {
    if (e !== rollback) {
      console.error(e.message.slice(0, 300));
      process.exitCode = 1;
    } else console.log('Rolled back test records');
  })
  .finally(() => db.$disconnect());
