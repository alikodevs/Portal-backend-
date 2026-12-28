import { Controller, Get, Headers, UnauthorizedException } from '@nestjs/common';
import { createHash } from 'node:crypto';
import { Public } from '../common/decorators/auth.decorators';
import { PrismaService } from '../prisma/prisma.service';

@Controller('api/license')
export class LicenseController {
  constructor(private readonly prisma: PrismaService) {}

  @Public()
  @Get('verify')
  async verify(@Headers('x-firm-license-key') licenseKey: string) {
    if (!licenseKey) throw new UnauthorizedException('Missing x-firm-license-key header');
    const licenseKeyHash = createHash('sha256').update(licenseKey).digest('hex');

    const firm = await this.prisma.platformFirm.findUnique({
      where: { licenseKeyHash },
      include: { subscriptions: { include: { plan: true }, orderBy: { createdAt: 'desc' }, take: 1 } },
    });
    if (!firm) throw new UnauthorizedException('Invalid license key');

    const sub = firm.subscriptions[0] || null;
    return {
      success: true,
      firmSlug: firm.slug,
      status: sub?.status || firm.status,
      planKey: sub?.plan?.key ?? null,
      enabledModules: sub?.plan?.features ?? null,
      currentPeriodEnd: sub?.currentPeriodEnd ?? null,
    };
  }
}
