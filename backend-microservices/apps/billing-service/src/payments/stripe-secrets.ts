import { TenantSecrets } from '@workspace/common';

export class StripeSecrets extends TenantSecrets {
  constructor(file = process.env.STRIPE_KEY_FILE || '.secrets/stripe.key') {
    super(file);
  }
}
