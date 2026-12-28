import { BadRequestException, Injectable } from '@nestjs/common';
import Stripe from 'stripe';
import { stripeKey } from '../common/stripe-config';

@Injectable()
export class StripeConnectService {
  private readonly stripe: Stripe | null;

  constructor() {
    const key = stripeKey();
    this.stripe = key ? new Stripe(key) : null;
  }

  private ensureClient(): Stripe {
    if (!this.stripe) {
      throw new BadRequestException('Stripe is not configured');
    }
    return this.stripe;
  }

  async createExpressAccount(email: string): Promise<string> {
    const stripe = this.ensureClient();
    const account = await stripe.accounts.create({
      type: 'express',
      email,
      capabilities: { transfers: { requested: true } },
    });
    return account.id;
  }

  async createOnboardingLink(accountId: string, refreshUrl: string, returnUrl: string): Promise<string> {
    const stripe = this.ensureClient();
    const link = await stripe.accountLinks.create({
      account: accountId,
      refresh_url: refreshUrl,
      return_url: returnUrl,
      type: 'account_onboarding',
    });
    return link.url;
  }

  async getAccountStatus(
    accountId: string,
  ): Promise<{ onboardingComplete: boolean; payoutsEnabled: boolean }> {
    const stripe = this.ensureClient();
    const account = await stripe.accounts.retrieve(accountId);
    const onboardingComplete = Boolean(account.details_submitted && account.payouts_enabled);
    return { onboardingComplete, payoutsEnabled: Boolean(account.payouts_enabled) };
  }

  async createTransfer(params: {
    amountCents: number;
    destinationAccountId: string;
    transferGroup?: string;
    metadata?: Record<string, string>;
  }): Promise<{ transferId: string }> {
    const stripe = this.ensureClient();
    const transfer = await stripe.transfers.create(
      {
        amount: Math.round(params.amountCents),
        currency: 'usd',
        destination: params.destinationAccountId,
        transfer_group: params.transferGroup,
        metadata: params.metadata,
      },
      params.transferGroup ? { idempotencyKey: 'affiliate-' + params.transferGroup } : undefined,
    );
    return { transferId: transfer.id };
  }

  async reverseTransfer(transferId: string): Promise<{ reversalId: string }> {
    const stripe = this.ensureClient();
    const reversal = await stripe.transfers.createReversal(
      transferId,
      {},
      { idempotencyKey: 'reversal-' + transferId },
    );
    return { reversalId: reversal.id };
  }
}
