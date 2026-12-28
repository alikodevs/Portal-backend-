import { AsyncLocalStorage } from 'node:async_hooks';
import { Global, Module } from '@nestjs/common';

export { connectWithRetry } from './connect';

export interface TenantContextStore {
  tenantId: string;
  correlationId?: string;
}

export const tenantContext = new AsyncLocalStorage<TenantContextStore>();

/**
 * Wraps any service-specific PrismaClient with automatic tenantId scoping
 * using Prisma Client Extensions ($extends) + AsyncLocalStorage.
 */
export function withTenantScope<T extends { $extends: Function }>(client: T) {
  return client.$extends({
    query: {
      $allModels: {
        async $allOperations({ args, query, operation }: any) {
          const store = tenantContext.getStore();
          if (!store?.tenantId) {
            return query(args);
          }
          const tenantId = store.tenantId;

          if (['findMany', 'findFirst', 'count', 'updateMany', 'deleteMany'].includes(operation)) {
            args.where = { ...args.where, tenantId };
          } else if (operation === 'create') {
            args.data = { ...args.data, tenantId };
          }
          return query(args);
        },
      },
    },
  });
}

@Global()
@Module({})
export class DatabaseModule {}
