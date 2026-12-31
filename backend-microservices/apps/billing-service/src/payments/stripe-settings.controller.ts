import {
  BadRequestException,
  Body,
  ConflictException,
  Controller,
  ForbiddenException,
  Get,
  Header,
  Param,
  Post,
  Req,
  ServiceUnavailableException,
} from '@nestjs/common';
import { randomBytes, randomUUID } from 'node:crypto';
import { authenticator } from 'otplib';
import { compare } from 'bcryptjs';
import Stripe from 'stripe';
import { mode, Mode, StripeStore } from './stripe-store';
import { StripeAdmin } from './stripe-admin';
import { reconcile } from './stripe-reconciliation';
import { connectAvailability, FirmConnect } from './stripe-connect';
import { connectFailure, connectLog } from './stripe-connect-log';

export const events = [
  'checkout.session.completed',
  'checkout.session.expired',
  'checkout.session.async_payment_succeeded',
  'checkout.session.async_payment_failed',
  'payment_intent.succeeded',
  'payment_intent.payment_failed',
  'payment_intent.canceled',
  'refund.created',
  'refund.updated',
  'refund.failed',
  'charge.refunded',
  'charge.dispute.created',
  'charge.dispute.updated',
  'charge.dispute.closed',
  'invoice.paid',
  'invoice.payment_failed',
  'invoice.created',
  'invoice.finalized',
  'invoice.voided',
  'customer.subscription.created',
  'customer.subscription.updated',
  'customer.subscription.deleted',
] as const;

function webhookBase() {
  const url = process.env.STRIPE_WEBHOOK_ORIGIN;
  return url && /^https:\/\/[a-zA-Z0-9.-]+$/.test(url) ? url + '/webhooks/stripe/' : null;
}

function origin() {
  const base = webhookBase();
  if (!base) throw new ServiceUnavailableException('Configure a public HTTPS webhook origin');
  return base;
}

@Controller('api/payments/stripe')
export class StripeSettingsController {
  private readonly admin: StripeAdmin;

  constructor(private readonly store: StripeStore) {
    this.admin = new StripeAdmin(store);
  }

  @Post('enroll')
  @Header('Cache-Control', 'no-store')
  async enroll(@Req() req: any, @Body() body: any) {
    const m = await this.admin.member(req);
    const alreadyEnrolled = 'Payment authentication is already set up. Refresh your payment settings.';
    if (m.confirmed) throw new ConflictException(alreadyEnrolled);
    if (!m.password_hash)
      throw new ForbiddenException('Set a staff sign-in password before setting up payment authentication.');
    if (typeof body?.password !== 'string' || !body.password)
      throw new BadRequestException('Enter your staff sign-in password.');
    if (!(await compare(body.password, m.password_hash)))
      throw new ForbiddenException('That password did not match the signed-in staff account. Check the email and try again.');
    const secret = authenticator.generateSecret();
    const ref = this.store.save(m.tenant_id, 'mfa/' + m.user_id, secret);
    const saved = await this.store.run(m.tenant_id, (db) =>
      db.query(
        `INSERT INTO stripe_mfa(tenant_id,user_id,secret_ref) VALUES($1,$2,$3)
      ON CONFLICT(tenant_id,user_id) DO UPDATE SET secret_ref=excluded.secret_ref WHERE NOT stripe_mfa.confirmed`,
        [m.tenant_id, m.user_id, ref],
      ),
    );
    if (!saved.rowCount) throw new ConflictException(alreadyEnrolled);
    return { uri: authenticator.keyuri(m.email, 'SerawitLaw Payments', secret) };
  }

  @Post('confirm-enrollment')
  async confirmEnrollment(@Req() req: any, @Body() body: { code: string }) {
    await this.admin.authorize(req, body?.code, 'confirm-enrollment');
    return { enrolled: true };
  }

