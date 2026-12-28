import { Global, Module } from '@nestjs/common';
import { AffiliatesController } from './affiliates.controller';
import { CommissionService } from './commission.service';
import { StripeConnectService } from './stripe-connect.service';

@Global()
@Module({
  controllers: [AffiliatesController],
  providers: [StripeConnectService, CommissionService],
  exports: [StripeConnectService, CommissionService],
})
export class AffiliatesModule {}
