import { Module } from '@nestjs/common';
import { BillingModule } from '../billing/billing.module';
import { AdminBillingController } from './billing.controller';
import { AdminFirmsController } from './firms.controller';
import { ContentController } from './content.controller';
import { CrmController } from './crm.controller';
import { SettingsController } from './settings.controller';
import { TeamController } from './team.controller';
import { PortalController } from './portal.controller';

@Module({
  imports: [BillingModule],
  controllers: [
    AdminBillingController,
    PortalController,
    AdminFirmsController,
    ContentController,
    CrmController,
    SettingsController,
    TeamController,
  ],
})
export class AdminModule {}
