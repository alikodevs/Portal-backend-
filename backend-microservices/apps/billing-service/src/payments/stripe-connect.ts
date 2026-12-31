import { ConflictException, ForbiddenException, ServiceUnavailableException } from '@nestjs/common';
import { createHash, randomBytes, randomUUID } from 'node:crypto';
import Stripe from 'stripe';
import type { Config, StripeStore } from './stripe-store';
import { connectFailure, connectLog } from './stripe-connect-log';
import { summarizeRequirements } from './stripe-requirements';

// Only the local launcher can attach a listener. A file setting alone cannot enable it.
let localSecret: (() => string | undefined) | undefined;
function localTest() {
  return process.env.NODE_ENV === 'development' && process.env.STRIPE_MODE === 'TEST' &&
    process.env.STRIPE_TEST_ONLY === 'true';
}

export function attachConnectListener(read: () => string | undefined) {
  if (!localTest() || localSecret) throw new Error('Requires an isolated local TEST sandbox');
  localSecret = read;
  return () => { if (localSecret === read) localSecret = undefined; };
}

export function connectSigningSecret(env = process.env) {
  if (env === process.env && localSecret) return localTest() ? localSecret() : undefined;
  return env.STRIPE_CONNECT_WEBHOOK_SECRET;
}

export function connectAvailability(env = process.env) {
  const localCli = env === process.env && !!localSecret;
  const signingSecret = connectSigningSecret(env);
  const checks = {
    publishableKey: /^pk_test_[a-zA-Z0-9]+$/.test(env.STRIPE_CONNECT_PUBLISHABLE_KEY || ''),
    serverKey: /^[sr]k_test_[a-zA-Z0-9]+$/.test(env.STRIPE_CONNECT_SECRET_KEY || ''),
    origin: /^https:\/\/[a-zA-Z0-9.-]+$/.test(env.STRIPE_WEBHOOK_ORIGIN || ''),
    signingSecret:
      /^whsec_\S+$/.test(signingSecret || '') && signingSecret !== env.STRIPE_PLATFORM_WEBHOOK_SECRET,
  };
  return {
    available: (env.STRIPE_MODE || 'TEST') === 'TEST' && checks.publishableKey && checks.serverKey,
    webhookReady: (localCli || checks.origin) && checks.signingSecret,
    ...(localCli && { localCli: true }),
    checks,
  };
}

export function connectClient(account?: string) {
  if (!connectAvailability().available || (account !== undefined && !/^acct_[a-zA-Z0-9]+$/.test(account)))
    throw new ServiceUnavailableException('Stripe Connect sandbox unavailable');
  return new Stripe(process.env.STRIPE_CONNECT_SECRET_KEY!, {
    timeout: 10000,
    maxNetworkRetries: 1,
    ...(account && { stripeAccount: account }),
  });
}

export const connectRoute = (account: string) => 'connect:TEST:' + account;

function hash(value: string) {
  return createHash('sha256').update(value).digest('hex');
}

function unavailable(): never {
  throw new ServiceUnavailableException(
    'Could not verify the Stripe sandbox account. Check Connect configuration and try again.',
  );
}

export class FirmConnect {
  constructor(
    private readonly store: StripeStore,
    private readonly stripe = store.platformClient(),
  ) {}

