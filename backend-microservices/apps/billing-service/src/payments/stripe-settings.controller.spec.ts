import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { hash } from 'bcryptjs';
import { StripeSettingsModule } from './stripe-settings.module';
import { StripeStore } from './stripe-store';

describe('Tenant Stripe settings', () => {
  const route = '/api/payments/stripe/settings';
  const query = jest.fn();
  const run = jest.fn((_tenant, work) => work({ query }));
  const original = { ...process.env };
  let app: INestApplication;
  let user: { id: string; tenant_id: string; user_type: string; aal: string };

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [StripeSettingsModule] })
      .overrideProvider(StripeStore)
      .useValue({ run })
      .compile();
    app = moduleRef.createNestApplication();
    app.use((req: { user?: typeof user }, _res: unknown, next: () => void) => {
      req.user = user;
      next();
    });
    await app.init();
  });

  beforeEach(() => {
    query.mockReset();
    run.mockClear();
    delete process.env.STRIPE_WEBHOOK_ORIGIN;
    delete process.env.STRIPE_TEST_ONLY;
    delete process.env.STRIPE_CONNECT_SECRET_KEY;
    delete process.env.STRIPE_CONNECT_PUBLISHABLE_KEY;
    delete process.env.STRIPE_CONNECT_WEBHOOK_SECRET;
    process.env.STRIPE_MODE = 'TEST';
    user = { id: 'staff', tenant_id: 'firm', user_type: 'staff', aal: 'aal2' };
  });

  afterAll(async () => {
    process.env = original;
    await app.close();
  });

  it('distinguishes a wrong password, no password and an existing payment factor without changing credentials', async () => {
    const password_hash = await hash('fixture', 4);
    const enroll = () => request(app.getHttpServer()).post('/api/payments/stripe/enroll');
    query.mockResolvedValueOnce({ rows: [{ password_hash }] })
      .mockResolvedValueOnce({ rows: [{ password_hash: null }] })
      .mockResolvedValueOnce({ rows: [{ password_hash, confirmed: true }] })
      .mockResolvedValueOnce({ rows: [{ password_hash }] });
    const wrong = await enroll().send({ password: 'incorrect' }).expect(403);
    expect(wrong.body.message).toMatch(/did not match/);
    const missing = await enroll().send({ password: 'fixture' }).expect(403);
    expect(missing.body.message).toMatch(/Set a staff sign-in password/);
    const confirmed = await enroll().send({ password: 'fixture' }).expect(409);
    expect(confirmed.body.message).toMatch(/already set up/);
    await enroll().send({}).expect(400);
    expect(query).toHaveBeenCalledTimes(4);
  });

  it('rejects unrestricted keys and keys from the wrong mode before enrollment', async () => {
    for (const key of ['sk_test_example', 'sk_live_example', 'rk_live_example']) {
      await request(app.getHttpServer()).post('/api/payments/stripe/connect')
        .send({ key, mode: 'TEST' }).expect(400);
    }
    expect(run).not.toHaveBeenCalled();
  });

  it('advertises the test-only tunnel and blocks a matching live key before contacting Stripe', async () => {
    process.env.STRIPE_TEST_ONLY = 'true';
    process.env.STRIPE_WEBHOOK_ORIGIN = 'https://sandbox.example.com';
    for (const action of ['connect', 'rotate']) {
      await request(app.getHttpServer()).post('/api/payments/stripe/' + action)
        .send({ mode: 'LIVE', key: 'rk_live_example' }).expect(400);
    }
    expect(run).not.toHaveBeenCalled();
    query.mockResolvedValueOnce({ rows: [{ tenant_id: 'firm', confirmed: true }] })
      .mockResolvedValueOnce({ rows: [] });
    await request(app.getHttpServer()).get(route).expect(200, {
      enrolled: true, mode: 'TEST', testOnly: true, webhookReady: true, data: [],
      connect: { available: false, webhookReady: false,
        checks: { publishableKey:false,serverKey:false,origin:true,signingSecret:false } },
    });
  });

  it('serves the settings route before an HTTPS endpoint or account exists', async () => {
    query.mockResolvedValueOnce({ rows: [{ tenant_id: 'firm', confirmed: false }] })
      .mockResolvedValueOnce({ rows: [] });
    await request(app.getHttpServer()).get(route + '?tenant_id=another')
      .expect('Cache-Control', 'no-store')
      .expect(200, { enrolled: false, mode: 'TEST', webhookReady: false, data: [],
        connect: { available: false, webhookReady: false,
          checks: { publishableKey:false,serverKey:false,origin:false,signingSecret:false } } });
    expect(run.mock.calls.map(([tenant]) => tenant)).toEqual(['firm', 'firm']);
    expect(query.mock.calls[0][1]).toEqual(['staff', 'firm']);
  });

  it('does not expose a stored routing token without an origin', async () => {
    query.mockResolvedValueOnce({ rows: [{ tenant_id: 'firm', confirmed: true }] })
      .mockResolvedValueOnce({ rows: [{ mode: 'TEST', token: 'private', status: 'ACTIVE' }] });
    const response = await request(app.getHttpServer()).get(route).expect(200);
    expect(response.body.data).toEqual([{ mode: 'TEST', status: 'ACTIVE' }]);
  });

  it('requires a verified staff session and active administrator membership', async () => {
    user.aal = 'aal1';
    await request(app.getHttpServer()).get(route).expect(403);
    user.aal = 'aal2';
    user.user_type = 'client';
    await request(app.getHttpServer()).get(route).expect(403);
    expect(run).not.toHaveBeenCalled();
    user.user_type = 'staff';
    query.mockResolvedValueOnce({ rows: [] });
    await request(app.getHttpServer()).get(route).expect(403);
    expect(query).toHaveBeenCalledTimes(1);
  });
});
