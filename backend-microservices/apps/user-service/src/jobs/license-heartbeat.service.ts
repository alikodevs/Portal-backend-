import { Injectable, OnModuleInit } from '@nestjs/common';
import { Interval } from '@nestjs/schedule';
import { CacheService } from '@workspace/cache';
import { AppLoggerService } from '@workspace/logger';
import { PrismaService } from '../prisma/prisma.service';

@Injectable()
export class LicenseHeartbeatService implements OnModuleInit {
  constructor(
    private readonly prisma: PrismaService,
    private readonly cache: CacheService,
    private readonly logger: AppLoggerService,
  ) {}

  async onModuleInit() {
    if (process.env.ENABLE_LICENSE_HEARTBEAT === 'true') {
      await this.verifyLicense().catch(() => undefined);
    }
  }

  @Interval(24 * 60 * 60 * 1000)
  async scheduledVerify() {
    if (process.env.ENABLE_LICENSE_HEARTBEAT === 'true') {
      await this.verifyLicense().catch(() => undefined);
    }
  }

  async verifyLicense() {
    const serverUrl = process.env.SUBSCRIPTION_SERVER_URL;
    const licenseKey = process.env.FIRM_LICENSE_KEY;
    if (!serverUrl || !licenseKey) return { checked: false, reason: 'not_configured' };

    const res = await fetch(`${serverUrl.replace(/\/$/, '')}/api/license/verify`, {
      headers: { 'x-firm-license-key': licenseKey },
    });
    if (!res.ok) {
      this.logger.warn(`License verify returned HTTP ${res.status}`, 'LicenseHeartbeat');
      return { checked: false, httpStatus: res.status };
    }

    const data: any = await res.json();
    if (!data?.firmSlug) return { checked: false, reason: 'invalid_payload' };

    const tenant = await this.prisma.tenant.findFirst({
      where: { subdomain: String(data.firmSlug).toLowerCase() },
    });
    if (!tenant) return { checked: false, reason: 'tenant_not_found' };

    const branding = ((tenant.branding as Record<string, any>) || {});
    await this.prisma.tenant.update({
      where: { id: tenant.id },
      data: {
        branding: { ...branding, status: data.status, planKey: data.planKey ?? branding.planKey },
        ...(data.enabledModules !== undefined ? { enabledModules: data.enabledModules } : {}),
      },
    });

    await this.cache.set(`tenant:sub:${tenant.id}`, { status: data.status, planKey: data.planKey }, 86400).catch(() => undefined);
    return { checked: true, tenantId: tenant.id, status: data.status };
  }
}
