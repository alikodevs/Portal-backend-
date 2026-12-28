import { Module } from '@nestjs/common';
import { BillingController } from './billing.controller';
import { StripeBillingService } from './stripe-billing.service';
import { WebhookController } from './webhook.controller';

@Module({
  controllers: [BillingController, WebhookController],
  providers: [StripeBillingService],
  exports: [StripeBillingService],
})
export class BillingModule {}
