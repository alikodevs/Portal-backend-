import {
  Injectable,
  OnModuleDestroy,
  OnModuleInit,
  ForbiddenException,
  NestInterceptor,
  CallHandler,
  ExecutionContext,
} from '@nestjs/common';
import { PrismaClient, Prisma } from '@prisma/client/billing';
import { connectWithRetry, tenantContext } from '@workspace/database';
import { bookingKey } from '@workspace/common';
import { CanActivate } from '@nestjs/common';
import { Observable } from 'rxjs';

@Injectable()
export class BillingContext implements NestInterceptor {
  intercept(ctx: ExecutionContext, next: CallHandler) {
    const req = ctx.switchToHttp().getRequest();
    const internal =
      req.path.startsWith('/internal/appointments/') && req.headers['x-service-key'] === bookingKey();
    const tenantId = internal ? req.body?.tenantId : req.user?.tenant_id;
    if (req.user && !tenantId) throw new ForbiddenException('Missing tenant');
    return new Observable((observer) =>
      tenantContext.run({ tenantId: tenantId || '', correlationId: req.headers['x-correlation-id'] }, () =>
        next.handle().subscribe(observer),
      ),
    );
  }
}

@Injectable()
export class PrismaService implements OnModuleInit, OnModuleDestroy {
  private readonly client = new PrismaClient();
  private readonly scoped = this.client.$extends({
    query: {
      $allModels: {
        $allOperations: async ({ args, query }) => {
          const [, value] = await this.client.$transaction([this.context(), query(args)]);
          return value;
        },
      },
    },
  });
  private context() {
    const tenant = tenantContext.getStore()?.tenantId;
    if (!tenant) throw new ForbiddenException('Missing tenant');
    return this.client.$queryRaw`SELECT set_config('app.tenant_id',${tenant}::uuid::text,true)`;
  }
  get invoice() {
    return this.scoped.invoice;
  }
  get payment() {
    return this.scoped.payment;
  }
  get paymentPlan() {
    return this.scoped.paymentPlan;
  }
  get paymentReminder() {
    return this.scoped.paymentReminder;
  }
  get outboxEvent() {
    return this.client.outboxEvent;
  }
  get $queryRaw() {
    return this.client.$queryRaw.bind(this.client);
  }
  async $transaction<T>(fn: (tx: Prisma.TransactionClient) => Promise<T>) {
    const tenant = tenantContext.getStore()?.tenantId;
    if (!tenant) throw new ForbiddenException('Missing tenant');
    return this.client.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT set_config('app.tenant_id',${tenant}::uuid::text,true)`;
      return fn(tx);
    });
  }
  async eachFirm(fn: (tenant: string) => Promise<unknown>) {
    const firms = await this.client.$queryRaw<{ id: string }[]>`SELECT id FROM tenants`;
    for (const { id } of firms) await tenantContext.run({ tenantId: id }, () => fn(id));
  }
  async onModuleInit() {
    await connectWithRetry(this.client);
  }
  async onModuleDestroy() {
    await this.client.$disconnect();
  }
}

@Injectable()
export class BillingMembership implements CanActivate {
  constructor(private readonly db: PrismaService) {}
  async canActivate(context: ExecutionContext) {
    const req = context.switchToHttp().getRequest();
    if (!req.user) return true; // Public routes use their own verification.
    const { tenant_id: tenant, id, user_type: type } = req.user;
    if (!tenant || !id) return false;
    if (type === 'client') {
      const rows = await this.db
        .$queryRaw<{ id: string }[]>`SELECT id FROM app.clients WHERE id=${id}::uuid AND tenant_id=${tenant}::uuid`;
      req.user.role = 'CLIENT';
      return rows.length === 1;
    }
    if (type !== 'staff') return false;
    const rows = await this.db.$queryRaw<{ role: string; permissions: unknown }[]>`
      SELECT role,permissions FROM app.tenant_memberships
      WHERE tenant_id=${tenant}::uuid AND user_id=${id}::uuid`;
    if (rows.length !== 1) return false;
    Object.assign(req.user, rows[0]);
    return true;
  }
}
