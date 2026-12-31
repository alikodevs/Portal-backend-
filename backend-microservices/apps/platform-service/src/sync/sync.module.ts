import { Global, Module } from '@nestjs/common';
import { TenantSyncService } from './tenant-sync.service';

@Global()
@Module({
  providers: [TenantSyncService],
  exports: [TenantSyncService],
})
export class SyncModule {}
