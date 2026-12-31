import {
  BadRequestException,
  Controller,
  Headers,
  HttpCode,
  NotFoundException,
  Param,
  Post,
  Req,
} from '@nestjs/common';
import { Public } from '@workspace/auth';
import Stripe from 'stripe';
import { StripeStore } from './stripe-store';
import { connectRoute, connectSigningSecret } from './stripe-connect';
import { connectLog } from './stripe-connect-log';

@Controller('webhooks/stripe')
export class StripeWebhookController {
  constructor(private store: StripeStore) {}

  @Public()
  @HttpCode(200)
  @Post(':token')
  async receive(
    @Param('token') token: string,
    @Headers('stripe-signature') signature: string,
    @Req() request: any,
  ) {
    const connect = token === 'connect';
    if (!connect && !/^[a-f0-9]{64}$/.test(token)) throw new NotFoundException();
    const platform = !connect && token === process.env.STRIPE_PLATFORM_TOKEN;
    let route = platform || connect
      ? { mode: connect ? 'TEST' : process.env.STRIPE_PLATFORM_MODE || 'TEST' }
      : await this.store.route(token);
    if (!route) throw new NotFoundException();
    if (!signature || !Buffer.isBuffer(request.rawBody)) throw new BadRequestException();
    const secret = connect ? connectSigningSecret() : platform
      ? process.env.STRIPE_PLATFORM_WEBHOOK_SECRET
      : this.store.read(route.tenant_id, route.mode + '/webhook/' + token, route.secret_ref);
    if (!secret || (connect && (secret === process.env.STRIPE_PLATFORM_WEBHOOK_SECRET ||
        (process.env.STRIPE_MODE || 'TEST') !== 'TEST'))) throw new NotFoundException();
    let event: Stripe.Event;
    try {
      event = Stripe.webhooks.constructEvent(request.rawBody, signature, secret, 300);
    } catch {
      throw new BadRequestException('Invalid Stripe signature');
    }
    if (event.livemode !== (route.mode === 'LIVE') || (!connect && event.account))
      throw new BadRequestException('Wrong account or mode');
    if (connect) {
      if (!event.account || !/^acct_[a-zA-Z0-9]+$/.test(event.account))
        throw new BadRequestException('Missing connected account');
      route = await this.store.route(connectRoute(event.account));
      if (route?.mode !== 'TEST') throw new NotFoundException();
      const approved = process.env.STRIPE_LOCAL_TENANT_IDS;
      if (approved && !approved.split(',').includes(route.tenant_id)) throw new NotFoundException();
      const config = await this.store.config(route.tenant_id, 'TEST');
      if (config?.connection_type !== 'CONNECT' || config.id !== route.config_id ||
          config.account_id !== event.account || config.tenant_id !== route.tenant_id)
        throw new BadRequestException('Connected account mismatch');
    }
    if (platform) {
      await this.store.acceptPlatform(event.id, event.livemode);
      return { received: true };
    }
    const object = event.data.object as { id?: string };
    if (!object.id) throw new BadRequestException();
    const received = await this.store.run(route.tenant_id, async (db) => {
      return db.query(
        `WITH received AS (
        INSERT INTO webhook_events(tenant_id,config_id,event_id,event_type,object_id)
        VALUES($1,$2,$3,$4,$5) ON CONFLICT(config_id,event_id) DO NOTHING RETURNING id,tenant_id
      ) INSERT INTO stripe_dispatch SELECT id,tenant_id,now() FROM received`,
        [route.tenant_id, route.config_id, event.id, event.type, object.id],
      );
    });
    if (connect && event.type === 'account.updated') {
      connectLog(route.tenant_id, received?.rowCount ? 'account.updated.queued' : 'account.updated.duplicate',
        { eventId: event.id });
    }
    return { received: true };
  }
}
