import { readFileSync, unwatchFile, watchFile } from 'node:fs';
import { parse } from 'dotenv';
import { connectAvailability } from '../apps/billing-service/src/payments/stripe-connect';

export function sandboxKeys(config: NodeJS.ProcessEnv) {
  const { checks } = connectAvailability(config);
  return {
    STRIPE_CONNECT_PUBLISHABLE_KEY: checks.publishableKey ? config.STRIPE_CONNECT_PUBLISHABLE_KEY! : '',
    STRIPE_CONNECT_SECRET_KEY: checks.serverKey ? config.STRIPE_CONNECT_SECRET_KEY! : '',
    STRIPE_CONNECT_WEBHOOK_SECRET: checks.signingSecret ? config.STRIPE_CONNECT_WEBHOOK_SECRET! : '',
  };
}

// Local sandbox only. Saving the webhook signing secret must not restart the Quick Tunnel.
export function watchConnectFile(path: string, env = process.env, onReload?: () => void) {
  if (env.STRIPE_MODE !== 'TEST' || env.STRIPE_TEST_ONLY !== 'true')
    throw new Error('Requires the local TEST sandbox');
  function reload() {
    let values: NodeJS.ProcessEnv = {};
    try {
      values = parse(readFileSync(path));
    } catch {
      console.warn('Sandbox credentials unavailable. Stripe Connect disabled until the file is restored.');
    }
    Object.assign(env, sandboxKeys(values));
    onReload?.();
    const { available, webhookReady } = connectAvailability(env);
    console.log(
      'Local Connect settings reloaded. TEST keys present',
      available,
      'Webhook settings present',
      webhookReady,
    );
  }
  watchFile(path, { interval: 1500, persistent: false }, reload);
  return () => unwatchFile(path, reload);
}
