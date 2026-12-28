import { Body, Controller, Get, Post, Query, Req } from '@nestjs/common';
import { IsOptional, IsString, IsUUID } from 'class-validator';
import { PrismaService } from '../prisma/prisma.service';

class CreateAuditLogDto {
  @IsString() action!: string;
  @IsString() entity_type!: string;
  @IsOptional() @IsUUID() entity_id?: string;
  @IsOptional() metadata?: unknown;
}

@Controller('api/audit-logs')
export class AuditLogsController {
  constructor(private readonly prisma: PrismaService) {}

  @Get()
  async findAll(@Req() req: any, @Query('entity_type') entityType?: string) {
    const tenantId = req.user?.tenant_id || req.headers['x-tenant-id'];
    const logs = await this.prisma.auditLog.findMany({
      where: { tenantId, ...(entityType ? { entityType } : {}) },
      orderBy: { createdAt: 'desc' },
      take: 100,
    });
    return { success: true, count: logs.length, data: logs };
  }

  @Post()
  async create(@Req() req: any, @Body() dto: CreateAuditLogDto) {
    const tenantId = req.user?.tenant_id || req.headers['x-tenant-id'];
    const log = await this.prisma.auditLog.create({
      data: {
        tenantId,
        actorUserId: req.user?.id ?? null,
        actorRole: req.user?.role && req.user.role !== 'CLIENT' ? req.user.role : null,
        action: dto.action,
        entityType: dto.entity_type,
        entityId: dto.entity_id ?? null,
        metadata: (dto.metadata as any) ?? null,
      },
    });
    return { success: true, data: log };
  }
}
