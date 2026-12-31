import { Module } from '@nestjs/common';
import { DirectoryController } from './directory.controller';
import { FirmsController } from './firms.controller';
import { LicenseController } from './license.controller';
import { MetricsController } from './metrics.controller';

@Module({
  controllers: [FirmsController, LicenseController, MetricsController, DirectoryController],
})
export class FirmsModule {}
