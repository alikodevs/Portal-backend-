import { Body, Controller, Delete, Get, NotFoundException, Param, Post, Put, Req } from '@nestjs/common';
import { IsArray, IsString } from 'class-validator';
import { RequirePermission } from '@workspace/auth';
import { PrismaService } from '../prisma/prisma.service';

class CreateRoleDto {
  @IsString() name!: string;
  @IsArray() permissions!: string[];
}

@Controller('api/roles')
export class RolesController {
  constructor(private readonly prisma: PrismaService) {}

  @Get()
  async findAll(@Req() req: any) {
    const tenantId = req.user?.tenant_id || req.headers['x-tenant-id'];
    const roles = await this.prisma.customRole.findMany({
      where: { tenantId },
      orderBy: { createdAt: 'desc' },
    });
    return { success: true, count: roles.length, data: roles };
  }

  @Post()
  @RequirePermission('manage_team')
  async create(@Req() req: any, @Body() dto: CreateRoleDto) {
    const tenantId = req.user?.tenant_id || req.headers['x-tenant-id'];
    const role = await this.prisma.customRole.create({
      data: { tenantId, name: dto.name, permissions: dto.permissions },
    });
    return { success: true, data: role };
  }

  @Put(':id')
  @RequirePermission('manage_team')
  async update(@Req() req: any, @Param('id') id: string, @Body() dto: Partial<CreateRoleDto>) {
    const tenantId = req.user?.tenant_id || req.headers['x-tenant-id'];
    const existing = await this.prisma.customRole.findFirst({ where: { id, tenantId } });
    if (!existing) throw new NotFoundException('Custom role not found');

    const updated = await this.prisma.customRole.update({
      where: { id },
      data: {
        ...(dto.name ? { name: dto.name } : {}),
        ...(dto.permissions ? { permissions: dto.permissions } : {}),
      },
    });
    return { success: true, data: updated };
  }

  @Delete(':id')
  @RequirePermission('manage_team')
  async remove(@Req() req: any, @Param('id') id: string) {
    const tenantId = req.user?.tenant_id || req.headers['x-tenant-id'];
    const existing = await this.prisma.customRole.findFirst({ where: { id, tenantId } });
    if (!existing) throw new NotFoundException('Custom role not found');
    await this.prisma.customRole.delete({ where: { id } });
    return { success: true, message: 'Role deleted' };
  }
}
