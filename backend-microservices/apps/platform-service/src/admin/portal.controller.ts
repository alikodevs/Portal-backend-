import {
  BadRequestException,
  Controller,
  Get,
  Param,
  Post,
  ServiceUnavailableException,
} from '@nestjs/common';
import { createHmac } from 'node:crypto';
import { z } from 'zod';
import { PrismaService } from '../prisma/prisma.service';
import { RequirePermission } from '../common/decorators/auth.decorators';

const tenant = z.object({
  id: z.string().uuid(),
  name: z.string(),
  subdomain: z.string().nullable(),
  contactEmail: z.string().nullable(),
});
const endpoint = () => process.env.PORTAL_SERVICE_URL?.replace(/\/$/, '');
async function directory(payload: Record<string, string>) {
  const secret = process.env.CONTROL_PLANE_WEBHOOK_SECRET;
  const base = endpoint();
  if (!base || !secret || secret === 'change-me-hmac-secret')
    throw new ServiceUnavailableException('Portal directory is not configured.');
  const body = JSON.stringify(payload);
  const timestamp = String(Date.now());
  const signature = createHmac('sha256', secret)
    .update('platform-directory.' + timestamp + '.' + body)
    .digest('hex');
  const response = await fetch(base + '/api/internal/platform-directory', {
    method: 'POST',
    body,
    redirect: 'error',
    signal: AbortSignal.timeout(8000),
    headers: {
      'content-type': 'application/json',
      'x-platform-timestamp': timestamp,
      'x-platform-signature': signature,
    },
  });
  if (response.status === 409)
    throw new BadRequestException('The workspace already exists. Import it instead.');
  if (!response.ok) throw new ServiceUnavailableException('The portal directory could not be reached.');
  return response.json();
}
@Controller('api/platform/admin/firms')
@RequirePermission('manage_platform_firms')
export class PortalController {
  constructor(private readonly db: PrismaService) {}

  private async unlinked() {
    const list = tenant.array().parse(await directory({ operation: 'list' }));
    const firms = await this.db.platformFirm.findMany({ select: { tenantId: true, slug: true } });
    return list.filter((t) => !firms.some((f) => f.tenantId === t.id || f.slug === t.subdomain));
  }

  @Get('portal/status')
  async status() {
    try {
      const tenants = await this.unlinked();
      return { connected: true, canImport: tenants.length > 0, unlinked: tenants.length };
    } catch {
      return { connected: false, canImport: false, unlinked: 0 };
    }
  }

  @Post('import-portal')
  async importPortal() {
    const tenants = await this.unlinked();
    const added: string[] = [],
      skipped: string[] = [];
    for (const t of tenants) {
      if (!t.subdomain) {
        skipped.push(t.name);
        continue;
      }
      const result = await this.db.platformFirm.createMany({
        skipDuplicates: true,
        data: [
          {
            name: t.name,
            slug: t.subdomain,
            tenantId: t.id,
            ownerEmail: t.contactEmail,
            apiBaseUrl: endpoint(),
            portalSyncedAt: new Date(),
          },
        ],
      });
      (result.count ? added : skipped).push(t.name);
    }
    return { added, skipped };
  }

  @Post(':id/portal')
  async provision(@Param('id') id: string) {
    const firm = await this.db.platformFirm.findUniqueOrThrow({ where: { id } });
    if (firm.tenantId) return { id, name: firm.name, tenantId: firm.tenantId };
    if (!firm.ownerEmail) throw new BadRequestException('An owner email is required.');
    const result = await directory({
      operation: 'provision',
      firmId: id,
      name: firm.name,
      slug: firm.slug,
      email: firm.ownerEmail,
    });
    const tenantId = z.object({ id: z.string().uuid() }).parse(result).id;
    return this.db.platformFirm.update({
      where: { id, tenantId: null },
      data: {
        tenantId,
        apiBaseUrl: endpoint(),
        portalSyncedAt: new Date(),
        portalError: null,
      },
      select: { id: true, name: true, tenantId: true },
    });
  }
}
