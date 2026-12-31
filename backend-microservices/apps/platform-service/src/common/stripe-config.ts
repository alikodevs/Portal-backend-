// Configuration checks only. Never expose the secret or imply a successful API call.
export function stripeKey() {
  const key = process.env.STRIPE_SECRET_KEY?.trim();
  return key && /^(?:sk|rk)_(?:test|live)_[a-zA-Z0-9]{16,}$/.test(key) ? key : undefined;
}

export function stripeMode() {
  const key = stripeKey();
  if (!key) return null;
  return key.includes('_test_') ? 'test' : 'live';
}

export function stripeWebhookSecret() {
  const secret = process.env.STRIPE_PLATFORM_WEBHOOK_SECRET?.trim();
  if (!/^[a-f0-9]{64}$/.test(process.env.STRIPE_PLATFORM_TOKEN || '')) return undefined;
  return secret && /^whsec_[a-zA-Z0-9]{16,}$/.test(secret) ? secret : undefined;
}
