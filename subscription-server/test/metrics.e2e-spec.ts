/// <reference types="jest" />
import { INestApplication, ValidationPipe } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { JwtModule, JwtService } from '@nestjs/jwt';
import { Test } from '@nestjs/testing';
import { Prisma } from '@prisma/client';
import request from 'supertest';
import { JwtAuthGuard } from '../src/common/guards/jwt-auth.guard';
import { PermissionsGuard } from '../src/common/guards/permissions.guard';
import { FirmsModule } from '../src/firms/firms.module';
import { PrismaModule } from '../src/prisma/prisma.module';
import { PrismaService } from '../src/prisma/prisma.service';

describe('Platform admin firm routes', () => {
  const path = '/api/platform/admin/metrics/overview';
  const prisma = {
    $transaction: (queries: Promise<unknown>[]) => Promise.all(queries),
    platformFirmUser: { findMany: jest.fn(), count: jest.fn() },
    platformFirm: {
      groupBy: jest.fn().mockResolvedValue([]),
      count: jest.fn().mockResolvedValue(0),
      findMany: jest.fn().mockResolvedValue([]),
    },
    platformAudit: { findMany: jest.fn().mockResolvedValue([]) },
    platformSetting: { findUnique: jest.fn().mockResolvedValue(null) },
    platformSubscription: { findMany: jest.fn().mockResolvedValue([]) },
    platformLead: {
      groupBy: jest.fn().mockResolvedValue([]),
      count: jest.fn().mockResolvedValue(0),
      findMany: jest.fn().mockResolvedValue([]),
    },
    platformTicket: { count: jest.fn().mockResolvedValue(0) },
    platformInvoice: {
      aggregate: jest.fn().mockResolvedValue({ _sum: { amount: null }, _count: 0 }),
      findMany: jest.fn().mockResolvedValue([]),
    },
  };
  let app: INestApplication;
  let jwt: JwtService;
  const getOverview = (role: string) =>
    request(app.getHttpServer())
      .get(path)
      .set('Authorization', 'Bearer ' + jwt.sign({ role }));

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [JwtModule.register({ secret: 'test-only' }), PrismaModule, FirmsModule],
      providers: [
        { provide: APP_GUARD, useClass: JwtAuthGuard },
        { provide: APP_GUARD, useClass: PermissionsGuard },
      ],
    })
      .overrideProvider(PrismaService)
      .useValue(prisma)
      .compile();
    app = moduleRef.createNestApplication();
    app.useGlobalPipes(new ValidationPipe({ whitelist: true, transform: true }));
    await app.init();
    jwt = moduleRef.get(JwtService);
  });

  afterAll(async () => {
    await app.close();
  });

  it('restricts the directory to platform admins and validates pagination', async () => {
    const users = '/api/platform/admin/users';
    await request(app.getHttpServer()).get(users).expect(401);
    await request(app.getHttpServer())
      .get(users)
      .auth(jwt.sign({ role: 'SALES' }), { type: 'bearer' })
      .expect(403);
    await request(app.getHttpServer())
      .get(users + '?pageSize=5000')
      .auth(jwt.sign({ role: 'PLATFORM_ADMIN' }), { type: 'bearer' })
      .expect(400);
    expect(prisma.platformFirmUser.findMany).not.toHaveBeenCalled();
  });

  it('filters the user page and its total by the same search, role and status', async () => {
    const row = { id: 'user-1', name: 'Kim', firm: { name: 'Example Law' } };
    prisma.platformFirmUser.findMany.mockResolvedValueOnce([row]);
    prisma.platformFirmUser.count.mockResolvedValueOnce(11);
    const { body } = await request(app.getHttpServer())
      .get('/api/platform/admin/users')
      .query({ q: ' Kim ', status: 'ACTIVE', role: 'ATTORNEY', page: 2, pageSize: 10 })
      .auth(jwt.sign({ role: 'PLATFORM_ADMIN' }), { type: 'bearer' })
      .expect(200);
    const where = {
      role: 'ATTORNEY',
      status: 'ACTIVE',
      OR: [
        { name: { contains: 'Kim', mode: 'insensitive' } },
        { email: { contains: 'Kim', mode: 'insensitive' } },
      ],
    };
    expect(prisma.platformFirmUser.findMany).toHaveBeenCalledWith(
      expect.objectContaining({ where, skip: 10, take: 10 }),
    );
    expect(prisma.platformFirmUser.count).toHaveBeenCalledWith({ where });
    expect(body).toEqual({ items: [row], total: 11, page: 2, pageSize: 10 });
  });

  it('blocks anonymous and sales requests before reading any metrics', async () => {
    prisma.platformFirm.groupBy.mockClear();
    await request(app.getHttpServer()).get(path).expect(401);
    await getOverview('SALES').expect(403);
    expect(prisma.platformFirm.groupBy).not.toHaveBeenCalled();
  });

  it('returns the dashboard shape with an empty database', async () => {
    const { body } = await getOverview('PLATFORM_ADMIN').expect(200);
    expect(body).toMatchObject({
      mrr: 0,
      arr: 0,
      arpa: 0,
      payingFirms: 0,
      mrrChange: null,
      series: [],
      planMix: [],
      firms: { total: 0 },
      support: { open: 0 },
      trialsEnding: [],
      leads: { newest: [], byStage: [], new30d: 0, winRate: null },
      overdue: { count: 0, total: 0, invoices: [] },
    });
  });

  it('counts distinct firms, sums dollars in cents, and computes the closed lead win rate', async () => {
    const plan = { name: 'Pro', monthlyPrice: new Prisma.Decimal('29.99') };
    prisma.platformSubscription.findMany
      .mockResolvedValueOnce([
        { firmId: 'a', plan },
        { firmId: 'a', plan },
        { firmId: 'b', plan },
      ])
      .mockResolvedValueOnce([{ firm: { id: 'c', name: 'Trial' }, currentPeriodEnd: '2026-12-30' }]);
    prisma.platformFirm.groupBy.mockResolvedValueOnce([
      { status: 'ACTIVE', _count: { _all: 2 } },
      { status: 'TRIAL', _count: { _all: 1 } },
    ]);
    prisma.platformLead.groupBy.mockResolvedValueOnce([
      { status: 'NEW', _count: { _all: 6 } },
      { status: 'WON', _count: { _all: 3 } },
      { status: 'LOST', _count: { _all: 1 } },
    ]);
    prisma.platformInvoice.aggregate.mockResolvedValueOnce({
      _sum: { amount: new Prisma.Decimal('8.01') },
      _count: 1,
    });
    const { body } = await getOverview('PLATFORM_ADMIN').expect(200);
    expect(prisma.platformSubscription.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { status: { in: ['ACTIVE', 'PAST_DUE'] } },
      }),
    );
    expect(body).toMatchObject({
      mrr: 8997,
      arr: 107964,
      payingFirms: 2,
      arpa: 4499,
      firms: { total: 3, ACTIVE: 2, TRIAL: 1 },
      planMix: [{ plan: 'Pro', mrr: 8997, firms: 2 }],
      leads: { won: 3, lost: 1, winRate: 0.75 },
      trialsEnding: [{ id: 'c', name: 'Trial', trialEndsAt: '2026-12-30' }],
      overdue: { total: 801, count: 1 },
    });
  });
});
