import { randomUUID } from 'node:crypto';
import { portalFields } from '@workspace/common';
import { RequirePermission } from '@workspace/auth';
import {
  ForbiddenException,
  Body,
  Controller,
  Delete,
  Get,
  NotFoundException,
  Param,
  Post,
  Put,
  Query,
  Req,
} from '@nestjs/common';
import { IsOptional, IsString, IsUUID } from 'class-validator';
import { PrismaService } from '../prisma/prisma.service';
import { EventBusService } from '@workspace/event-bus';
import { DomainEvents } from '@workspace/contracts';

class CreateMatterDto {
  @IsString() title!: string;
  @IsOptional() @IsString() practice_key?: string;
  @IsOptional() @IsString() fee_model?: string;
  @IsOptional() total_fee?: number;
  @IsString() case_type!: string;
  @IsOptional() @IsUUID() client_id?: string;
  @IsOptional() @IsUUID() matter_type_id?: string;
  @IsOptional() @IsString() stage?: string;
  @IsOptional() @IsString() current_stage_key?: string;
  @IsOptional() @IsString() filing_number?: string;
  @IsOptional() metadata?: unknown;
}

@Controller('api/matters')
export class MattersController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly eventBus: EventBusService,
  ) {}

  private isClient(user: any): boolean {
    return user?.role === 'CLIENT' || user?.user_type === 'client';
  }

  @Get()
  async findAll(
    @Req() req: any,
    @Query('stage') stage?: string,
    @Query('case_type') caseType?: string,
    @Query('client_id') clientId?: string,
  ) {
    const tenantId = req.user?.tenant_id || req.headers['x-tenant-id'];
    const where: any = { tenantId };
    if (stage) where.stage = stage;
    if (caseType) where.caseType = caseType;
    if (clientId) where.clientId = clientId;
    if (this.isClient(req.user)) where.clientId = req.user.id;

    const matters = await this.prisma.matter.findMany({
      where,
      include: { matterType: { include: { practiceArea: true } }, assignments: true },
      orderBy: { createdAt: 'desc' },
    });
    return { success: true, count: matters.length, data: matters.map(portalFields) };
  }

  @Post('assignments')
  @RequirePermission('manage_matters')
  async createAssignment(
    @Req() req: any,
    @Body() body: { matter_id: string; employee_id: string; assignment_role: string },
  ) {
    const tenantId = req.user?.tenant_id || req.headers['x-tenant-id'];
    const assignment = await this.prisma.caseAssignment.create({
      data: {
        tenantId,
        matterId: body.matter_id,
        employeeId: body.employee_id,
        assignmentRole: body.assignment_role,
        assignedBy: req.user?.id ?? null,
      },
    });
    return { success: true, data: assignment };
  }

  @Delete('assignments/:id')
  @RequirePermission('manage_matters')
  async deleteAssignment(@Req() req: any, @Param('id') id: string) {
    const tenantId = req.user?.tenant_id || req.headers['x-tenant-id'];
    const existing = await this.prisma.caseAssignment.findFirst({ where: { id, tenantId } });
    if (!existing) throw new NotFoundException('Case assignment not found');
    await this.prisma.caseAssignment.delete({ where: { id } });
    return { success: true, message: 'Case assignment removed' };
  }

  @Get(':id')
  async findOne(@Req() req: any, @Param('id') id: string) {
    const tenantId = req.user?.tenant_id || req.headers['x-tenant-id'];
    const matter = await this.prisma.matter.findFirst({
      where: { id, tenantId, ...(this.isClient(req.user) ? { clientId: req.user.id } : {}) },
      include: {
        matterType: { include: { practiceArea: true, stages: true } },
        assignments: true,
        tasks: true,
        documents: true,
        appointments: true,
        injuryDetails: true,
      },
    });
    if (!matter) throw new NotFoundException('Matter not found');
    return { success: true, data: portalFields(matter) };
  }

  @Post()
  @RequirePermission('manage_matters')
  async create(@Req() req: any, @Body() dto: CreateMatterDto) {
    const tenantId = req.user?.tenant_id || req.headers['x-tenant-id'];
    const matter = await this.prisma.$transaction(async (tx) => {
      if (dto.matter_type_id) {
        const type = await tx.matterType.findFirst({
          where: { id: dto.matter_type_id, tenantId },
          include: { practiceArea: true },
        });
        if (!type) throw new NotFoundException('Matter type not found');
        if (!type.enabled || !type.practiceArea.enabled)
          throw new ForbiddenException('Practice area or matter type disabled');
      } else {
        const category: Record<string, string> = {
          DIVORCE: 'family',
          ADOPTION: 'family',
          CHILD_SUPPORT: 'family',
          CHILD_CUSTODY: 'family',
          FAMILY_LAW: 'family',
          BUSINESS_CORPORATE: 'business',
          CRIMINAL_DEFENSE: 'criminal',
          EMPLOYMENT_LAW: 'employment',
        };
        const key = dto.practice_key || category[dto.case_type] || dto.case_type.toLowerCase();
        const area = await tx.practiceArea.findFirst({ where: { tenantId, key } });
        if (area && !area.enabled) throw new ForbiddenException('Practice area disabled');
      }
      const created = await tx.matter.create({
        data: {
          tenantId,
          title: dto.title,
          referenceNumber: 'MAT-' + randomUUID().slice(0, 12).toUpperCase(),
          feeModel: dto.fee_model,
          totalFee: dto.total_fee,
          caseType: dto.case_type,
          clientId: dto.client_id ?? null,
          matterTypeId: dto.matter_type_id ?? null,
          stage: dto.stage ?? 'INTAKE',
          currentStageKey: dto.current_stage_key ?? null,
          filingNumber: dto.filing_number ?? null,
          metadata: (dto.metadata as any) ?? null,
        },
      });
      await tx.outboxEvent.create({
        data: {
          eventType: DomainEvents.MATTER_CREATED,
          tenantId,
          payload: { matterId: created.id, clientId: created.clientId, title: created.title },
        },
      });
      return created;
    });

    return { success: true, data: portalFields(matter) };
  }

  @Put(':id')
  @RequirePermission('manage_matters')
  async update(@Req() req: any, @Param('id') id: string, @Body() dto: Partial<CreateMatterDto>) {
    const tenantId = req.user?.tenant_id || req.headers['x-tenant-id'];
    const existing = await this.prisma.matter.findFirst({ where: { id, tenantId } });
    if (!existing) throw new NotFoundException('Matter not found');

    const updated = await this.prisma.matter.update({
      where: { id },
      data: {
        ...(dto.title ? { title: dto.title } : {}),
        ...(dto.stage ? { stage: dto.stage } : {}),
        ...(dto.current_stage_key !== undefined ? { currentStageKey: dto.current_stage_key } : {}),
        ...(dto.filing_number !== undefined ? { filingNumber: dto.filing_number } : {}),
      },
    });

    if (dto.stage && dto.stage !== existing.stage) {
      await this.eventBus.publish(DomainEvents.MATTER_STAGE_CHANGED, tenantId, {
        matterId: updated.id,
        clientId: updated.clientId,
        previousStage: existing.stage,
        newStage: updated.stage,
      });
    }
    return { success: true, data: updated };
  }

  @Delete(':id')
  @RequirePermission('manage_matters')
  async remove(@Req() req: any, @Param('id') id: string) {
    const tenantId = req.user?.tenant_id || req.headers['x-tenant-id'];
    const existing = await this.prisma.matter.findFirst({ where: { id, tenantId } });
    if (!existing) throw new NotFoundException('Matter not found');

    await this.prisma.matter.delete({ where: { id } });
    return { success: true, message: 'Matter deleted' };
  }
}
