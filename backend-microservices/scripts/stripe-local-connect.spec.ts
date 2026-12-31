import { sandboxKeys, watchConnectFile } from './stripe-local-connect';
import { mkdtempSync, writeFileSync, unlinkSync, rmdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { randomBytes } from 'node:crypto';
import { EventEmitter } from 'node:events';
import { PassThrough } from 'node:stream';
import Stripe from 'stripe';
import { StripeWebhookController } from '../apps/billing-service/src/payments/stripe-webhook.controller';
import { localListener } from './stripe-local-listener';
import {
  connectAvailability,
  connectSigningSecret,
} from '../apps/billing-service/src/payments/stripe-connect';

describe('local Connect credential loading', () => {
  it('07 - leaving the local TEST sandbox requires a fresh listener before signed events resume', () => {
    const original = process.env;
    process.env = {
      NODE_ENV: 'development',
      STRIPE_MODE: 'TEST',
      STRIPE_TEST_ONLY: 'true',
      STRIPE_CONNECT_PUBLISHABLE_KEY: 'pk_test_fixture',
      STRIPE_CONNECT_SECRET_KEY: 'rk_test_fixture',
    };
    const child = Object.assign(new EventEmitter(), { stderr: new PassThrough(), kill: jest.fn() });
    const listener = localListener(jest.fn().mockReturnValue(child));
    try {
      listener.sync();
      child.stderr.write('Ready! Your webhook signing secret is whsec_test123456789012345678901234567890\n');
      expect(connectAvailability().webhookReady).toBe(true);

      process.env.STRIPE_TEST_ONLY = 'false';
      listener.sync();
      expect(connectAvailability().webhookReady).toBe(false);
      process.env.STRIPE_TEST_ONLY = 'true';
      expect(connectAvailability().webhookReady).toBe(false);
      expect(connectSigningSecret()).toBeUndefined();
    } finally {
      listener.close();
      process.env = original;
    }
  });

  it('requires a running TEST listener and drops its signing key on exit or key changes', async () => {
    const original = process.env;
    process.env = {
      NODE_ENV: 'development',
      STRIPE_MODE: 'TEST',
      STRIPE_TEST_ONLY: 'true',
      STRIPE_CONNECT_PUBLISHABLE_KEY: 'pk_test_fixture',
      STRIPE_CONNECT_SECRET_KEY: 'rk_test_fixture',
      STRIPE_CONNECT_WEBHOOK_SECRET: 'whsec_unrelated',
      DATABASE_URL: 'private',
    };
    const child = () =>
      Object.assign(new EventEmitter(), {
        stdout: new PassThrough(),
        stderr: new PassThrough(),
        kill: jest.fn(),
      });
    const first = child(),
      second = child();
    const spawn = jest.fn().mockReturnValueOnce(first).mockReturnValueOnce(second);
    const log = jest.spyOn(console, 'log').mockImplementation(() => {});
    const warn = jest.spyOn(console, 'warn').mockImplementation(() => {});
    const listener = localListener(spawn);
    try {
      listener.sync();
      expect(connectAvailability()).toMatchObject({ localCli: true, webhookReady: false });
      expect(connectSigningSecret()).toBeUndefined();
      const [, args, opts] = spawn.mock.calls[0];
      expect(args).toContain('--forward-connect-to');
      expect(args).toContain('http://127.0.0.1:15600/webhooks/stripe/connect');
      expect(args).not.toContain('--live');
      expect(args.join(' ')).not.toContain('rk_test_fixture');
      expect(opts.env.STRIPE_API_KEY).toBe('rk_test_fixture');
      expect(opts.env.DATABASE_URL).toBeUndefined();
      expect(opts.env.USERPROFILE).toBe(join(process.cwd(), '.secrets', 'stripe-cli-local'));
      expect(opts.env.HOME).toBe(opts.env.USERPROFILE);
      expect(opts.env.XDG_CONFIG_HOME).toBe(opts.env.USERPROFILE);
      first.stderr.write('Ready! Your webhook signing secret is whsec_abc');
      expect(connectAvailability().webhookReady).toBe(false);
      first.stderr.write('123456789012345678901234567890 (^C to quit)\n');
      expect(connectAvailability().webhookReady).toBe(true);
      expect(connectSigningSecret()).toBe('whsec_abc123456789012345678901234567890');
      const run = jest.fn();
      const webhook = new StripeWebhookController({
        route: async () => ({ tenant_id: 'tenant', config_id: 'config', mode: 'TEST' }),
        config: async () => ({
          tenant_id: 'tenant',
          id: 'config',
          account_id: 'acct_merchant',
          connection_type: 'CONNECT',
        }),
        run,
      } as any);
      const payload = JSON.stringify({
        account: 'acct_merchant',
        livemode: false,
        id: 'evt_one',
        type: 'invoice.paid',
        data: { object: { id: 'in_one' } },
      });
      const send = (secret: string) =>
        webhook.receive('connect', Stripe.webhooks.generateTestHeaderString({ payload, secret }), {
          rawBody: Buffer.from(payload),
        });
      await expect(send('whsec_unrelated')).rejects.toThrow('signature');
      expect(run).not.toHaveBeenCalled();
      await expect(send(connectSigningSecret()!)).resolves.toEqual({ received: true });
      expect(run).toHaveBeenCalledTimes(1);
      process.env.STRIPE_CONNECT_SECRET_KEY = 'rk_test_new';
      listener.sync();
      expect(first.kill).toHaveBeenCalled();
      expect(connectAvailability().webhookReady).toBe(false);
      second.stdout.write('Ready! Your webhook signing secret is whsec_test123456789012345678901234567890\n');
      first.emit('exit', 0);
      expect(connectAvailability().webhookReady).toBe(true);
      second.emit('exit', 1);
      expect(connectAvailability().webhookReady).toBe(false);
      await expect(send('whsec_test123456789012345678901234567890')).rejects.toThrow();
      expect(run).toHaveBeenCalledTimes(1);
      process.env.STRIPE_CONNECT_SECRET_KEY = 'sk_live_invalid';
      listener.sync();
      expect(spawn).toHaveBeenCalledTimes(2);
      expect(JSON.stringify([log.mock.calls, warn.mock.calls])).not.toMatch(/whsec_|rk_test_/);
    } finally {
      listener.close();
      process.env = original;
      log.mockRestore();
      warn.mockRestore();
    }
  });
  it('rejects live keys and reuse of the platform signing secret', () => {
    const values = sandboxKeys({
      STRIPE_CONNECT_SECRET_KEY: 'rk_live_disabled',
      STRIPE_CONNECT_PUBLISHABLE_KEY: 'pk_live_disabled',
      STRIPE_PLATFORM_WEBHOOK_SECRET: 'whsec_duplicate',
      STRIPE_CONNECT_WEBHOOK_SECRET: 'whsec_duplicate',
    });
    expect(Object.values(values)).toEqual(['', '', '']);
    expect(() => watchConnectFile('unused', { STRIPE_MODE: 'LIVE' })).toThrow('local TEST');
  });

  it('reloads only TEST Connect settings and preserves the current tunnel without revealing secrets', async () => {
    const folder = mkdtempSync(join(tmpdir(), 'local-connect-'));
    const path = join(folder, 'config.env');
    writeFileSync(path, '');
    const env: NodeJS.ProcessEnv = {
      STRIPE_MODE: 'TEST',
      STRIPE_TEST_ONLY: 'true',
      STRIPE_WEBHOOK_ORIGIN: 'https://sandbox.example.com',
    };
    const secret = randomBytes(16).toString('hex');
    const log = jest.spyOn(console, 'log').mockImplementation(() => {});
    const close = watchConnectFile(path, env);
    try {
      await new Promise((resolve) => setTimeout(resolve, 100));
      writeFileSync(
        path,
        [
          'STRIPE_MODE=LIVE',
          'STRIPE_WEBHOOK_ORIGIN=https://other.example.com',
          'STRIPE_CONNECT_SECRET_KEY=rk_test_' + secret,
          'STRIPE_CONNECT_PUBLISHABLE_KEY=pk_test_fake',
          'STRIPE_CONNECT_WEBHOOK_SECRET=whsec_' + secret,
        ].join('\n'),
      );
      for (let i = 0; i < 40 && !env.STRIPE_CONNECT_SECRET_KEY; i++)
        await new Promise((resolve) => setTimeout(resolve, 100));
      expect(env.STRIPE_CONNECT_SECRET_KEY).toBe('rk_test_' + secret);
      expect(env.STRIPE_CONNECT_WEBHOOK_SECRET).toBe('whsec_' + secret);
      expect(env.STRIPE_MODE).toBe('TEST');
      expect(env.STRIPE_WEBHOOK_ORIGIN).toBe('https://sandbox.example.com');
      expect(JSON.stringify(log.mock.calls)).not.toContain(secret);
    } finally {
      close();
      log.mockRestore();
      unlinkSync(path);
      rmdirSync(folder);
    }
  }, 10000);
});
