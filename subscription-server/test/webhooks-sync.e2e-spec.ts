import { INestApplication } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { JwtModule } from '@nestjs/jwt';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { CommissionService } from '../src/affiliates/commission.service';
import { StripeBillingService } from '../src/billing/stripe-billing.service';
import { WebhookController } from '../src/billing/webhook.controller';
import { JwtAuthGuard } from '../src/common/guards/jwt-auth.guard';
import { PrismaService } from '../src/prisma/prisma.service';
import { TenantSyncService } from '../src/sync/tenant-sync.service';

describe('Stripe Webhooks & Tenant Sync E2E (subscription-server)', () => {
  let app: INestApplication;

  const mockFirm = {
    id: 'firm-1',
    name: 'Addis Law',
    slug: 'addislaw',
    stripeCustomerId: 'cus_123',
    apiBaseUrl: 'https://addislaw.example.com',
    subscriptions: [{ id: 'sub-1', plan: { key: 'pro', features: { maxStaff: 25 } } }],
  };

  const mockPrisma = {
    $transaction(work: (tx: unknown) => Promise<unknown>) {
      return work(this);
    },
    processedEvent: {
      findUnique: jest.fn().mockResolvedValue(null),
      createMany: jest.fn().mockResolvedValue({ count: 1 }),
    },
    platformFirm: {
      findUnique: jest.fn().mockResolvedValue(mockFirm),
      update: jest.fn().mockResolvedValue(mockFirm),
    },
    platformInvoice: { create: jest.fn().mockResolvedValue({ id: 'pinv-1', amount: 299 }) },
    platformSubscription: {
      update: jest.fn().mockResolvedValue({}),
      findUnique: jest.fn().mockResolvedValue({ id: 'sub-1', firmId: 'firm-1', firm: mockFirm }),
    },
  };

  const mockStripeBilling = { constructWebhookEvent: jest.fn() };
  const mockCommissions = {
    recordForPaidInvoice: jest.fn().mockResolvedValue({ id: 'c1' }),
    reverseInvoiceCommissions: jest.fn(),
  };
  const mockTenantSync = { dispatchToFirm: jest.fn().mockResolvedValue({ pushed: true }) };

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [JwtModule.register({ secret: 'test-secret' })],
      controllers: [WebhookController],
      providers: [
        { provide: PrismaService, useValue: mockPrisma },
        { provide: StripeBillingService, useValue: mockStripeBilling },
        { provide: CommissionService, useValue: mockCommissions },
        { provide: TenantSyncService, useValue: mockTenantSync },
        { provide: APP_GUARD, useClass: JwtAuthGuard },
      ],
    }).compile();

    app = moduleRef.createNestApplication({ rawBody: true });
    await app.init();
  });

  afterAll(async () => {
    await app.close();
  });

  it('handles invoice.paid, triggers commission calculation, and syncs tenant', async () => {
    mockStripeBilling.constructWebhookEvent.mockReturnValueOnce({
      id: 'evt_1',
      type: 'invoice.paid',
      data: { object: { id: 'inv_123', customer: 'cus_123', amount_paid: 29900 } },
    });

    await request(app.getHttpServer())
      .post('/api/platform/webhooks/stripe')
      .set('stripe-signature', 't=1,v1=sig')
      .send({ id: 'evt_1' })
      .expect(201);

    expect(mockCommissions.recordForPaidInvoice).toHaveBeenCalledWith('firm-1', 'Addis Law', 'pinv-1', 299);
    expect(mockTenantSync.dispatchToFirm).toHaveBeenCalledWith(
      'firm-1',
      'https://addislaw.example.com',
      expect.objectContaining({ firmSlug: 'addislaw', status: 'ACTIVE' }),
    );
  });

  it('skips commission and invoice duplication on repeated invoice events', async () => {
    mockCommissions.recordForPaidInvoice.mockClear();
    mockPrisma.platformInvoice.create.mockClear();
    mockPrisma.processedEvent.createMany.mockResolvedValueOnce({ count: 0 });
    mockStripeBilling.constructWebhookEvent.mockReturnValueOnce({
      id: 'evt_duplicate',
      type: 'invoice.paid',
      data: { object: { id: 'inv_123', customer: 'cus_123', amount_paid: 29900 } },
    });
    await request(app.getHttpServer())
      .post('/api/platform/webhooks/stripe')
      .set('stripe-signature', 'mock')
      .send({})
      .expect(201);
    expect(mockPrisma.platformInvoice.create).not.toHaveBeenCalled();
    expect(mockCommissions.recordForPaidInvoice).not.toHaveBeenCalled();
  });

  it('only reverses commissions for the matching fully refunded invoice', async () => {
    for (const [index, charge] of [
      { invoice: 'inv_123', refunded: false },
      { refunded: true },
      { invoice: 'inv_123', refunded: true },
    ].entries()) {
      mockStripeBilling.constructWebhookEvent.mockReturnValueOnce({
        id: 'refund_' + index,
        type: 'charge.refunded',
        data: { object: charge },
      });
      await request(app.getHttpServer())
        .post('/api/platform/webhooks/stripe')
        .set('stripe-signature', 'mock')
        .send({})
        .expect(201);
    }
    expect(mockCommissions.reverseInvoiceCommissions).toHaveBeenCalledTimes(1);
    expect(mockCommissions.reverseInvoiceCommissions).toHaveBeenCalledWith('inv_123');
  });

  it('handles customer.subscription.deleted and suspends tenant', async () => {
    mockStripeBilling.constructWebhookEvent.mockReturnValueOnce({
      id: 'evt_2',
      type: 'customer.subscription.deleted',
      data: { object: { id: 'sub_stripe_1' } },
    });

    await request(app.getHttpServer())
      .post('/api/platform/webhooks/stripe')
      .set('stripe-signature', 't=1,v1=sig')
      .send({ id: 'evt_2' })
      .expect(201);

    expect(mockTenantSync.dispatchToFirm).toHaveBeenCalledWith(
      'firm-1',
      'https://addislaw.example.com',
      expect.objectContaining({ firmSlug: 'addislaw', status: 'SUSPENDED' }),
    );
  });
});