  @Get('settings')
  @Header('Cache-Control', 'no-store')
  async settings(@Req() req: any) {
    const m = await this.admin.member(req);
    const base = webhookBase();
    const data = await this.store.run(
      m.tenant_id,
      async (db) =>
        (
          await db.query(
            'SELECT mode,account_id,masked_key,token,status,verified_at,version,connection_type,card_status,payout_status,requirements_status FROM tenant_stripe_configs WHERE tenant_id=$1',
            [m.tenant_id],
          )
        ).rows,
    );
    return {
      enrolled: !!m.confirmed,
      mode: mode(),
      ...(process.env.STRIPE_TEST_ONLY === 'true' && { testOnly: true }),
      webhookReady: !!base,
      ...(mode() === 'TEST' && { connect: connectAvailability() }),
      data: data.map(({ token, ...item }) => ({ ...item, url: token && base ? base + token : undefined })),
    };
  }

  @Post('connect/session')
  @Header('Cache-Control', 'no-store')
  async session(@Req() req: any, @Body() body: { code?: string; grant?: string }) {
    const member = await this.admin.member(req);
    const trace = randomUUID();
    try {
      if (!member.confirmed) throw new ForbiddenException('Verify your payment authenticator first.');
      const connect = new FirmConnect(this.store);
      if (body?.grant === undefined)
        await this.admin.authorize(req, body?.code || '', 'connect-session:TEST');
      return await connect.session(member, body?.grant, trace);
    } catch (error) {
      connectFailure(member.tenant_id, 'session.rejected', error, trace);
      throw error;
    }
  }

  // Client-reported diagnostics are never payment evidence or account state.
  @Post('connect/load-error')
  async loadError(@Req() req: any, @Body() body: { component?: string; type?: string; trace?: string }) {
    const member = await this.admin.member(req);
    if (!member.confirmed) throw new ForbiddenException();
    const { component, type, trace } = body ?? {};
    if (
      typeof trace !== 'string' || !/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/.test(trace) ||
      !component || !['account-onboarding', 'account-management', 'notification-banner'].includes(component) ||
      !type || !['authentication_error', 'account_session_create_error', 'api_connection_error',
        'invalid_request_error', 'rate_limit_error', 'render_error', 'api_error'].includes(type)
    ) throw new BadRequestException('Invalid Connect diagnostic.');
    connectLog(member.tenant_id, 'browser.' + component + '.' + type, { trace });
    return { received: true };
  }

  @Post('connect/hosted')
  @Header('Cache-Control', 'no-store')
  async hosted(@Req() req: any, @Body() body: { code?: string }) {
    const tenant = await this.admin.authorize(req, body?.code || '', 'connect-hosted:TEST');
    return new FirmConnect(this.store).hostedOnboarding(tenant);
  }

  @Post('connect/refresh')
  @Header('Cache-Control', 'no-store')
  @Header('Cache-Control', 'no-store')
  async refresh(@Req() req: any) {
    const member = await this.admin.member(req);
    if (!member.confirmed) throw new ForbiddenException();
    return new FirmConnect(this.store).refresh(await this.store.config(member.tenant_id, 'TEST'));
  }

  protected acceptsKey(env: Mode, key: string) {
    if (process.env.STRIPE_TEST_ONLY === 'true' && env !== 'TEST') return false;
    return key.startsWith('rk_' + env.toLowerCase() + '_');
  }

