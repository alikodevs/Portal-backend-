import { INestApplication, ValidationPipe } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { Prisma } from '@prisma/client/billing';
import { PrismaService } from '../prisma/prisma.service';
import { AppModule } from '../app.module';
import { PaymentsController } from './payments.controller';
import { PaymentPlansController } from '../payment-plans/payment-plans.controller';
import { AppointmentBillingController, CheckoutController } from '../invoices/checkout.controller';
import { SettlementService } from './settlement.service';
import { StripeService } from './stripe.service';

const tenantId = '00000000-0000-4000-8000-000000000001';
const invoiceId = '00000000-0000-4000-8000-000000000002';

function fixture() {
  const tx = {
    $executeRaw: jest.fn(),
    $queryRaw: jest.fn(),
    invoice: {
      findFirst: jest.fn().mockResolvedValue({
        id: invoiceId,
        tenantId,
        status: 'DUE',
        amount: new Prisma.Decimal(100),
        currency: 'USD',
        payments: [
          { status: 'SUCCESS', amount: new Prisma.Decimal('20.10') },
          { status: 'FAILED', amount: new Prisma.Decimal(20) },
        ],
      }),
      create: jest
        .fn()
        .mockResolvedValue({ id: invoiceId, amount: new Prisma.Decimal(30), currency: 'USD', payments: [] }),
      update: jest.fn(),
    },
    payment: {
      findFirst: jest.fn(),
      create: jest.fn().mockResolvedValue({ id: 'payment', invoiceId, status: 'SUCCESS', amount: 30 }),
    },
    outboxEvent: { create: jest.fn() },
    paymentPlan: { findMany: jest.fn().mockResolvedValue([{ id: 'plan' }]) },
    paymentReminder: { findMany: jest.fn().mockResolvedValue([{ id: 'reminder' }]) },
  };
  const db = { ...tx, $transaction: jest.fn((fn) => fn(tx)) };
  const stripe = { createCheckoutSession: jest.fn().mockResolvedValue({ url: 'checkout', sessionId: 'cs_1' }) };
  return { tx, db, stripe, service: new SettlementService(db as any, stripe as any) };
}

