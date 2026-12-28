import { Test } from '@nestjs/testing';
import { PushController } from './push.controller';
import { PushService } from './push.service';

describe('PushController', () => {
  let controller: PushController;
  const mockPush = {
    registerDevice: jest.fn().mockResolvedValue({ id: 'd1', token: 'fcm-tok-1', platform: 'web' }),
    unregisterDevice: jest.fn().mockResolvedValue({ count: 1 }),
  };

  beforeEach(async () => {
    const moduleRef = await Test.createTestingModule({
      controllers: [PushController],
      providers: [{ provide: PushService, useValue: mockPush }],
    }).compile();
    controller = moduleRef.get(PushController);
  });

  it('registers device token for authenticated user', async () => {
    const res = await controller.register(
      { user: { id: 'c1', role: 'CLIENT', tenant_id: 't1' }, headers: {} },
      { token: 'fcm-tok-1', platform: 'web' },
    );
    expect(res.success).toBe(true);
    expect(mockPush.registerDevice).toHaveBeenCalledWith('t1', 'c1', 'CLIENT', 'fcm-tok-1', 'web');
  });
});
