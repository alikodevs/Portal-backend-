import {
  BadRequestException,
  Body,
  ConflictException,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import { Prisma, PlatformFirm, PlatformSubscription, PlatformPlan } from '@prisma/client/platform';
import { randomUUID } from 'node:crypto';
import { z } from 'zod';
import { RequirePermission } from '../common/decorators/auth.decorators';
import { PrismaService } from '../prisma/prisma.service';
import { listOrder } from './list-order';
import { TenantSyncService } from '../sync/tenant-sync.service';
import {
  email,
  invoiceView,
  like,
  optionalText,
  paging,
  settings,
  statuses,
  stripeStatus,
  subscriptionView,
  text,
} from './common';

const fields = z.object({
  name: text,
  ownerName: text,
  ownerEmail: email,
  phone: optionalText,
  website: optionalText,
  city: optionalText,
  state: optionalText,
  size: optionalText,
  notes: optionalText,
  founding: z.boolean().default(false),
  practiceAreas: z.array(text).max(100).default([]),
  appUrl: z
    .string()
    .url()
    .regex(/^https?:/)
    .nullish(),
});
const create = fields.extend({
  status: statuses.default('ONBOARDING'),
  slug: z
    .string()
    .regex(/^[a-z0-9-]{1,100}$/)
    .optional(),
});
const member = z.object({
  name: text,
  email,
  role: z.enum(['OWNER', 'STAFF', 'ATTORNEY', 'BILLING']),
  status: z.enum(['ACTIVE', 'INVITED', 'DISABLED']).default('ACTIVE'),
  barNumber: z.string().max(64).nullish(),
});

export async function newFirm(tx: Prisma.TransactionClient, input: z.input<typeof create>) {
  const data = create.parse(input);
  const config = await settings(tx);
  if (
    data.founding &&
    (await tx.platformFirm.count({ where: { founding: true } })) >= config.foundingPlaces
  ) {
    throw new ConflictException('No founding places remain. Clear the founding option or adjust the limit.');
  }
  const slug =
    data.slug ??
    data.name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .slice(0, 80) +
      '-' +
      randomUUID().slice(0, 8);
  return tx.platformFirm.create({
    data: {
      ...data,
      slug,
      trialEndsAt: data.status === 'TRIAL' ? new Date(Date.now() + config.trialDays * 86400000) : null,
      users: { create: { name: data.ownerName, email: data.ownerEmail, role: 'OWNER', status: 'ACTIVE' } },
    },
  });
}

const subscriptionInclude = { include: { plan: true }, orderBy: { createdAt: 'desc' as const } };
function summary(f: PlatformFirm & { subscriptions: (PlatformSubscription & { plan: PlatformPlan })[] }) {
  const { licenseKeyHash, apiBaseUrl, subscriptions, ...firm } = f;
  const plans = subscriptions.map(subscriptionView);
  return {
    ...firm,
    subscription: plans.find((p) => p.status !== 'CANCELED') ?? plans[0] ?? null,
    mrr: plans.reduce((total, p) => total + p.mrr, 0),
  };
}
@Controller('api/platform/admin/firms')
@RequirePermission('manage_platform_firms')
export class AdminFirmsController {
  constructor(
    private readonly db: PrismaService,
    private readonly sync: TenantSyncService,
  ) {}

  @Get()
  async list(@Query() query: Record<string, string>) {
    const { page, pageSize, range, q, status } = paging(query);
    const where: Prisma.PlatformFirmWhereInput = {
      status: status || undefined,
      OR: q ? [{ name: like(q) }, { ownerName: like(q) }, { ownerEmail: like(q) }] : undefined,
    };
    const revenue = query.sort === 'mrr';
    const orderBy = listOrder<Prisma.PlatformFirmOrderByWithRelationInput>(query, {
      recent: d => ({ createdAt: d }),
      name: d => ({ name: d }),
      status: d => ({ status: d }),
      trialEndsAt: d => ({ trialEndsAt: { sort: d, nulls: 'last' } }),
      mrr: () => ({ id: 'asc' }),
    }, 'recent', query.sort === 'name' ? 'asc' : 'desc');
    const [total, firms] = await this.db.$transaction([
      this.db.platformFirm.count({ where }),
      this.db.platformFirm.findMany({
        where,
        ...(!revenue && range),
        orderBy,
        include: { subscriptions: subscriptionInclude, _count: { select: { users: true } } },
      }),
    ]);
    const rows = firms.map((f) => ({ ...summary(f), usersCount: f._count.users }));
    const items = revenue
      ? rows.sort((a, b) => query.direction === 'asc' ? a.mrr - b.mrr : b.mrr - a.mrr).slice(range.skip, range.skip + pageSize)
      : rows;
    return { items, total, page, pageSize, success: true, count: total, data: items };
  }

  @Post()
  async add(@Body() body: unknown) {
    const input = create.parse(body);
    const firm = await this.db.$transaction((tx) => newFirm(tx, input), { isolationLevel: 'Serializable' });
    return { id: firm.id, name: firm.name };
  }

  @Get(':id')
  async detail(@Param('id') id: string) {
    const f = await this.db.platformFirm.findUniqueOrThrow({
      where: { id },
      include: {
        subscriptions: subscriptionInclude,
        users: { orderBy: { createdAt: 'asc' } },
        invoices: { orderBy: { createdAt: 'desc' } },
        tickets: { orderBy: { createdAt: 'desc' } },
        leads: true,
      },
    });
    const activity = await this.db.platformAudit.findMany({
      where: { entityType: 'firm', entityId: id },
      orderBy: { createdAt: 'desc' },
      take: 50,
    });
    const config = await settings(this.db);
    return {
      ...summary(f),
      activity,
      invoices: f.invoices.map(invoiceView),
      ...stripeStatus(),
      foundingDiscountPercent: config.foundingDiscountPercent,
      seatsUsed: f.users.filter((u) => u.status !== 'DISABLED').length,
    };
  }

  @Patch(':id')
  async edit(@Param('id') id: string, @Body() body: unknown) {
    const input = fields.partial().parse(body);
    return this.db.$transaction(
      async (tx) => {
        const old = await tx.platformFirm.findUniqueOrThrow({ where: { id } });
        if (
          input.founding &&
          !old.founding &&
          (await tx.platformFirm.count({ where: { founding: true } })) >= (await settings(tx)).foundingPlaces
        ) {
          throw new ConflictException('No founding places remain.');
        }
        const firm = await tx.platformFirm.update({ where: { id }, data: input });
        if (old.ownerEmail && (input.ownerName || input.ownerEmail))
          await tx.platformFirmUser.updateMany({
            where: { firmId: id, email: old.ownerEmail, role: 'OWNER' },
            data: { name: input.ownerName, email: input.ownerEmail },
          });
        return { id, name: firm.name };
      },
      { isolationLevel: 'Serializable' },
    );
  }

  @Post(':id/status')
  async changeStatus(@Param('id') id: string, @Body('status') value: string) {
    const status = statuses.parse(value);
    const config = await settings(this.db);
    const firm = await this.db.platformFirm.update({
      where: { id },
      data: {
        status,
        trialEndsAt: status === 'TRIAL' ? new Date(Date.now() + config.trialDays * 86400000) : null,
      },
    });
    if (firm.apiBaseUrl) await this.sync.dispatchToFirm(id, firm.apiBaseUrl, { firmSlug: firm.slug, status });
    return { id, status };
  }

  @Delete(':id')
  async remove(@Param('id') id: string) {
    const result = await this.db.platformFirm.deleteMany({
      where: {
        id,
        invoices: { none: {} },
        subscriptions: { none: {} },
        tickets: { none: {} },
        leads: { none: {} },
        referralAttribution: null,
        stripeCustomerId: null,
        tenantId: null,
      },
    });
    if (!result.count)
      throw new ConflictException('This firm has linked records. Suspend it to preserve its history.');
    return { ok: true };
  }

  @Post(':id/users')
  async addUser(@Param('id') firmId: string, @Body() body: unknown) {
    const user = await this.db.platformFirmUser.create({ data: { firmId, ...member.parse(body) } });
    const [sub, count] = await Promise.all([
      this.db.platformSubscription.findFirst({
        where: { firmId, status: { in: ['ACTIVE', 'TRIALING', 'PAST_DUE'] } },
        orderBy: { createdAt: 'desc' },
      }),
      this.db.platformFirmUser.count({ where: { firmId, status: { not: 'DISABLED' } } }),
    ]);
    return { ...user, overSeats: !!sub && count > sub.seats };
  }

  @Patch(':id/users/:userId')
  editUser(@Param('id') firmId: string, @Param('userId') id: string, @Body() body: unknown) {
    return this.changeMember(firmId, id, member.partial().parse(body));
  }

  @Delete(':id/users/:userId')
  deleteUser(@Param('id') firmId: string, @Param('userId') id: string) {
    return this.changeMember(firmId, id, null);
  }

  private changeMember(firmId: string, id: string, data: Partial<z.infer<typeof member>> | null) {
    return this.db.$transaction(async (tx) => {
      const current = await tx.platformFirmUser.findUniqueOrThrow({ where: { id, firmId } });
      const next = data && { ...current, ...data };
      if (current.role === 'OWNER') {
        const firm = await tx.platformFirm.findUniqueOrThrow({ where: { id: firmId } });
        const primary = firm.ownerEmail === current.email;
        if (next?.role !== 'OWNER' || next.status !== 'ACTIVE') {
          const replacement = await tx.platformFirmUser.findFirst({
            where: { firmId, id: { not: id }, role: 'OWNER', status: 'ACTIVE' },
            orderBy: { id: 'asc' },
          });
          if (!replacement) throw new ConflictException('Assign another active owner first.');
          if (primary) await tx.platformFirm.update({
            where: { id: firmId },
            data: { ownerName: replacement.name, ownerEmail: replacement.email },
          });
        } else if (primary && (data?.name || data?.email)) {
          await tx.platformFirm.update({
            where: { id: firmId },
            data: { ownerName: next.name, ownerEmail: next.email },
          });
        }
      }
      return data ? tx.platformFirmUser.update({ where: { id, firmId }, data })
        : tx.platformFirmUser.delete({ where: { id, firmId } });
    }, { isolationLevel: 'Serializable' });
  }
}
