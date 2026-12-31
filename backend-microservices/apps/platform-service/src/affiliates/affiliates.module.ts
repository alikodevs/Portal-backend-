import { Global, Module } from '@nestjs/common';
import { AffiliatesController } from './affiliates.controller';
import { CommissionService } from './commission.service';

@Global()
@Module({
  controllers: [AffiliatesController],
  providers: [CommissionService],
  exports: [CommissionService],
})
export class AffiliatesModule {}
