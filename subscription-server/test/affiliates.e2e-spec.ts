import { INestApplication } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { JwtModule, JwtService } from '@nestjs/jwt';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { AffiliatesController } from '../src/affiliates/affiliates.controller';
import { StripeConnectService } from '../src/affiliates/stripe-connect.service';
import { JwtAuthGuard } from '../src/common/guards/jwt-auth.guard';
import { PermissionsGuard } from '../src/common/guards/permissions.guard';
import { PrismaService } from '../src/prisma/prisma.service';

describe('Affiliates E2E (subscription-server)', () => {
  let app: INestApplication;
  let jwtService: JwtService;

  const mockPartner = {
    id: 'aff-1',
    adminUserId: 'sales-1',
    referralCode: 'SERA-ABC123',
    commissionRate: 20,
    status: 'ACTIVE',
    payoutMode: 'INSTANT_SPLIT',
    stripeAccountId: 'acct_123',
    stripeOnboardingComplete: true,
    adminUser: { id: 'sales-1', email: 'rep@serawitlaw.com', fullName: 'Rep One', role: 'SALES' },
  };

  const mockPrisma = {
    affiliatePartner: {
      findUnique: jest.fn().mockResolvedValue(mockPartner),
      findMany: jest.fn().mockResolvedValue([{ ...mockPartner, _count: { referrals: 2 } }]),
    },
    referralAttribution: {
      findMany: jest.fn().mockResolvedValue([
        {
          id: 'ref-1',
          firmId: 'firm-1',
          firm: {
            id: 'firm-1',
            name: 'Addis Law',
            subscriptions: [{ planId: 'plan-1', plan: { name: 'Pro', monthlyPrice: 299 } }],
          },
        },
      ]),
    },
  };

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [JwtModule.register({ secret: 'test-secret' })],
      controllers: [AffiliatesController],
      providers: [
        { provide: PrismaService, useValue: mockPrisma },
        { provide: StripeConnectService, useValue: {} },
        { provide: APP_GUARD, useClass: JwtAuthGuard },
        { provide: APP_GUARD, useClass: PermissionsGuard },
      ],
    }).compile();

    app = moduleRef.createNestApplication();
    await app.init();
    jwtService = moduleRef.get(JwtService);
  });

  afterAll(async () => {
    await app.close();
  });

  it('lets platform admins see the team without a personal affiliate and denies sales reps', async () => {
    mockPrisma.affiliatePartner.findUnique.mockClear();
    const path = '/api/platform/admin/affiliates';
    await request(app.getHttpServer()).get(path).auth(jwtService.sign({ role: 'SALES' }), { type: 'bearer' }).expect(403);
    const res = await request(app.getHttpServer()).get(path)
      .auth(jwtService.sign({ role: 'PLATFORM_ADMIN' }), { type: 'bearer' }).expect(200);
    expect(res.body.data[0]._count.referrals).toBe(2);
    expect(mockPrisma.affiliatePartner.findUnique).not.toHaveBeenCalled();
  });

  it('returns auto-calculated subscription commission for SALES rep', async () => {
    const token = await jwtService.signAsync({ id: 'sales-1', role: 'SALES' });
    const res = await request(app.getHttpServer())
      .get('/api/platform/sales/referrals')
      .set('Authorization', `Bearer ${token}`)
      .expect(200);

    expect(res.body.data[0].subscription.monthlyPrice).toBe(299);
    expect(res.body.data[0].subscription.calculatedCommissionAmount).toBe(59.8);
  });

  it('blocks SALES role from approving commissions', async () => {
    const token = await jwtService.signAsync({ id: 'sales-1', role: 'SALES' });
    await request(app.getHttpServer())
      .patch('/api/platform/admin/commissions/c1/approve')
      .set('Authorization', `Bearer ${token}`)
      .expect(403);
  });
});
