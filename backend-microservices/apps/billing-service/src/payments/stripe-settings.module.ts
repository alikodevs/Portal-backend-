import { Module } from '@nestjs/common';
import { StripeSettingsController } from './stripe-settings.controller';
import { StripeStore } from './stripe-store';

@Module({
  controllers: [StripeSettingsController],
  providers: [StripeStore],
  exports: [StripeStore],
})
export class StripeSettingsModule {}
