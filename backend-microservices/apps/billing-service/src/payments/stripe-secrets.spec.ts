import { randomBytes } from 'node:crypto';
import { mkdtempSync, writeFileSync, unlinkSync, rmdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { StripeSecrets } from './stripe-secrets';

describe('VPS billing keys', () => {
  const root = mkdtempSync(join(tmpdir(), 'billing-key-test-'));
  const path = join(root, 'stripe.key');
  const key = randomBytes(32).toString('hex');
  const purpose = 'TEST/api/config-a';
  const secret = 'rk_test_fixture';
  beforeEach(() => writeFileSync(path, key, { mode: 0o600 }));
  afterAll(() => {
    unlinkSync(path);
    rmdirSync(root);
  });

  it('uses fresh authenticated ciphertext and survives restarts', () => {
    const ring = new StripeSecrets(path);
    const value = ring.seal('a', purpose, secret);
    expect(value).not.toContain(secret);
    expect(ring.seal('a', purpose, secret)).not.toBe(value);
    expect(new StripeSecrets(path).open('a', purpose, value)).toBe(secret);
  });

  it.each([
    ['b', purpose],
    ['a', 'LIVE/api/config-a'],
    ['a', 'TEST/api/config-b'],
    ['a', 'TEST/webhook/config-a'],
    ['a', 'mfa/user-a'],
  ])('rejects a different tenant or purpose (%s, %s)', (tenant, otherPurpose) => {
    const ring = new StripeSecrets(path);
    expect(() => ring.open(tenant, otherPurpose, ring.seal('a', purpose, secret))).toThrow('unavailable');
  });

  it('fails closed on damaged or unconverted data', () => {
    const ring = new StripeSecrets(path);
    const parts = ring.seal('a', purpose, secret).split('.');
    const data = Buffer.from(parts[2], 'base64url');
    data[28] ^= 1;
    parts[2] = data.toString('base64url');
    for (const invalid of [parts.join('.'), '', 'external:reference', secret]) {
      expect(() => ring.open('a', purpose, invalid)).toThrow('unavailable');
    }
  });

  it('uses the first key for new writes and retained keys for reads', () => {
    const old = new StripeSecrets(path).seal('a', purpose, secret);
    const next = randomBytes(32).toString('hex');
    writeFileSync(path, next + '\n' + key + '\n');
    const ring = new StripeSecrets(path);
    const rotated = ring.seal('a', purpose, ring.open('a', purpose, old));
    writeFileSync(path, next);
    const current = new StripeSecrets(path);
    expect(current.open('a', purpose, rotated)).toBe(secret);
    expect(() => current.open('a', purpose, old)).toThrow('unavailable');
  });

  it('never generates a replacement on missing or invalid key files', () => {
    expect(() => new StripeSecrets(join(root, 'absent'))).toThrow('unavailable');
    writeFileSync(path, 'bad');
    expect(() => new StripeSecrets(path)).toThrow('unavailable');
  });
});