  // Serialize account creation per firm. Commit the mapping before requesting an ephemeral session.
  private async provision(tenant: string, email: string, trace: string): Promise<string> {
    return this.store.run(tenant, async (db) => {
      await db.query('SELECT pg_advisory_xact_lock(hashtextextended($1,0))', ['connect:' + tenant]);
      const existing = (
        await db.query("SELECT * FROM tenant_stripe_configs WHERE tenant_id=$1 AND mode='TEST' FOR UPDATE", [
          tenant,
        ])
      ).rows[0];
      if (existing) {
        if (existing.connection_type !== 'CONNECT' || existing.status === 'DISCONNECTED')
          throw new ConflictException(
            'This firm already has a Stripe account. Preserve its payment history.',
          );
        connectLog(tenant, 'account.reused', { trace, status: existing.status });
        return existing.account_id;
      }
      const account = await this.stripe.v2.core.accounts
        .create(
          {
            contact_email: email,
            dashboard: 'full',
            identity: { country: 'us' },
            configuration: {
              customer: {},
              merchant: { capabilities: { card_payments: { requested: true } } },
            },
            defaults: {
              currency: 'usd',
              responsibilities: { fees_collector: 'stripe', losses_collector: 'stripe' },
            },
            metadata: { tenantId: tenant },
          },
          { idempotencyKey: 'firm-connect-test-' + tenant },
        )
        .catch((error) => {
          connectFailure(tenant, 'account.create_failed', error, trace);
          return unavailable();
        });
      if (account.livemode !== false || !/^acct_[a-zA-Z0-9]+$/.test(account.id)) unavailable();
      const id = randomUUID();
      await db.query(
        `INSERT INTO tenant_stripe_configs(id,tenant_id,mode,account_id,key_ref,masked_key,status,connection_type)
         VALUES($1,$2,'TEST',$3,'','','PENDING','CONNECT')`,
        [id, tenant, account.id],
      );
      // Internal lookup only. This namespace cannot match a public legacy webhook token.
      await db.query(
        "INSERT INTO stripe_routes(token,tenant_id,config_id,mode,secret_ref) VALUES($1,$2,$3,'TEST','')",
        [connectRoute(account.id), tenant, id],
      );
      return account.id;
    });
  }

  async session(
    member: { tenant_id: string; user_id: string; email: string; confirmed: boolean },
    renewal?: string,
    trace = randomUUID(),
  ) {
    const { tenant_id: tenant, user_id: user } = member;
    if (!member.confirmed) throw new ForbiddenException();
    let account: string;
    let grant: string | undefined;
    if (renewal !== undefined) {
      if (!/^[a-f0-9]{64}$/.test(renewal)) throw new ForbiddenException();
      const result = await this.store.run(tenant, (db) =>
        db.query(
          `SELECT c.account_id FROM stripe_mfa m JOIN tenant_stripe_configs c USING(tenant_id)
         JOIN tenant_memberships staff USING(tenant_id,user_id)
         WHERE m.tenant_id=$1 AND m.user_id=$2 AND m.confirmed AND m.connect_grant_hash=$3
           AND staff.role IN ('FIRM_ADMIN','SUPER_ADMIN')
           AND m.connect_grant_until>now() AND c.connection_type='CONNECT' AND c.mode='TEST'
           AND c.status<>'DISCONNECTED'`,
          [tenant, user, hash(renewal)],
        ),
      );
      if (!result.rows[0]) throw new ForbiddenException('Reopen Stripe with a fresh payment code.');
      account = result.rows[0].account_id;
    } else {
      account = await this.provision(tenant, member.email, trace);
      grant = randomBytes(32).toString('hex');
      const grantHash = hash(grant);
      const recorded = await this.store.run(tenant, (db) =>
        db.query(
          `UPDATE stripe_mfa m SET connect_grant_hash=$3,connect_grant_until=now()+interval '30 minutes'
         FROM tenant_memberships staff JOIN tenant_stripe_configs c USING(tenant_id)
         WHERE m.tenant_id=$1 AND m.user_id=$2 AND m.confirmed
           AND staff.tenant_id=m.tenant_id AND staff.user_id=m.user_id
           AND staff.role IN ('FIRM_ADMIN','SUPER_ADMIN')
           AND c.mode='TEST' AND c.connection_type='CONNECT' AND c.account_id=$4 AND c.status<>'DISCONNECTED'`,
          [tenant, user, grantHash, account],
        ),
      );
      if (recorded.rowCount !== 1)
        throw new ForbiddenException('Check administrator access and payment verification before retrying.');
    }
    const session = await this.stripe.accountSessions
      .create({
        account,
        components: {
          account_onboarding: { enabled: true },
          notification_banner: { enabled: true },
          account_management: { enabled: true },
        },
      })
      .catch((error) => {
        connectFailure(tenant, 'session.create_failed', error, trace);
        return unavailable();
      });
    if (session.account !== account || session.livemode !== false || !session.client_secret) unavailable();
    connectLog(tenant, 'session.issued', { trace, renewal: renewal !== undefined });
    return {
      trace,
      clientSecret: session.client_secret,
      grant,
      publishableKey: process.env.STRIPE_CONNECT_PUBLISHABLE_KEY,
    };
  }

