import { Body, Controller, Get, NotFoundException, Param, Post } from '@nestjs/common';
import { IsOptional, IsString } from 'class-validator';
import { createHash, randomBytes } from 'node:crypto';
import { RequirePermission } from '../common/decorators/auth.decorators';
import { PrismaService } from '../prisma/prisma.service';

class CreateFirmDto {
  @IsString() name!: string;
  @IsString() slug!: string;
  @IsOptional() @IsString() api_base_url?: string;
  @IsOptional() @IsString() referral_code?: string;
}

@Controller('api/platform')
export class FirmsController {
  constructor(private readonly prisma: PrismaService) {}

  @Get('firms')
  @RequirePermission('manage_platform_firms')
  async listFirms() {
    const firms = await this.prisma.platformFirm.findMany({
      select: {
        id: true,
        name: true,
        slug: true,
        status: true,
        createdAt: true,
        subscriptions: { include: { plan: true }, orderBy: { createdAt: 'desc' } },
        users: { where: { role: 'OWNER' }, select: { name: true, email: true }, take: 1 },
        _count: { select: { users: true } },
      },
      orderBy: { createdAt: 'desc' },
    });
    return { success: true, count: firms.length, data: firms };
  }

  @Post('firms')
  @RequirePermission('manage_platform_firms')
  async createFirm(@Body() dto: CreateFirmDto) {
    const rawLicenseKey = `lic_${randomBytes(24).toString('hex')}`;
    const licenseKeyHash = createHash('sha256').update(rawLicenseKey).digest('hex');

    const firm = await this.prisma.platformFirm.create({
      data: {
        name: dto.name,
        slug: dto.slug.toLowerCase(),
        apiBaseUrl: dto.api_base_url ?? null,
        licenseKeyHash,
      },
    });

    if (dto.referral_code) {
      const partner = await this.prisma.affiliatePartner.findFirst({
        where: { referralCode: dto.referral_code.toUpperCase(), status: 'ACTIVE' },
      });
      if (partner) {
        await this.prisma.referralAttribution.create({
          data: {
            affiliateId: partner.id,
            referralCode: partner.referralCode,
            firmId: firm.id,
            status: 'SIGNED_UP',
          },
        });
      }
    }
    return { success: true, data: firm, licenseKey: rawLicenseKey };
  }

  @Post('admin/firms/:id/rotate-license')
  @RequirePermission('manage_platform_firms')
  async rotateLicense(@Param('id') id: string) {
    const existing = await this.prisma.platformFirm.findUnique({ where: { id } });
    if (!existing) throw new NotFoundException('Firm not found');

    const rawLicenseKey = `lic_${randomBytes(24).toString('hex')}`;
    const licenseKeyHash = createHash('sha256').update(rawLicenseKey).digest('hex');
    await this.prisma.platformFirm.update({ where: { id }, data: { licenseKeyHash } });
    return { success: true, licenseKey: rawLicenseKey };
  }

  @Get('admin/tickets')
  @RequirePermission('manage_platform_firms')
  async listTickets() {
    const tickets = await this.prisma.platformTicket.findMany({ orderBy: { createdAt: 'desc' } });
    return { success: true, count: tickets.length, data: tickets };
  }
}
