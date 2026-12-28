import { createHmac } from 'node:crypto';
import { ForbiddenException, ConflictException } from '@nestjs/common';
import { PlatformDirectoryController } from './platform-directory.controller';
import { PrismaService } from '../prisma/prisma.service';

describe('Platform workspace directory', () => {
  const original = process.env.CONTROL_PLANE_WEBHOOK_SECRET;
  const secret = 'local-test-key';
  const tenant = { findMany: jest.fn(), findUnique: jest.fn(), create: jest.fn() };
  const controller = new PlatformDirectoryController({ tenant } as unknown as PrismaService);
  const provision = {
    operation: 'provision',
    name: 'Example',
    slug: 'example',
    email: 'admin@example.test',
    firmId: 'test-id',
  };
  beforeAll(() => {
    process.env.CONTROL_PLANE_WEBHOOK_SECRET = secret;
  });
  afterAll(() => {
    if (original === undefined) delete process.env.CONTROL_PLANE_WEBHOOK_SECRET;
    else process.env.CONTROL_PLANE_WEBHOOK_SECRET = original;
  });
  function call(
    body: typeof provision | { operation: string },
    time = Date.now(),
    scope = 'platform-directory.',
  ) {
    const timestamp = String(time);
    const rawBody = Buffer.from(JSON.stringify(body));
    const signature = createHmac('sha256', secret)
      .update(scope + timestamp + '.')
      .update(rawBody)
      .digest('hex');
    return controller.directory(signature, timestamp, { rawBody }, body);
  }
  it('requires a recent directory-specific signature', async () => {
    await expect(call({ operation: 'list' }, Date.now() - 90000)).rejects.toThrow(ForbiddenException);
    await expect(call({ operation: 'list' }, Date.now(), '')).rejects.toThrow(ForbiddenException);
    expect(tenant.findMany).not.toHaveBeenCalled();
  });
  it('creates a tenant without granting staff membership', async () => {
    tenant.findUnique.mockResolvedValueOnce(null);
    tenant.create.mockResolvedValueOnce({ id: 'existing-tenant' });
    await expect(call(provision)).resolves.toEqual({ id: 'existing-tenant' });
    expect(tenant.create.mock.calls[0][0].data).not.toHaveProperty('profiles');
  });
  it('preserves existing IDs and refuses to take over an unrelated tenant', async () => {
    tenant.findUnique
      .mockResolvedValueOnce({ id: 'existing-tenant', branding: { platformFirmId: 'test-id' } })
      .mockResolvedValueOnce({ id: 'unrelated', branding: {} });
    await expect(call(provision)).resolves.toEqual({ id: 'existing-tenant' });
    await expect(call(provision)).rejects.toThrow(ConflictException);
  });
});