  async refresh(config: Config | undefined) {
    if (
      !config ||
      config.connection_type !== 'CONNECT' ||
      config.mode !== 'TEST' ||
      config.status === 'DISCONNECTED'
    )
      throw new ConflictException('No connected sandbox account');
    const account = await this.stripe.v2.core.accounts
      .retrieve(config.account_id, {
        include: ['configuration.merchant', 'identity', 'requirements'],
      })
      .catch((error) => {
        connectFailure(config.tenant_id, 'account.retrieve_failed', error);
        return unavailable();
      });
    if (account.id !== config.account_id || account.livemode !== false) unavailable();
    const capabilities = account.configuration?.merchant?.capabilities;
    const card = capabilities?.card_payments?.status ?? 'unknown';
    const payouts = capabilities?.stripe_balance?.payouts?.status ?? 'unknown';
    const requirements = account.requirements?.summary?.minimum_deadline?.status ?? null;
    const enabled =
      !account.closed &&
      account.identity?.country?.toLowerCase() === 'us' &&
      card === 'active' &&
      connectAvailability().webhookReady;
    const status = account.closed ? 'DISCONNECTED' : enabled ? 'ACTIVE' : 'PENDING';
    const result = await this.store.run(config.tenant_id, (db) =>
      db.query(
        `UPDATE tenant_stripe_configs SET status=$3,card_status=$4,payout_status=$5,requirements_status=$6,
         verified_at=now(),updated_at=now(),version=version+1
       WHERE id=$1 AND account_id=$2 AND connection_type='CONNECT' AND status<>'DISCONNECTED' AND version=$7`,
        [config.id, account.id, status, card, payouts, requirements, config.version],
      ),
    );
    if (!result.rowCount) throw new ConflictException('Account changed. Refresh and retry.');
    connectLog(config.tenant_id, 'account.refreshed', { status, card, payouts, requirements });
    return { status, card, payouts, requirements, version: config.version + 1,
      checklist: summarizeRequirements(account.requirements) };
  }

  async hostedOnboarding(tenant: string) {
    const config = await this.store.config(tenant, 'TEST');
    if (!config || config.tenant_id !== tenant || config.mode !== 'TEST' ||
        config.connection_type !== 'CONNECT' || config.status !== 'PENDING' ||
        !/^acct_[a-zA-Z0-9]+$/.test(config.account_id)) {
      throw new ConflictException('Refresh settings and check the pending Stripe account.');
    }
    // Build both callback URLs from the configured portal, never from browser input.
    const origin = process.env.FRONTEND_URL || '';
    if (!/^https:\/\/[a-z0-9.-]+(:\d+)?$/i.test(origin) &&
        !(localTest() && /^http:\/\/(127\.0\.0\.1|localhost):\d+$/.test(origin))) {
      throw new ServiceUnavailableException('Configure the portal FRONTEND_URL for Stripe onboarding.');
    }
    const settings = origin + '/app/settings?tab=integrations';
    const trace = randomUUID();
    const account = config.account_id;
    const remote = await this.stripe.v2.core.accounts.retrieve(account).catch(error => {
      connectFailure(tenant, 'hosted.account_check_failed', error, trace);
      return unavailable();
    });
    if (remote.id !== account || remote.livemode !== false || remote.closed || remote.metadata?.tenantId !== tenant)
      throw new ForbiddenException('Stripe could not confirm this firm’s sandbox account.');
    // Accounts v2 requires the entire applied set, including customer on SaaS merchants.
    const configurations = remote.applied_configurations;
    if (!configurations?.includes('merchant'))
      throw new ConflictException('This Stripe account is missing its merchant configuration.');
    const link = await this.stripe.v2.core.accountLinks.create({
      account,
      use_case: {
        type: 'account_onboarding',
        account_onboarding: {
          configurations,
          return_url: settings + '&stripeOnboarding=return',
          refresh_url: settings + '&stripeOnboarding=expired',
        },
      },
    }).catch(error => {
      connectFailure(tenant, 'hosted.link_failed', error, trace);
      throw new ServiceUnavailableException('Stripe could not open hosted onboarding. Reference ' + trace);
    });
    if (link.account !== account || link.livemode !== false ||
        !/^https:\/\/(accounts|connect)\.stripe\.com\//.test(link.url)) unavailable();
    connectLog(tenant, 'hosted.link_issued', { trace });
    return { url: link.url };
  }
}
