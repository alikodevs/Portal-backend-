import { Test } from '@nestjs/testing';
import { NotificationsController } from './notifications.controller';
import { PrismaService } from '../prisma/prisma.service';

describe('NotificationsController', () => {
  let controller: NotificationsController;
  const mockPrisma = {
    notification: {
      findMany: jest.fn().mockResolvedValue([{ id: 'n1', title: 'Payment received' }]),
    },
  };

  beforeEach(async () => {
    const moduleRef = await Test.createTestingModule({
      controllers: [NotificationsController],
      providers: [{ provide: PrismaService, useValue: mockPrisma }],
    }).compile();
    controller = moduleRef.get(NotificationsController);
  });

  it('filters notifications for CLIENT user', async () => {
    const res = await controller.getNotifications({
      user: { id: 'client-1', role: 'CLIENT', tenant_id: 'tenant-1' },
      headers: {},
    });
    expect(mockPrisma.notification.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          tenantId: 'tenant-1',
          recipientType: 'CLIENT',
          OR: [{ recipientId: 'client-1' }, { recipientId: null }],
        },
      }),
    );
    expect(res.count).toBe(1);
  });
});

