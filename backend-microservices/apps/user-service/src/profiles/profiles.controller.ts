import { RequirePermission } from '@workspace/auth';
import { portalFields } from '@workspace/common';
import { Body, Controller, Get, NotFoundException, Param, Post, Put, Req } from '@nestjs/common';
import { IsEmail, IsOptional, IsString } from 'class-validator';
import { PrismaService } from '../prisma/prisma.service';

class CreateProfileDto {
  @IsEmail() email!: string;
  @IsOptional() @IsString() full_name?: string;
  @IsOptional() @IsString() role?: string;
  @IsOptional() @IsString() phone?: string;
}

@Controller('api/profiles')
export class ProfilesController {
  constructor(private readonly prisma: PrismaService) {}

  @Get()
  async findAll(@Req() req: any) {
    const tenantId = req.user?.tenant_id || req.headers['x-tenant-id'];
    const profiles = await this.prisma.profile.findMany({
      where: { tenantId },
      orderBy: { createdAt: 'desc' },
    });
    return { success: true, count: profiles.length, data: profiles.map(portalFields) };
  }

  @Get(':id')
  async findOne(@Req() req: any, @Param('id') id: string) {
    const tenantId = req.user?.tenant_id || req.headers['x-tenant-id'];
    const profile = await this.prisma.profile.findFirst({ where: { id, tenantId } });
    if (!profile) throw new NotFoundException('Profile not found');
    return { success: true, data: portalFields(profile) };
  }

  @Post()
  @RequirePermission('manage_team')
  async create(@Req() req: any, @Body() dto: CreateProfileDto) {
    const tenantId = req.user?.tenant_id || req.headers['x-tenant-id'];
    const created = await this.prisma.profile.create({
      data: {
        tenantId,
        email: dto.email.toLowerCase(),
        fullName: dto.full_name ?? null,
        role: (dto.role as any) ?? 'STAFF',
        phone: dto.phone ?? null,
      },
    });
    return { success: true, data: portalFields(created) };
  }

  @Put(':id')
  @RequirePermission('manage_team')
  async update(@Req() req: any, @Param('id') id: string, @Body() dto: Partial<CreateProfileDto>) {
    const tenantId = req.user?.tenant_id || req.headers['x-tenant-id'];
    const existing = await this.prisma.profile.findFirst({ where: { id, tenantId } });
    if (!existing) throw new NotFoundException('Profile not found');

    const updated = await this.prisma.profile.update({
      where: { id },
      data: {
        ...(dto.full_name !== undefined ? { fullName: dto.full_name } : {}),
        ...(dto.role ? { role: dto.role as any } : {}),
        ...(dto.phone !== undefined ? { phone: dto.phone } : {}),
      },
    });
    return { success: true, data: portalFields(updated) };
  }
}
