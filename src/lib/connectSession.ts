import type { StripeConnectInstance } from '@stripe/connect-js/pure';

// Stripe logout also invalidates the Stripe user session. Closing a panel must
// only detach its DOM and stop secret renewal, even during a React remount.
let current: Pick<StripeConnectInstance, 'logout'> | undefined;

export function rememberConnectSession(instance: Pick<StripeConnectInstance, 'logout'>) {
  current = instance;
}

export function endConnectSession() {
  const instance = current;
  current = undefined;
  if (instance) void instance.logout().catch(() => console.warn('[StripeConnect] logout.failed'));
}
