import { Injectable, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { PrismaClient } from '@prisma/client/communication';
import { connectWithRetry, withTenantScope } from '@workspace/database';

@Injectable()
export class PrismaService extends PrismaClient implements OnModuleInit, OnModuleDestroy {
  async onModuleInit() {
    await connectWithRetry(this);
  }

  async onModuleDestroy() {
    await this.$disconnect();
  }

  get scoped() {
    return withTenantScope(this);
  }
}
