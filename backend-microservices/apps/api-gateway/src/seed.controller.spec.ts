import { ForbiddenException } from '@nestjs/common';
import { seed } from '../../../scripts/seed';
import { SeedController } from './seed.controller';

jest.mock('../../../scripts/seed', () => ({ seed: jest.fn() }));

describe('Demo seed endpoint', () => {
  const controller = new SeedController();
  const admin = { user: { role: 'SUPER_ADMIN' } };
  const env = process.env;
  beforeEach(() => {
    process.env = {
      ...env,
      NODE_ENV: 'test',
      ENABLE_DEMO_SEED: 'false',
      MAINTENANCE_MODE: 'false',
      ALLOW_PRODUCTION_SEED: 'false',
    };
    jest.clearAllMocks();
  });
  afterEach(() => {
    process.env = env;
  });

  it('defaults to disabled even for super admins', async () => {
    await expect(controller.run(admin)).rejects.toThrow(ForbiddenException);
    expect(seed).not.toHaveBeenCalled();
  });

  it('requires a super admin and explicit enablement in development', async () => {
    process.env.ENABLE_DEMO_SEED = 'true';
    await expect(controller.run({ user: { role: 'FIRM_ADMIN' } })).rejects.toThrow(ForbiddenException);
    await expect(controller.run(admin)).resolves.toMatchObject({ success: true });
    expect(seed).toHaveBeenCalledTimes(1);
  });

  it('requires both production flags independently of the development flag', async () => {
    Object.assign(process.env, { NODE_ENV: 'production', ENABLE_DEMO_SEED: 'true', MAINTENANCE_MODE: 'true' });
    await expect(controller.run(admin)).rejects.toThrow(ForbiddenException);
    Object.assign(process.env, { MAINTENANCE_MODE: 'false', ALLOW_PRODUCTION_SEED: 'true' });
    await expect(controller.run(admin)).rejects.toThrow(ForbiddenException);
    process.env.MAINTENANCE_MODE = 'true';
    await controller.run(admin);
    expect(seed).toHaveBeenCalledTimes(1);
  });
});
