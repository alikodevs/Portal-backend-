import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { PermissionsGuard } from '../common/guards/permissions.guard';
import { MailService } from '../mail/mail.service';
import { PrismaService } from '../prisma/prisma.service';
import { SettingsController } from './settings.controller';

describe('Platform settings', () => {
  const path = '/api/platform/admin/settings';
  const query = jest.fn();
  let app: INestApplication;
  let role: string;

  beforeAll(async () => {
    const module = await Test.createTestingModule({
      controllers: [SettingsController],
      providers: [
        PermissionsGuard,
        { provide: MailService, useValue: { enabled: false } },
        {
          provide: PrismaService,
          useValue: { platformSetting: { findUnique: async () => null }, $queryRaw: query },
        },
      ],
    }).compile();
    app = module.createNestApplication();
    app.use((req: { user?: { role: string } }, _res: unknown, next: () => void) => {
      req.user = { role };
      next();
    });
    app.useGlobalGuards(module.get(PermissionsGuard));
    await app.init();
  });

  afterAll(() => app.close());

  it('advertises monitoring separately from platform Stripe configuration', async () => {
    role = 'PLATFORM_ADMIN';
    const response = await request(app.getHttpServer()).get(path).expect(200);
    expect(response.body.capabilities.firmPaymentHealth).toBe(true);
    expect(query).not.toHaveBeenCalled();
  });

  it('requires manage_settings even when billing settings are readable', async () => {
    role = 'FINANCE';
    await request(app.getHttpServer()).get(path).expect(200);
    await request(app.getHttpServer()).get(path + '/stripe-health').expect(403);
    expect(query).not.toHaveBeenCalled();
  });

  it('returns the requested page of health rows for a platform owner', async () => {
    role = 'OWNER';
    const rows = [{ firm: 'Test firm', environment: 'TEST', state: 'ACTIVE', pending: 1, failed: 0, discrepancies: null }];
    query.mockResolvedValueOnce(rows);
    await request(app.getHttpServer()).get(path + '/stripe-health?page=2').expect(200, rows);
    expect(query).toHaveBeenCalledWith(expect.any(Array), 25);
  });
});
