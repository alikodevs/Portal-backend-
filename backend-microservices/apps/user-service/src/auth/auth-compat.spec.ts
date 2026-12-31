jest.mock('firebase-admin/app', () => ({ getApps: () => [{}] }));
jest.mock('firebase-admin/auth', () => ({
  getAuth: () => ({
    verifyIdToken: jest.fn().mockResolvedValue({ email: 'staff@example.org', email_verified: true }),
  }),
}));

import { pbkdf2Sync } from 'node:crypto';
import { compare } from 'bcrypt';
import { AuthController } from './auth.controller';
import { verifyStoredPassword } from './password';

describe('migrated portal accounts', () => {
  const testPassword = 'example-password-only';
  const salt = 'ab'.repeat(16);
  const legacy = salt + ':' + pbkdf2Sync(testPassword, salt, 100000, 64, 'sha512').toString('hex');

  it('upgrades an imported profile only after a matching login', async () => {
    const profile = {
      id: 'staff',
      email: 'staff@example.org',
      tenantId: 'firm',
      role: 'STAFF',
      passwordHash: legacy,
    };
    const db = {
      tenant: { findFirst: jest.fn().mockResolvedValue({ id: 'firm' }) },
      profile: { findFirst: jest.fn().mockResolvedValue(profile), updateMany: jest.fn() },
    };
    const auth = new AuthController(
      db as any,
      { signAsync: jest.fn().mockResolvedValue('test') } as any,
      {} as any,
    );
    const res = await auth.login(
      { headers: {} },
      { email: profile.email, password: testPassword, firm_slug: 'demo' },
    );
    expect(res.user).not.toHaveProperty('passwordHash');
    expect(res.user).toMatchObject({ user_type: 'staff', aal: 'aal1' });
    expect(db.tenant.findFirst).toHaveBeenCalledWith({ where: { subdomain: 'demo' } });
    const upgrade = db.profile.updateMany.mock.calls[0][0];
    expect(upgrade.where).toEqual({ id: profile.id, passwordHash: legacy });
    expect(await compare(testPassword, upgrade.data.passwordHash)).toBe(true);
    expect(await verifyStoredPassword('different', legacy)).toBe(false);
  });

  it('accepts the Google staff portal request without creating a client', async () => {
    const db = {
      tenant: { findFirst: jest.fn().mockResolvedValue({ id: 'firm' }) },
      profile: {
        findFirst: jest
          .fn()
          .mockResolvedValue({ id: 's', email: 'staff@example.org', role: 'STAFF', tenantId: 'firm' }),
      },
    };
    const auth = new AuthController(
      db as any,
      { signAsync: jest.fn().mockResolvedValue('test') } as any,
      {} as any,
    );
    const login = await auth.googleSignIn(
      { headers: {} },
      { idToken: 'sample', portal: 'staff', firm_slug: 'example' },
    );
    expect(login.user).toMatchObject({ tenant_id: 'firm', user_type: 'staff', aal: 'aal1' });
  });

  it('refreshes a client profile without returning stored passwords', async () => {
    const db = {
      client: {
        findFirst: jest
          .fn()
          .mockResolvedValue({ id: 'c1', tenantId: 'firm', fullName: 'Client', passwordHash: 'unused' }),
      },
    };
    const auth = new AuthController(db as any, {} as any, {} as any);
    const res = await auth.getMe({ user: { id: 'c1', tenant_id: 'firm', user_type: 'client', role: 'CLIENT' } });
    expect(res.user).toMatchObject({ id: 'c1', full_name: 'Client', tenant_id: 'firm' });
    expect(res.user).not.toHaveProperty('passwordHash');
    expect(res.user).not.toHaveProperty('password_hash');
  });
});
