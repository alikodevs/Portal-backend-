import { spawn, type ChildProcess } from 'node:child_process';
import { existsSync, mkdirSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import {
  attachConnectListener,
  connectAvailability,
} from '../apps/billing-service/src/payments/stripe-connect';
import { events } from '../apps/billing-service/src/payments/stripe-settings.controller';
import { hostedEvents } from '../apps/billing-service/src/invoices/hosted-settlement';

const destination = 'http://127.0.0.1:15600/webhooks/stripe/connect';
const connectEvents = new Set([
  ...events.filter((type) => !type.startsWith('customer.subscription.')),
  ...hostedEvents,
  'account.updated',
]);

export function localListener(start = spawn) {
  let child: ChildProcess | undefined;
  let secret: string | undefined;
  let key: string | undefined;
  let publishable: string | undefined;
  const current = () =>
    key === process.env.STRIPE_CONNECT_SECRET_KEY &&
    publishable === process.env.STRIPE_CONNECT_PUBLISHABLE_KEY;
  const detach = attachConnectListener(() => (current() ? secret : undefined));
  function stop() {
    const old = child;
    child = undefined;
    secret = key = publishable = undefined;
    old?.kill();
  }

  function sync() {
    if (
      !connectAvailability().available ||
      process.env.STRIPE_TEST_ONLY !== 'true' ||
      process.env.NODE_ENV !== 'development'
    ) {
      stop();
      console.log('Stripe CLI waiting for the Connect TEST key pair in .secrets/stripe-local.env.');
      return;
    }
    if (child && current() && secret) return;
    stop();
    key = process.env.STRIPE_CONNECT_SECRET_KEY;
    publishable = process.env.STRIPE_CONNECT_PUBLISHABLE_KEY;
    const binary = join(homedir(), 'stripe-cli', 'stripe.exe');
    const command = process.platform === 'win32' && existsSync(binary) ? binary : 'stripe';
    // Older CLI releases also inspect the default profile before parsing --config.
    const profile = join(process.cwd(), '.secrets', 'stripe-cli-local');
    mkdirSync(profile, { recursive: true, mode: 0o700 });
    const env: NodeJS.ProcessEnv = {
      STRIPE_API_KEY: key,
      STRIPE_CLI_TELEMETRY_OPTOUT: '1',
      HOME: profile,
      USERPROFILE: profile,
      XDG_CONFIG_HOME: profile,
      APPDATA: profile,
      LOCALAPPDATA: profile,
    };
    for (const name of ['PATH', 'SystemRoot', 'TEMP', 'TMP'])
      if (process.env[name]) env[name] = process.env[name];
    const processRef = start(
      command,
      [
        'listen',
        '--skip-update',
        '--color',
        'off',
        '--project-name',
        'serawitlaw-local-test',
        '--config',
        join(profile, 'config.toml'),
        '--events',
        [...connectEvents].join(','),
        '--forward-connect-to',
        destination,
      ],
      { env, windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'] },
    );
    child = processRef;
    const closed = () => {
      if (child !== processRef) return;
      child = undefined;
      secret = key = publishable = undefined;
      console.warn(
        'Stripe CLI stopped. Check the CLI installation and sandbox permissions, then save the local settings to retry.',
      );
    };
    processRef.once('error', closed);
    processRef.once('exit', closed);
    // Read complete lines only. Never echo provider output or persist the listener secret.
    for (const stream of [processRef.stdout, processRef.stderr]) {
      let pending = '';
      stream?.on('data', (chunk) => {
        if (child !== processRef) return;
        const lines = (pending + String(chunk)).split(/[\r\n]/);
        pending = lines.pop()!.slice(-2048);
        for (const line of lines) {
          const match = line.match(/Ready!.*webhook signing secret is (whsec_[a-zA-Z0-9]{24,})(?:\s|$)/i);
          if (match && current()) {
            secret = match[1];
            console.log('Stripe CLI ready for signed TEST Connect events on loopback.');
          } else if (/disconnect|reconnect|connection (closed|lost)|websocket error/i.test(line)) {
            secret = undefined;
          }
        }
      });
    }
  }
  return {
    sync,
    close() {
      stop();
      detach();
    },
  };
}
