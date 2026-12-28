import { Test } from '@nestjs/testing';
import { MattersController } from './matters.controller';
import { PrismaService } from '../prisma/prisma.service';
import { EventBusService } from '@workspace/event-bus';

describe('MattersController', () => {
  let controller: MattersController;
  const mockPrisma = {
    matter: {
      findMany: jest.fn().mockResolvedValue([{ id: 'm1', title: 'I-485 Filing' }]),
    },
  };
  const mockEventBus = { publish: jest.fn() };

  beforeEach(async () => {
    const moduleRef = await Test.createTestingModule({
      controllers: [MattersController],
      providers: [
        { provide: PrismaService, useValue: mockPrisma },
        { provide: EventBusService, useValue: mockEventBus },
      ],
    }).compile();
    controller = moduleRef.get(MattersController);
  });

  it('scopes findAll to clientId when user is CLIENT', async () => {
    const res = await controller.findAll({
      user: { id: 'client-1', role: 'CLIENT', tenant_id: 'tenant-1' },
      headers: {},
    });
    expect(mockPrisma.matter.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { tenantId: 'tenant-1', clientId: 'client-1' },
      }),
    );
    expect(res.success).toBe(true);
    expect(res.count).toBe(1);
  });
});