  @Post(['connect', 'rotate'])
  async connect(@Req() req: any, @Body() body: any) {
    const env: Mode = body.mode;
    if (
      !['TEST', 'LIVE'].includes(env) ||
      typeof body.key !== 'string' ||
      !this.acceptsKey(env, body.key)
    )
      throw new BadRequestException('Provide a restricted key for this mode');
    if (body.publishableKey && !String(body.publishableKey).startsWith('pk_' + env.toLowerCase() + '_'))
      throw new BadRequestException();
    const base = origin();
    const tenant = await this.admin.authorize(req, body.code, 'configure:' + env);
    const old = await this.store.config(tenant, env);
    if (old?.connection_type === 'CONNECT')
      throw new ConflictException('Manage this connected account through Stripe Connect.');
    const stripe = new Stripe(body.key, { timeout: 10000 });
    const account = await stripe.accounts.retrieveCurrent().catch(() => {
      throw new BadRequestException('Check Stripe identity permissions');
    });
    await Promise.all([
      stripe.checkout.sessions.list({ limit: 1 }),
      stripe.paymentIntents.list({ limit: 1 }),
      stripe.refunds.list({ limit: 1 }),
      stripe.webhookEndpoints.list({ limit: 1 }),
      stripe.invoices.list({ limit: 1 }),
      stripe.disputes.list({ limit: 1 }),
      stripe.subscriptions.list({ limit: 1 }),
      stripe.charges.list({ limit: 1 }),
    ]).catch(() => {
      throw new BadRequestException('Insufficient Stripe read permissions');
    });
    if (old && old.account_id !== account.id)
      throw new ConflictException('Account identity cannot change while history exists');
    const id = old?.id || randomUUID();
    const token = randomBytes(32).toString('hex');
    const key = this.store.save(tenant, env + '/api/' + id, body.key);
    let endpoint: Stripe.WebhookEndpoint | undefined;
    try {
      await this.store.run(tenant, async (db) => {
        await db.query(
          `INSERT INTO tenant_stripe_configs(id,tenant_id,mode,account_id,key_ref,masked_key,status)
          VALUES($1,$2,$3,$4,$5,$6,'PENDING') ON CONFLICT(tenant_id,mode) DO NOTHING`,
          [id, tenant, env, account.id, key, body.key.slice(-4)],
        );
        const lock = await db.query('SELECT version FROM tenant_stripe_configs WHERE id=$1 FOR UPDATE', [id]);
        if (lock.rows[0]?.version !== (old?.version || 1)) throw new ConflictException();
        endpoint = await stripe.webhookEndpoints.create(
          {
            url: base + token,
            enabled_events: [...events],
            api_version: '2026-08-26.dahlia',
            metadata: { config: id },
          },
          { idempotencyKey: 'hook-' + token },
        );
        if (!endpoint.secret || endpoint.livemode !== (env === 'LIVE') || endpoint.status !== 'enabled')
          throw new Error();
        const secret = this.store.save(tenant, env + '/webhook/' + token, endpoint.secret);
        await db.query(
          "UPDATE stripe_routes SET expires_at=now()+interval '24 hours' WHERE config_id=$1 AND expires_at IS NULL",
          [id],
        );
        await db.query(
          'INSERT INTO stripe_routes(token,tenant_id,config_id,mode,secret_ref) VALUES($1,$2,$3,$4,$5)',
          [token, tenant, id, env, secret],
        );
        await db.query(
          `UPDATE tenant_stripe_configs SET key_ref=$2,masked_key=$3,token=$4,endpoint_id=$5,
          publishable_key=$6,status='ACTIVE',version=version+1,verified_at=now(),updated_at=now() WHERE id=$1`,
          [id, key, body.key.slice(-4), token, endpoint.id, body.publishableKey || null],
        );
      });
    } catch {
      if (endpoint)
        await stripe.webhookEndpoints
          .del(endpoint.id)
          .catch(() => console.error('Orphan webhook', id, endpoint?.id));
      throw new BadRequestException('Registration failed. Check permissions and duplicate configuration.');
    }
    if (old?.endpoint_id)
      await stripe.webhookEndpoints
        .del(old.endpoint_id)
        .catch(() => console.error('Retire previous endpoint', id, old.endpoint_id));
    return { status: 'ACTIVE' };
  }

