import { Body, Controller, Get, Put, Query } from '@nestjs/common';
import { Prisma } from '@prisma/client/platform';
import { listOrder } from './list-order';
import { z } from 'zod';
import { RequirePermission } from '../common/decorators/auth.decorators';
import { PrismaService } from '../prisma/prisma.service';
import { MailService } from '../mail/mail.service';
import { email, like, paging, settings, siteUrl, stripeStatus } from './common';

@Controller('api/platform/admin')
export class SettingsController {
  constructor(
    private readonly db: PrismaService,
    private readonly mail: MailService,
  ) {}

  @Get('audit')
  @RequirePermission('view_audit')
  async audit(@Query() query: Record<string, string>) {
    const { page, pageSize, range, q } = paging(query);
    const days = z.coerce
      .number()
      .int()
      .min(1)
      .max(3650)
      .optional()
      .parse(query.days || undefined);
    const where = {
      entityType: query.entityType || undefined,
      createdAt: days ? { gte: new Date(Date.now() - days * 86400000) } : undefined,
      OR: q ? [{ summary: like(q) }, { actorEmail: like(q) }] : undefined,
    };
    const [items, total] = await this.db.$transaction([
      this.db.platformAudit.findMany({ where, ...range, orderBy: listOrder<Prisma.PlatformAuditOrderByWithRelationInput>(query, {
        createdAt: d => ({ createdAt: d }),
        actorEmail: d => ({ actorEmail: { sort: d, nulls: 'last' } }),
        action: d => ({ action: d }),
      }, 'createdAt') }),
      this.db.platformAudit.count({ where }),
    ]);
    return { items, total, page, pageSize };
  }

  @Get('settings/stripe-health')
  @RequirePermission('manage_settings')
  async stripeHealth(@Query('page') page='1') {
    const offset=(z.coerce.number().int().min(1).max(100000).parse(page)-1)*25;
    return this.db.$queryRaw`SELECT * FROM app.stripe_health() LIMIT 25 OFFSET ${offset}`;
  }

  @Get('settings')
  @RequirePermission('manage_billing')
  async read() {
    const { stripeEnabled, stripeMode, stripeWebhook } = stripeStatus();
    return {
      settings: await settings(this.db),
      // This service ships the tenant health endpoint. The legacy server does not.
      capabilities: { firmPaymentHealth: true },
      integrations: {
        stripe: stripeEnabled,
        stripeMode,
        stripeWebhook,
        stripeTax: process.env.STRIPE_TAX === 'true',
        email: this.mail.enabled,
        mailFrom: process.env.MAIL_FROM || '',
        siteUrl: siteUrl(),
        adminUrl: siteUrl() + '/platform',
      },
    };
  }

  @Put('settings')
  @RequirePermission('manage_settings')
  async save(@Body() body: unknown) {
    const value = z
      .object({
        leadNotifyEmails: z.array(email).max(30),
        supportEmail: email.or(z.literal('')),
        foundingPlaces: z.number().int().min(0).max(100000),
        foundingDiscountPercent: z.number().min(0).max(100),
        foundingDiscountMonths: z.number().int().min(1).max(120),
        trialDays: z.number().int().min(0).max(90),
        stripeFoundingCouponId: z.string().max(255),
        sendLeadAutoReply: z.boolean(),
      })
      .parse(body);
    await this.db.platformSetting.upsert({
      where: { key: 'platform' },
      create: { key: 'platform', value },
      update: { value },
    });
    return this.read();
  }
}