describe('billing routes', () => {
  let app: INestApplication;
  const { db, stripe } = fixture();
  const oldKey = process.env.INTERNAL_SERVICE_KEY;
  beforeAll(async () => {
    process.env.INTERNAL_SERVICE_KEY = 'local-test';
    const controllers = Reflect.getMetadata('controllers', AppModule).filter((c: any) =>
      [PaymentPlansController, PaymentsController, CheckoutController].includes(c),
    );
    const mod = await Test.createTestingModule({
      controllers,
      providers: [
        SettlementService,
        { provide: PrismaService, useValue: db },
        { provide: StripeService, useValue: stripe },
      ],
    }).compile();
    app = mod.createNestApplication();
    app.use((req: any, _res: any, next: any) => {
      req.user = { tenant_id: tenantId, id: 'u1', role: 'CLIENT' };
      next();
    });
    app.useGlobalPipes(new ValidationPipe({ whitelist: true, transform: true }));
    await app.init();
  });
  afterAll(async () => {
    if (oldKey === undefined) delete process.env.INTERNAL_SERVICE_KEY;
    else process.env.INTERNAL_SERVICE_KEY = oldKey;
    await app.close();
  });
  afterEach(() => jest.restoreAllMocks());

  it.each([
    ['plans', 'plan'],
    ['reminders', 'reminder'],
  ])('dispatches %s to the list handler', async (path, id) => {
    const r = await request(app.getHttpServer())
      .get('/api/payments/' + path)
      .expect(200);
    expect(r.body.data[0].id).toBe(id);
    expect(db.payment.findFirst).not.toHaveBeenCalled();
  });
  it('accepts the public page payload and uses only the firm reservation fee', async () => {
    jest.spyOn(global, 'fetch').mockResolvedValue(
      Response.json({
        data: {
          appointment: {
            id: 'appt',
            referenceNumber: 'CONS-1',
            consultationFee: '30.00',
            lead: { email: 'a@example.org' },
          },
          lead: { tenantId },
        },
      }),
    );
    const r = await request(app.getHttpServer())
      .post('/api/payments/stripe/public-booking-session')
      .set('x-tenant-slug', 'firm')
      .send({
        name: 'A',
        email: 'a@example.org',
        dateTime: '2099-01-02T10:00:00Z',
        appointmentType: 'CONSULT',
        applicationType: 'TPS',
        consultationType: 'VIDEO',
        bookingDetails: {},
      })
      .expect(201);
    expect(r.body.url).toBe('checkout');
    expect(stripe.createCheckoutSession).toHaveBeenCalledWith(
      expect.objectContaining({
        amountCents: 3000,
        metadata: expect.objectContaining({ appointmentId: 'appt', tenantId }),
      }),
    );
  });
  it('starts checkout for just the outstanding amount', async () => {
    await request(app.getHttpServer())
      .post('/api/invoices/' + invoiceId + '/checkout')
      .expect(201);
    expect(stripe.createCheckoutSession).toHaveBeenCalledWith(expect.objectContaining({ amountCents: 7990 }));
    expect(db.invoice.findFirst).toHaveBeenCalledWith(
      expect.objectContaining({ where: { id: invoiceId, tenantId, clientId: 'u1' } }),
    );
  });
  it('verifies inline payments against the reservation before recording them', async () => {
    const retrieveIntent = jest
      .fn()
      .mockResolvedValue({
        id: 'pi_sample',
        status: 'succeeded',
        amount_received: 3000,
        currency: 'usd',
        metadata: { kind: 'inline-booking', tenantId, email: 'a@example.org' },
      });
    const record = jest.fn().mockResolvedValue({ invoiceId, id: 'p' });
    const controller = new AppointmentBillingController({} as any, { retrieveIntent } as any, { record } as any);
    const args = {
      tenantId,
      email: 'a@example.org',
      amountCents: 3000,
      intentId: 'pi_sample',
      appointmentId: 'a',
      clientId: 'c',
    };
    await expect(controller.inline('local-test', { ...args, amountCents: 2500 })).rejects.toThrow('verified');
    expect(record).not.toHaveBeenCalled();
    await expect(controller.inline('local-test', args)).resolves.toEqual({ invoiceId, paymentId: 'p' });
    expect(record).toHaveBeenCalledTimes(1);
  });
  it('releases a reservation if Stripe fails to create the checkout session', async () => {
    const http = jest
      .spyOn(global, 'fetch')
      .mockResolvedValueOnce(
        Response.json({
          data: {
            appointment: { id: 'a', consultationFee: 30, lead: { email: 'a@example.org' } },
            lead: { tenantId },
          },
        }),
      )
      .mockResolvedValueOnce(Response.json({ success: true }));
    stripe.createCheckoutSession.mockRejectedValueOnce(new Error('offline'));
    await expect(app.get(SettlementService).startBooking({ 'x-tenant-id': tenantId }, {})).rejects.toThrow(
      'offline',
    );
    expect(JSON.parse(String(http.mock.calls[1][1]?.body))).toEqual({
      action: 'release',
      tenantId,
      appointmentId: 'a',
    });
  });
  it('retries practice confirmation after billing commit without recording a second payment', async () => {
    const { tx, service } = fixture();
    const http = jest
      .spyOn(global, 'fetch')
      .mockResolvedValueOnce(Response.json({}, { status: 503 }))
      .mockResolvedValueOnce(Response.json({ appointment: { status: 'CONFIRMED' } }));
    const session: any = {
      id: 'cs_1',
      payment_status: 'paid',
      amount_total: 3000,
      currency: 'usd',
      payment_intent: 'pi_1',
      metadata: { kind: 'booking', tenantId, amountCents: '3000', appointmentId: 'apt', clientId: 'test-client' },
    };
    await expect(service.fulfill(session)).rejects.toThrow();
    tx.payment.findFirst.mockResolvedValueOnce({ id: 'payment', invoiceId, status: 'SUCCESS', amount: 30 });
    await expect(service.fulfill(session)).resolves.toMatchObject({ appointment: { status: 'CONFIRMED' } });
    expect(http).toHaveBeenCalledTimes(2);
    expect(tx.invoice.create).toHaveBeenCalledTimes(1);
    expect(tx.payment.create).toHaveBeenCalledTimes(1);
    expect(tx.outboxEvent.create).toHaveBeenCalledTimes(1);
  });
});

describe('settlement', () => {
  it.each([
    [70, false],
    [79.9, true],
  ])('records %s against previous successful payments', async (amount, paid) => {
    const { tx, service } = fixture();
    await service.record({ tenantId, invoiceId, amount, provider: 'MANUAL' });
    expect(tx.invoice.update).toHaveBeenCalledTimes(paid ? 1 : 0);
    expect(tx.outboxEvent.create).toHaveBeenCalledTimes(1);
  });
  it.each([0, -1, 0.001, 80])('refuses invalid payment %s', async (amount) => {
    const { tx, service } = fixture();
    await expect(service.record({ tenantId, invoiceId, amount, provider: 'MANUAL' })).rejects.toThrow();
    expect(tx.payment.create).not.toHaveBeenCalled();
  });
  it('does not fulfill unpaid or mismatched sessions', async () => {
    const { tx, service } = fixture();
    const session: any = {
      id: 'cs_1',
      payment_status: 'unpaid',
      metadata: { kind: 'booking', tenantId, appointmentId: 'a', amountCents: '3000' },
    };
    await expect(service.fulfill(session)).resolves.toMatchObject({ paid: false });
    await expect(
      service.fulfill({ ...session, payment_status: 'paid', amount_total: 20, currency: 'usd' }),
    ).rejects.toThrow();
    expect(tx.payment.create).not.toHaveBeenCalled();
  });
});
