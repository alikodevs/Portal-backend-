import { INestApplication } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { Test } from '@nestjs/testing';
import { createHmac } from 'node:crypto';
import request from 'supertest';
import { AuthModule, JwtAuthGuard, SubscriptionGuard } from '@workspace/auth';
import { CacheService } from '@workspace/cache';
import { PrismaService } from '../prisma/prisma.service';
import { SubscriptionSyncController } from './subscription-sync.controller';

describe('SubscriptionSyncController (HMAC + Replay Protection)', () => {
  let app: INestApplication;

  const mockPrisma = {
    tenant: {
      findFirst: jest.fn().mockResolvedValue({ id: 't-1', subdomain: 'addislaw', branding: {} }),
      update: jest.fn().mockResolvedValue({ id: 't-1', subdomain: 'addislaw' }),
    },
  };
  const mockCache = { set: jest.fn().mockResolvedValue(undefined) };

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [AuthModule],
      controllers: [SubscriptionSyncController],
      providers: [
        { provide: PrismaService, useValue: mockPrisma },
        { provide: CacheService, useValue: mockCache },
        { provide: APP_GUARD, useClass: JwtAuthGuard },
        { provide: APP_GUARD, useClass: SubscriptionGuard },
      ],
    }).compile();

    app = moduleRef.createNestApplication({ rawBody: true });
    await app.init();
  });

  afterAll(async () => {
    await app.close();
  });

  it('rejects expired timestamp', async () => {
    const oldTs = (Date.now() - 10 * 60 * 1000).toString();
    await request(app.getHttpServer())
      .post('/api/internal/subscription-sync')
      .set('x-platform-timestamp', oldTs)
      .set('x-platform-signature', 'abc')
      .send({ firmSlug: 'addislaw', status: 'SUSPENDED' })
      .expect(403);
  });

  it('accepts valid HMAC signature + timestamp and updates local Tenant', async () => {
    const payload = { firmSlug: 'addislaw', status: 'SUSPENDED', planKey: 'pro' };
    const ts = Date.now().toString();
    const secret = process.env.CONTROL_PLANE_WEBHOOK_SECRET || 'change-me-hmac-secret';
    const sig = createHmac('sha256', secret).update(`${ts}.${JSON.stringify(payload)}`).digest('hex');

    const res = await request(app.getHttpServer())
      .post('/api/internal/subscription-sync')
      .set('x-platform-timestamp', ts)
      .set('x-platform-signature', sig)
      .send(payload)
      .expect(201);

    expect(res.body.success).toBe(true);
    expect(res.body.status).toBe('SUSPENDED');
    expect(mockPrisma.tenant.update).toHaveBeenCalled();
  });
});
