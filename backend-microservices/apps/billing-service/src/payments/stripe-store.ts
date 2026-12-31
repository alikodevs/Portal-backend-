import { Injectable, OnModuleDestroy, ServiceUnavailableException, ForbiddenException } from '@nestjs/common';
import { Pool, PoolClient } from 'pg';
import { StripeSecrets } from './stripe-secrets';
import Stripe from 'stripe';
import { connectClient } from './stripe-connect';

export type Mode = 'TEST' | 'LIVE';
export function mode(): Mode {
  const value = process.env.STRIPE_MODE || 'TEST';
  if (value !== 'TEST' && value !== 'LIVE')
    throw new ServiceUnavailableException('Invalid Stripe environment');
  return value;
}
export type Config = {
  connection_type?: 'KEY' | 'CONNECT';
  id: string;
  tenant_id: string;
  mode: Mode;
  account_id: string;
  key_ref: string;
  endpoint_id: string;
  token: string;
  status: string;
  version: number;
  publishable_key?: string;
};

@Injectable()
export class StripeStore implements OnModuleDestroy {
  private readonly pool = new Pool({
    connectionString: process.env.STRIPE_DATABASE_URL,
    max: 6,
    options: '-c search_path=app',
    connectionTimeoutMillis: 4000,
  });
  private keyring?: StripeSecrets;

  platformClient() {
    return connectClient();
  }

  async onModuleDestroy() {
    await this.pool.end();
  }

  save(tenant: string, purpose: string, value: string) {
    return (this.keyring ??= new StripeSecrets()).seal(tenant, purpose, value);
  }

  read(tenant: string, purpose: string, ciphertext: string) {
    return (this.keyring ??= new StripeSecrets()).open(tenant, purpose, ciphertext);
  }

  private assertReady() {
    if (!process.env.STRIPE_DATABASE_URL)
      throw new ServiceUnavailableException('Stripe database unavailable');
  }

  async acceptPlatform(id: string, live: boolean) {
    this.assertReady();
    await this.pool.query(
      'INSERT INTO app.platform_stripe_inbox(event_id,live) VALUES($1,$2) ON CONFLICT DO NOTHING',
      [id, live],
    );
  }

  async route(token: string) {
    this.assertReady();
    return (await this.pool.query('SELECT * FROM app.resolve_stripe_route($1)', [token])).rows[0];
  }

  async due() {
    this.assertReady();
    return (
      await this.pool.query(`UPDATE app.stripe_dispatch SET due=now()+interval '3 minutes' WHERE id IN
     (SELECT id FROM app.stripe_dispatch WHERE due<=now() ORDER BY due LIMIT 50 FOR UPDATE SKIP LOCKED)
     RETURNING id,tenant_id`)
    ).rows;
  }

  async tenants() {
    this.assertReady();
    return (
      await this.pool.query('SELECT DISTINCT tenant_id FROM app.stripe_routes WHERE expires_at IS NULL')
    ).rows;
  }

  async run<T>(tenant: string, fn: (db: PoolClient) => Promise<T>): Promise<T> {
    this.assertReady();
    if (!tenant) throw new ForbiddenException();
    const db = await this.pool.connect();
    try {
      await db.query('BEGIN');
      await db.query("SELECT set_config('app.tenant_id',$1::uuid::text,true)", [tenant]);
      const result = await fn(db);
      await db.query('COMMIT');
      return result;
    } catch (error) {
      await db.query('ROLLBACK');
      throw error;
    } finally {
      db.release();
    }
  }

  async config(tenant: string, env = mode()): Promise<Config | undefined> {
    return this.run(
      tenant,
      async (db) =>
        (await db.query('SELECT * FROM tenant_stripe_configs WHERE tenant_id=$1 AND mode=$2', [tenant, env]))
          .rows[0],
    );
  }

  async client(tenant: string, env = mode()) {
    const config = await this.config(tenant, env);
    if (config?.connection_type === 'CONNECT') {
      // Historical reads, settlement and refunds still need the original account during restrictions.
      if (env !== 'TEST' || config.mode !== env || config.tenant_id !== tenant || !config.account_id ||
          !['ACTIVE', 'PENDING'].includes(config.status))
        throw new ServiceUnavailableException('Firm Stripe account unavailable');
      return { config, stripe: connectClient(config.account_id) };
    }
    if (config?.status !== 'ACTIVE') throw new ServiceUnavailableException('Firm Stripe account unavailable');
    const stripe = new Stripe(this.read(tenant, env + '/api/' + config.id, config.key_ref), {
      timeout: 10000,
      maxNetworkRetries: 2,
    });
    return { config, stripe };
  }
}
