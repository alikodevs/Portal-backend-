import { Test } from '@nestjs/testing';
import { TenantsController } from './tenants.controller';
import { PrismaService } from '../prisma/prisma.service';
import { EventBusService } from '@workspace/event-bus';

describe('TenantsController', () => {
  let controller: TenantsController;
  const mockPrisma = {
    tenant: {
      findFirst: jest.fn(),
      create: jest.fn().mockResolvedValue({ id: 't1', name: 'Serawit Law', subdomain: 'serawit' }),
    },
  };
  const mockEventBus = { publish: jest.fn().mockResolvedValue(undefined) };

  beforeEach(async () => {
    const moduleRef = await Test.createTestingModule({
      controllers: [TenantsController],
      providers: [
        { provide: PrismaService, useValue: mockPrisma },
        { provide: EventBusService, useValue: mockEventBus },
      ],
    }).compile();
    controller = moduleRef.get(TenantsController);
  });

  it('creates tenant and publishes TENANT_PROVISIONED', async () => {
    const res = await controller.create({ name: 'Serawit Law', subdomain: 'SERAWIT' });
    expect(res.success).toBe(true);
    expect(mockEventBus.publish).toHaveBeenCalled();
  });
  it('loads public branding by slug while excluding private mail configuration', async () => {
    mockPrisma.tenant.findFirst.mockResolvedValueOnce({
      id: 'tenant',
      name: 'Test',
      primaryColor: '#fff',
      branding: { smtp: { host: 'private' }, consultation_pricing: { default_fee: 35 } },
    });
    const result = await controller.getCurrent({ headers: { 'x-tenant-slug': 'Example' } });
    expect(mockPrisma.tenant.findFirst).toHaveBeenCalledWith({ where: { subdomain: 'example' } });
    expect(result.data.primary_color).toBe('#fff');
    expect(result.data.branding).toEqual({ consultation_pricing: { default_fee: 35 } });
  });
});
