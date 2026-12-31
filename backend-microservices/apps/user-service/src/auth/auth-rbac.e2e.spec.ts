import { INestApplication, ValidationPipe } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { JwtService } from '@nestjs/jwt';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { AuthModule, JwtAuthGuard, PermissionsGuard } from '@workspace/auth';
import { PrismaService } from '../prisma/prisma.service';
import { RolesController } from '../roles/roles.controller';

describe('Auth & RBAC HTTP Integration (user-service)', () => {
  let app: INestApplication;
  let jwtService: JwtService;

  const mockPrisma = {
    customRole: {
      findMany: jest.fn().mockResolvedValue([]),
      create: jest.fn().mockResolvedValue({ id: 'role-1', name: 'Senior Paralegal', permissions: ['manage_matters'] }),
    },
  };

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [AuthModule],
      controllers: [RolesController],
      providers: [
        { provide: PrismaService, useValue: mockPrisma },
        { provide: APP_GUARD, useClass: JwtAuthGuard },
        { provide: APP_GUARD, useClass: PermissionsGuard },
      ],
    }).compile();

    app = moduleRef.createNestApplication();
    app.useGlobalPipes(new ValidationPipe({ whitelist: true, transform: true }));
    await app.init();
    jwtService = moduleRef.get(JwtService);
  });

  afterAll(async () => {
    await app.close();
  });

  it('rejects unauthenticated requests to /api/roles', async () => {
    await request(app.getHttpServer()).get('/api/roles').expect(403);
  });

  it('forbids CLIENT role from creating custom roles', async () => {
    const clientToken = await jwtService.signAsync({ id: 'c1', role: 'CLIENT', tenant_id: 't1', user_type: 'client' });
    await request(app.getHttpServer())
      .post('/api/roles')
      .set('Authorization', `Bearer ${clientToken}`)
      .send({ name: 'HackRole', permissions: ['manage_team'] })
      .expect(403);
  });

  it('blocks a password-only staff session before evaluating permissions', async () => {
    const adminToken = await jwtService.signAsync({ id: 'u1', role: 'FIRM_ADMIN', tenant_id: 't1', user_type: 'staff' });
    await request(app.getHttpServer()).get('/api/roles').set('Authorization', `Bearer ${adminToken}`).expect(403);
  });

  it('allows a verified FIRM_ADMIN to create custom roles', async () => {
    const adminToken = await jwtService.signAsync({ id: 'u1', role: 'FIRM_ADMIN', tenant_id: 't1', user_type: 'staff', aal: 'aal2' });
    const res = await request(app.getHttpServer())
      .post('/api/roles')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ name: 'Senior Paralegal', permissions: ['manage_matters'] })
      .expect(201);

    expect(res.body.success).toBe(true);
    expect(res.body.data.name).toBe('Senior Paralegal');
  });
});
