import { portalFields } from '@workspace/common';
import { RequirePermission } from '@workspace/auth';
import {
  Body,
  Controller,
  Delete,
  Get,
  NotFoundException,
  Param,
  Patch,
  Post,
  Put,
  Query,
  Req,
} from '@nestjs/common';
import { IsBoolean, IsOptional, IsString, IsUUID } from 'class-validator';
import { PrismaService } from '../prisma/prisma.service';

class CreateTaskDto {
  @IsOptional() @IsBoolean() client_visible?: boolean;
  @IsString() title!: string;
  @IsOptional() @IsUUID() matter_id?: string;
  @IsOptional() @IsString() description?: string;
  @IsOptional() @IsString() priority?: string;
  @IsOptional() @IsString() status?: string;
  @IsOptional() @IsString() due_date?: string;
}

@Controller('api/tasks')
export class TasksController {
  constructor(private readonly prisma: PrismaService) {}

  private clientScope(user: any) {
    return user.role === 'CLIENT' || user.user_type === 'client'
      ? { clientVisible: true, matter: { clientId: user.id } }
      : {};
  }

  @Get(':id')
  async detail(@Req() req: any, @Param('id') id: string) {
    const task = await this.prisma.task.findFirst({
      where: { id, tenantId: req.user.tenant_id, ...this.clientScope(req.user) },
    });
    if (!task) throw new NotFoundException('Task not found');
    return { success: true, data: portalFields(task) };
  }

  @Get()
  async findAll(@Req() req: any, @Query('matter_id') matterId?: string, @Query('status') status?: string) {
    const tenantId = req.user?.tenant_id || req.headers['x-tenant-id'];
    const tasks = await this.prisma.task.findMany({
      where: {
        tenantId,
        ...this.clientScope(req.user),
        ...(matterId ? { matterId } : {}),
        ...(status ? { status: status as any } : {}),
      },
      orderBy: { createdAt: 'desc' },
    });
    return { success: true, count: tasks.length, data: tasks.map(portalFields) };
  }

  @Post()
  @RequirePermission('manage_tasks')
  async create(@Req() req: any, @Body() dto: CreateTaskDto) {
    const tenantId = req.user?.tenant_id || req.headers['x-tenant-id'];
    const task = await this.prisma.task.create({
      data: {
        tenantId,
        title: dto.title,
        clientVisible: dto.client_visible ?? false,
        matterId: dto.matter_id ?? null,
        description: dto.description ?? null,
        priority: (dto.priority as any) ?? 'MED',
        status: (dto.status as any) ?? 'OPEN',
        dueDate: dto.due_date ? new Date(dto.due_date) : null,
      },
    });
    return { success: true, data: portalFields(task) };
  }

  @Patch(':id/complete')
  async completeTask(@Req() req: any, @Param('id') id: string) {
    const tenantId = req.user?.tenant_id || req.headers['x-tenant-id'];
    const existing = await this.prisma.task.findFirst({ where: { id, tenantId, ...this.clientScope(req.user) } });
    if (!existing) throw new NotFoundException('Task not found');

    const updated = await this.prisma.task.update({
      where: { id },
      data: { status: existing.status === 'DONE' ? 'OPEN' : 'DONE' },
    });
    return { success: true, data: portalFields(updated) };
  }

  @Put(':id')
  @RequirePermission('manage_tasks')
  async update(@Req() req: any, @Param('id') id: string, @Body() dto: Partial<CreateTaskDto>) {
    const tenantId = req.user?.tenant_id || req.headers['x-tenant-id'];
    const existing = await this.prisma.task.findFirst({ where: { id, tenantId } });
    if (!existing) throw new NotFoundException('Task not found');

    const updated = await this.prisma.task.update({
      where: { id },
      data: {
        clientVisible: dto.client_visible,
        description: dto.description,
        dueDate: dto.due_date ? new Date(dto.due_date) : undefined,
        ...(dto.title ? { title: dto.title } : {}),
        ...(dto.status ? { status: dto.status as any } : {}),
        ...(dto.priority ? { priority: dto.priority as any } : {}),
      },
    });
    return { success: true, data: portalFields(updated) };
  }

  @Delete(':id')
  @RequirePermission('manage_tasks')
  async remove(@Req() req: any, @Param('id') id: string) {
    const tenantId = req.user?.tenant_id || req.headers['x-tenant-id'];
    const existing = await this.prisma.task.findFirst({ where: { id, tenantId } });
    if (!existing) throw new NotFoundException('Task not found');

    await this.prisma.task.delete({ where: { id } });
    return { success: true, message: 'Task deleted' };
  }
}
