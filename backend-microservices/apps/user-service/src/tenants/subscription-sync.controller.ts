import { Body, Controller, ForbiddenException, Headers, NotFoundException, Post, Req } from '@nestjs/common';
import { createHmac, timingSafeEqual } from 'node:crypto';
import { Public } from '@workspace/auth';
import { CacheService } from '@workspace/cache';
import { PrismaService } from '../prisma/prisma.service';

const MAX_SKEW_MS = 5 * 60 * 1000;

@Controller('api/internal')
export class SubscriptionSyncController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly cache: CacheService,
  ) {}

  @Public()
  @Post('subscription-sync')
  async syncSubscription(
    @Headers('x-platform-signature') signature: string,
    @Headers('x-platform-timestamp') timestamp: string,
    @Req() req: any,
    @Body() body: { firmSlug: string; status: string; planKey?: string; enabledModules?: unknown; currentPeriodEnd?: string },
  ) {
    if (!signature || !timestamp) {
      throw new ForbiddenException('Missing X-Platform-Signature or X-Platform-Timestamp');
    }

    const ts = Number(timestamp);
    if (!Number.isFinite(ts) || Math.abs(Date.now() - ts) > MAX_SKEW_MS) {
      throw new ForbiddenException('Expired or invalid X-Platform-Timestamp');
    }

    const secret = process.env.CONTROL_PLANE_WEBHOOK_SECRET || 'change-me-hmac-secret';
    const raw = req.rawBody ? req.rawBody.toString('utf8') : JSON.stringify(body);
    const expected = createHmac('sha256', secret).update(`${timestamp}.${raw}`).digest('hex');

    const sigBuf = Buffer.from(signature, 'utf8');
    const expBuf = Buffer.from(expected, 'utf8');
    if (sigBuf.length !== expBuf.length || !timingSafeEqual(sigBuf, expBuf)) {
      throw new ForbiddenException('Invalid control-plane signature');
    }

    const tenant = await this.prisma.tenant.findFirst({ where: { subdomain: body.firmSlug.toLowerCase() } });
    if (!tenant) throw new NotFoundException(`Tenant '${body.firmSlug}' not found`);

    const branding = ((tenant.branding as Record<string, any>) || {});
    const updated = await this.prisma.tenant.update({
      where: { id: tenant.id },
      data: {
        branding: { ...branding, status: body.status, planKey: body.planKey ?? branding.planKey },
        ...(body.enabledModules !== undefined ? { enabledModules: body.enabledModules as any } : {}),
      },
    });

    await this.cache.set(`tenant:sub:${tenant.id}`, { status: body.status, planKey: body.planKey }, 300).catch(() => undefined);
    return { success: true, tenantId: updated.id, status: body.status };
  }
}
