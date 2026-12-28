import {
  BadRequestException,
  Body,
  ConflictException,
  Controller,
  ForbiddenException,
  Headers,
  Post,
  Req,
} from '@nestjs/common';
import { createHmac, timingSafeEqual } from 'node:crypto';
import { Public } from '@workspace/auth';
import { PrismaService } from '../prisma/prisma.service';

const select = { id: true, name: true, subdomain: true, contactEmail: true };

@Controller('api/internal/platform-directory')
export class PlatformDirectoryController {
  constructor(private readonly db: PrismaService) {}

  // This service-to-service operation never creates staff accounts or changes membership.
  @Public()
  @Post()
  async directory(
    @Headers('x-platform-signature') signature: string,
    @Headers('x-platform-timestamp') timestamp: string,
    @Req() req: { rawBody?: Buffer },
    @Body() body: { operation: string; slug?: string; name?: string; email?: string; firmId?: string },
  ) {
    const secret = process.env.CONTROL_PLANE_WEBHOOK_SECRET;
    if (
      !secret ||
      secret === 'change-me-hmac-secret' ||
      !signature ||
      !timestamp ||
      !Number.isFinite(Number(timestamp)) ||
      Math.abs(Date.now() - Number(timestamp)) > 60000 ||
      !req.rawBody
    )
      throw new ForbiddenException();
    const digest = createHmac('sha256', secret)
      .update('platform-directory.' + timestamp + '.')
      .update(req.rawBody)
      .digest();
    const supplied = Buffer.from(signature, 'hex');
    if (supplied.length !== digest.length || !timingSafeEqual(digest, supplied))
      throw new ForbiddenException();
    if (body.operation === 'list') return this.db.tenant.findMany({ select, orderBy: { createdAt: 'asc' } });
    if (
      body.operation !== 'provision' ||
      !body.slug ||
      !/^[a-z0-9-]{1,100}$/.test(body.slug) ||
      !body.name?.trim() ||
      !body.email ||
      !body.firmId
    )
      throw new BadRequestException('Incomplete firm details.');
    const { slug, name, email, firmId } = body;
    const existing = await this.db.tenant.findUnique({ where: { subdomain: slug } });
    if (existing) {
      const branding = existing.branding as { platformFirmId?: string } | null;
      if (branding?.platformFirmId !== firmId)
        throw new ConflictException('This workspace already exists. Import it instead.');
      return { id: existing.id };
    }
    return this.db.tenant.create({
      data: { name, subdomain: slug, contactEmail: email, branding: { platformFirmId: firmId } },
      select: { id: true },
    });
  }
}
