import { Injectable, Logger, OnApplicationBootstrap } from '@nestjs/common';
import { Interval } from '@nestjs/schedule';
import { SchedulerService } from '@workspace/scheduler';
import { randomInt } from 'node:crypto';
import { reconcile } from './stripe-reconciliation';
import { mode, StripeStore } from './stripe-store';
import { SettlementService } from './settlement.service';
import { FirmConnect } from './stripe-connect';
import { connectFailure, connectLog } from './stripe-connect-log';
import { hostedEvents, settleHosted } from '../invoices/hosted-settlement';

const queue = 'stripe-inbox';
type JobRef = { id: string; tenant_id: string };

@Injectable()
export class StripeJobs implements OnApplicationBootstrap {
  private readonly logger = new Logger(StripeJobs.name);
  private dispatching = false;
  constructor(
    private store: StripeStore,
    private scheduler: SchedulerService,
    private settlement: SettlementService,
  ) {}

  onApplicationBootstrap() {
    if (process.env.STRIPE_DATABASE_URL && process.env.STRIPE_WORKER !== 'false')
      this.scheduler.registerWorker(
        queue,
        (job) => this.consume(job.data),
        Number(process.env.STRIPE_CONCURRENCY || 2),
      );
  }

  @Interval(2000)
  async dispatch() {
    if (!process.env.STRIPE_DATABASE_URL || this.dispatching) return;
    this.dispatching = true;
    try {
      const jobs = await this.store.due();
      for (const job of jobs)
        await this.scheduler
          .getQueue(queue)
          .add('stripe', job, { jobId: job.id, removeOnComplete: true, removeOnFail: true });
    } finally {
      this.dispatching = false;
    }
  }

  async consume({ id, tenant_id: tenant }: JobRef) {
    const event = await this.store.run(tenant, async (db) => {
      await db.query('SELECT pg_advisory_xact_lock(hashtextextended($1,0))', [tenant]);
      const claimed = await db.query(
        `UPDATE webhook_events w SET status='PROCESSING',attempts=attempts+1,
        lease_until=now()+interval '150 seconds'
        FROM tenant_stripe_configs c WHERE w.config_id=c.id AND w.id=$1 AND w.status NOT IN ('PROCESSED','DEAD_LETTER')
        AND NOT EXISTS(SELECT FROM webhook_events WHERE status='PROCESSING' AND lease_until>now())
        RETURNING w.*,c.mode`,
        [id],
      );
      if (!claimed.rowCount)
        await db.query("UPDATE stripe_dispatch SET due=now()+interval '5 seconds' WHERE id=$1", [id]);
      return claimed.rows[0];
    });
    if (!event) return;
    try {
      await this.process(event);
      const processed = await this.store.run(tenant, async (db) => {
        const done = await db.query(
          "UPDATE webhook_events SET status='PROCESSED',last_error=NULL,processed_at=now() WHERE id=$1 AND attempts=$2",
          [id, event.attempts],
        );
        if (done.rowCount) await db.query('DELETE FROM stripe_dispatch WHERE id=$1', [id]);
        return done.rowCount;
      });
      if (processed && event.event_type === 'account.updated')
        connectLog(tenant, 'account.updated.processed', { eventId: event.event_id, attempt: event.attempts });
    } catch (error) {
      const dead = event.attempts >= 8;
      if (event.event_type === 'account.updated') connectFailure(tenant, 'account.updated.failed', error);
      this.logger.warn({ id, tenant, attempt: event.attempts, dead });
      await this.store.run(tenant, async (db) => {
        const retry = await db.query(
          "UPDATE webhook_events SET status=$2,last_error='Resource verification or settlement failed' WHERE id=$1 AND attempts=$3",
          [id, dead ? 'DEAD_LETTER' : 'RETRY_PENDING', event.attempts],
        );
        if (!retry.rowCount) return;
        if (dead) await db.query('DELETE FROM stripe_dispatch WHERE id=$1', [id]);
        else
          await db.query("UPDATE stripe_dispatch SET due=now()+$2*interval '1 second' WHERE id=$1", [
            id,
            2 ** event.attempts + randomInt(6),
          ]);
      });
    }
  }