  @Post(['test', 'disconnect', 'reconciliation'])
  async action(@Req() req: any, @Body() body: any) {
    const op = req.path.split('/').filter(Boolean).pop();
    if (!['test', 'disconnect', 'reconciliation'].includes(op) || !['TEST', 'LIVE'].includes(body?.mode))
      throw new BadRequestException('Invalid operation or environment');
    const tenant = await this.admin.authorize(req, body.code, op);
    const { config, stripe } = await this.store.client(tenant, body.mode);
    if (op === 'reconciliation') return reconcile(this.store, tenant, config.mode);
    if (config.connection_type === 'CONNECT')
      throw new ConflictException('Manage this connected account through Stripe Connect.');
    if (op === 'test') {
      const ep = await stripe.webhookEndpoints.retrieve(config.endpoint_id);
      if (
        ep.status !== 'enabled' ||
        ep.url !== origin() + config.token ||
        (await stripe.accounts.retrieveCurrent()).id !== config.account_id
      )
        throw new ConflictException('Endpoint or account mismatch');
      return { status: 'ACTIVE' };
    }
    await this.store.run(tenant, async (db) => {
      const r = await db.query(
        `UPDATE tenant_stripe_configs SET status='DISCONNECTED',key_ref='',masked_key='',publishable_key=NULL,token=NULL,endpoint_id=NULL,version=version+1
        WHERE id=$1 AND version=$2 AND NOT EXISTS(SELECT FROM stripe_attempts WHERE config_id=$1 AND status='OPEN')
        AND NOT EXISTS(SELECT FROM webhook_events WHERE config_id=$1 AND status<>'PROCESSED')`,
        [config.id, config.version],
      );
      if (!r.rowCount) throw new ConflictException('Resolve outstanding events and payment attempts first');
      await db.query('DELETE FROM stripe_routes WHERE config_id=$1', [config.id]);
    });
    await stripe.webhookEndpoints.del(config.endpoint_id);
    return { status: 'DISCONNECTED' };
  }

  @Get(['events', 'reconciliation'])
  async history(@Req() req: any) {
    const m = await this.admin.member(req);
    const env = req.query.mode || mode();
    if (!['TEST', 'LIVE'].includes(env)) throw new BadRequestException('Invalid environment');
    const offset = Math.max(0, parseInt(req.query.offset, 10) || 0);
    const sql = req.path.endsWith('events')
      ? `SELECT id,event_type,status,attempts,received_at,last_error,
          CASE WHEN event_type IN ('invoice.payment_failed','credit_note.created','credit_note.updated','credit_note.voided')
            THEN object_id END AS object_id
         FROM webhook_events WHERE tenant_id=$1 AND config_id IN (SELECT id FROM tenant_stripe_configs WHERE mode=$3)
         ORDER BY received_at DESC,id`
      : 'SELECT * FROM reconciliation_runs WHERE tenant_id=$1 AND config_id IN (SELECT id FROM tenant_stripe_configs WHERE mode=$3) ORDER BY checked_at DESC,id';
    return this.store.run(m.tenant_id, async (db) => ({
      data: (await db.query(sql + ' LIMIT 25 OFFSET $2', [m.tenant_id, offset, env])).rows,
    }));
  }

  @Post('events/:id/replay')
  async replay(@Req() req: any, @Param('id') id: string, @Body() body: any) {
    if (!['TEST', 'LIVE'].includes(body?.mode)) throw new BadRequestException();
    const tenant = await this.admin.authorize(req, body.code, 'replay:' + id);
    return this.store.run(tenant, async (db) => {
      const r = await db.query(
        "UPDATE webhook_events SET status='RECEIVED',attempts=0 WHERE id=$1 AND status='DEAD_LETTER' AND config_id IN (SELECT id FROM tenant_stripe_configs WHERE mode=$2)",
        [id, body.mode],
      );
      if (!r.rowCount) throw new ConflictException();
      await db.query('INSERT INTO stripe_dispatch(id,tenant_id) VALUES($1,$2)', [id, tenant]);
      return { queued: true };
    });
  }
}