  private async process(event: any) {
    const { tenant_id: tenant, object_id: id, event_type: type } = event;
    const { config, stripe } = await this.store.client(tenant, event.mode);
    if (config.id !== event.config_id || config.tenant_id !== tenant || config.mode !== event.mode)
      throw new Error('Wrong account');
    if (type === 'account.updated' && config.connection_type === 'CONNECT') {
      if (id !== config.account_id) throw new Error('Wrong account');
      await new FirmConnect(this.store).refresh(config);
      return;
    }
    if (config.connection_type === 'CONNECT' && hostedEvents.includes(type)) {
      return settleHosted(this.store, config, stripe, event);
    }
    const checkout = type.startsWith('checkout.session.');
    if (checkout || type.startsWith('payment_intent.')) {
      const attempt = await this.store.run(
        tenant,
        async (db) =>
          (
            await db.query(
              `SELECT * FROM stripe_attempts WHERE config_id=$1 AND ${checkout ? 'session_id' : 'intent_id'}=$2`,
              [config.id, id],
            )
          ).rows[0],
      );
      if (attempt?.status === 'PAID') return;
      if (attempt && config.mode !== mode()) throw new Error('Checkout environment changed');
      const session = checkout ? await stripe.checkout.sessions.retrieve(id) : null;
      const intent = checkout ? null : await stripe.paymentIntents.retrieve(id);
      const key = session?.metadata?.attemptId || intent?.metadata?.attemptId;
      if (!key && (!attempt || intent)) return;
      if (!attempt || key !== attempt.id) throw new Error('Missing attempt');
      const resource = session ?? intent;
      if (
        !resource ||
        resource.id !== id ||
        resource.livemode !== (config.mode === 'LIVE') ||
        (session && session.mode !== 'payment') ||
        attempt.metadata.tenantId !== tenant ||
        attempt.metadata.channel !== (checkout ? 'checkout' : 'intent')
      )
        throw new Error('Payment origin mismatch');
      const amount = session?.amount_total ?? intent?.amount;
      const currency = session?.currency || intent?.currency;
      if (amount !== Number(attempt.amount_minor) || currency !== attempt.currency)
        throw new Error('Payment mismatch');
      const paid = session?.payment_status === 'paid' || intent?.status === 'succeeded';
      if (!paid) {
        if (
          session?.status === 'expired' ||
          type === 'checkout.session.async_payment_failed' ||
          intent?.status === 'canceled'
        ) {
          if (session) await this.settlement.expire({ ...session, metadata: attempt.metadata });
          await this.store.run(tenant, (db) =>
            db.query("UPDATE stripe_attempts SET status='FAILED' WHERE id=$1 AND status='OPEN'", [
              attempt.id,
            ]),
          );
        }
        return;
      }
      if (intent && intent.amount_received !== amount) throw new Error('Incomplete payment');
      let result: Awaited<ReturnType<SettlementService['fulfill']>> | null = null;
      if (session) {
        if (!['checkout.session.completed', 'checkout.session.async_payment_succeeded'].includes(type))
          return;
        result = await this.settlement.fulfill(
          { ...session, metadata: attempt.metadata },
          event.id,
          attempt.id,
        );
      } else {
        if (type !== 'payment_intent.succeeded') return;
        await this.store.run(tenant, (db) =>
          db.query('SELECT * FROM settle_stripe($1,$2,$3,NULL)', [event.id, attempt.id, id]),
        );
      }
      await this.store.run(tenant, (db) =>
        db.query("UPDATE stripe_attempts SET status='PAID',result=$2 WHERE id=$1", [attempt.id, result]),
      );
      return;
    }
    const obj = type.startsWith('refund.')
      ? await stripe.refunds.retrieve(id)
      : type.startsWith('charge.dispute.')
        ? await stripe.disputes.retrieve(id)
        : type === 'charge.refunded'
          ? await stripe.charges.retrieve(id)
          : type.startsWith('invoice.')
            ? await stripe.invoices.retrieve(id)
            : type.startsWith('customer.subscription.')
              ? await stripe.subscriptions.retrieve(id)
              : null;
    if (!obj) return;
    if (obj.id !== id || ('livemode' in obj && obj.livemode !== (config.mode === 'LIVE')))
      throw new Error('Stripe resource mismatch');
    const amount =
      'amount_refunded' in obj
        ? obj.amount_refunded
        : 'amount' in obj
          ? obj.amount
          : 'amount_paid' in obj
            ? obj.amount_paid
            : null;
    await this.store.run(tenant, async (db) => {
      await db.query(
        `INSERT INTO stripe_resources(tenant_id,config_id,kind,object_id,status,amount_minor,currency)
      VALUES($1,$2,$3,$4,$5,$6,$7) ON CONFLICT(config_id,kind,object_id) DO UPDATE
      SET status=excluded.status,amount_minor=excluded.amount_minor,currency=excluded.currency,updated_at=now()`,
        [tenant, config.id, obj.object, id, obj.status, amount, obj.currency],
      );
      if (
        config.connection_type === 'CONNECT' &&
        (type === 'refund.created' || type === 'refund.updated') &&
        obj.object === 'refund' &&
        obj.status === 'succeeded'
      ) {
        const intent = obj.payment_intent;
        const intentId = typeof intent === 'string' ? intent : intent?.id;
        if (intentId) await db.query('SELECT settle_appointment_refund($1,$2)', [event.id, intentId]);
      }
    });
  }

  @Interval(3600000)
  async scheduled() {
    if (!process.env.STRIPE_DATABASE_URL || process.env.STRIPE_WORKER === 'false') return;
    for (const row of await this.store.tenants()) {
      for (const env of ['TEST', 'LIVE'] as const) {
        if ((await this.store.config(row.tenant_id, env))?.status === 'ACTIVE')
          await reconcile(this.store, row.tenant_id, env).catch(() =>
            this.logger.warn({ tenant: row.tenant_id, env, action: 'reconciliation_failed' }),
          );
      }
    }
  }
}
