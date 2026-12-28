import { portalFields } from '@workspace/common';
import { isUUID, IsDateString, IsString, IsOptional } from 'class-validator';
import { Query, Body, Controller, Delete, Get, NotFoundException, Param, Patch, Post, Req } from '@nestjs/common';
import { Public, RequirePermission } from '@workspace/auth';
import { PrismaService } from '../prisma/prisma.service';

class FormEdit {
  @IsOptional() @IsString() name?: string;
  @IsOptional() @IsString() fee?: string;
  @IsOptional() @IsString() edition_date?: string;
  @IsOptional() @IsDateString() last_checked_at?: string;
  @IsOptional() @IsString() description?: string;
  @IsOptional() @IsString() instructions_url?: string;
  @IsOptional() @IsString() pdf_url?: string;
}

@Controller('api')
export class PracticesController {
  constructor(private readonly prisma: PrismaService) {}

  @Get('practices')
  async getPractices(@Req() req: any) {
    return this.getConfiguration(req);
  }

  @Get('practices/configuration')
  async getConfiguration(@Req() req: any) {
    const tenantId = req.user?.tenant_id || req.headers['x-tenant-id'];
    const areas = await this.prisma.practiceArea.findMany({
      where: { tenantId },
      include: { matterTypes: { include: { stages: { orderBy: { sortOrder: 'asc' } } } } },
    });
    return { success: true, count: areas.length, data: areas };
  }

  @Patch('practices/areas/:id')
  @RequirePermission('manage_practice_settings')
  async updateArea(@Req() req: any, @Param('id') id: string, @Body() body: { enabled?: boolean; name?: string }) {
    const tenantId = req.user?.tenant_id || req.headers['x-tenant-id'];
    const existing = await this.prisma.practiceArea.findFirst({ where: { id, tenantId } });
    if (!existing) throw new NotFoundException('Practice area not found');

    const updated = await this.prisma.practiceArea.update({
      where: { id },
      data: {
        ...(body.enabled !== undefined ? { enabled: body.enabled } : {}),
        ...(body.name ? { name: body.name } : {}),
      },
    });
    return { success: true, data: updated };
  }

  @Post('practices/matter-types')
  @RequirePermission('manage_practice_settings')
  async createMatterType(
    @Req() req: any,
    @Body() body: { practice_area_id: string; key: string; name: string; number_prefix?: string },
  ) {
    const tenantId = req.user?.tenant_id || req.headers['x-tenant-id'];
    const created = await this.prisma.matterType.create({
      data: {
        tenantId,
        practiceAreaId: body.practice_area_id,
        key: body.key,
        name: body.name,
        numberPrefix: body.number_prefix || 'MAT',
      },
    });
    return { success: true, data: created };
  }

  @Patch('practices/matter-types/:id')
  @RequirePermission('manage_practice_settings')
  async updateMatterType(
    @Req() req: any,
    @Param('id') id: string,
    @Body() body: { name?: string; enabled?: boolean },
  ) {
    const tenantId = req.user?.tenant_id || req.headers['x-tenant-id'];
    const existing = await this.prisma.matterType.findFirst({ where: { id, tenantId } });
    if (!existing) throw new NotFoundException('Matter type not found');

    const updated = await this.prisma.matterType.update({
      where: { id },
      data: {
        ...(body.name ? { name: body.name } : {}),
        ...(body.enabled !== undefined ? { enabled: body.enabled } : {}),
      },
    });
    return { success: true, data: updated };
  }

  @Post('practices/stages')
  @RequirePermission('manage_practice_settings')
  async createStage(
    @Req() req: any,
    @Body()
    body: {
      matter_type_id: string;
      key: string;
      name: string;
      client_name: string;
      sort_order?: number;
      sla_days?: number;
    },
  ) {
    const tenantId = req.user?.tenant_id || req.headers['x-tenant-id'];
    const created = await this.prisma.stageTemplate.create({
      data: {
        tenantId,
        matterTypeId: body.matter_type_id,
        key: body.key,
        name: body.name,
        clientName: body.client_name,
        sortOrder: body.sort_order ?? 0,
        slaDays: body.sla_days ?? null,
      },
    });
    return { success: true, data: created };
  }

  @Patch('practices/stages/:id')
  @RequirePermission('manage_practice_settings')
  async updateStage(
    @Req() req: any,
    @Param('id') id: string,
    @Body() body: { name?: string; client_name?: string; sort_order?: number },
  ) {
    const tenantId = req.user?.tenant_id || req.headers['x-tenant-id'];
    const existing = await this.prisma.stageTemplate.findFirst({ where: { id, tenantId } });
    if (!existing) throw new NotFoundException('Stage template not found');

    const updated = await this.prisma.stageTemplate.update({
      where: { id },
      data: {
        ...(body.name ? { name: body.name } : {}),
        ...(body.client_name ? { clientName: body.client_name } : {}),
        ...(body.sort_order !== undefined ? { sortOrder: body.sort_order } : {}),
      },
    });
    return { success: true, data: updated };
  }

  @Delete('practices/stages/:id')
  @RequirePermission('manage_practice_settings')
  async deleteStage(@Req() req: any, @Param('id') id: string) {
    const tenantId = req.user?.tenant_id || req.headers['x-tenant-id'];
    const existing = await this.prisma.stageTemplate.findFirst({ where: { id, tenantId } });
    if (!existing) throw new NotFoundException('Stage template not found');
    await this.prisma.stageTemplate.delete({ where: { id } });
    return { success: true, message: 'Stage deleted' };
  }

  @Public()
  @Get('uscis-forms')
  async getUscisForms(@Query('case_type') type?: string) {
    const forms = await this.prisma.uSCISForm.findMany({
      where: type ? { relatedCaseTypes: { array_contains: [type] } } : undefined,
      orderBy: { code: 'asc' },
    });
    return { success: true, count: forms.length, data: forms.map(portalFields) };
  }

  @Public()
  @Get('uscis-forms/:code')
  async getUscisFormByCode(@Param('code') code: string) {
    const form = await this.prisma.uSCISForm.findUnique({ where: { code: code.toUpperCase() } });
    if (!form) throw new NotFoundException('USCIS form not found');
    return { success: true, data: portalFields(form) };
  }
  @Patch('uscis-forms/:idOrCode')
  @RequirePermission('manage_practice_settings')
  async updateForm(@Param('idOrCode') key: string, @Body() dto: FormEdit) {
    const where = isUUID(key) ? { id: key } : { code: key.toUpperCase() };
    const form = await this.prisma.uSCISForm.findUnique({ where });
    if (!form) throw new NotFoundException('USCIS form not found');
    const updated = await this.prisma.uSCISForm.update({
      where,
      data: {
        name: dto.name,
        fee: dto.fee,
        editionDate: dto.edition_date,
        description: dto.description,
        lastCheckedAt: dto.last_checked_at ? new Date(dto.last_checked_at) : undefined,
        instructionsUrl: dto.instructions_url,
        pdfUrl: dto.pdf_url,
      },
    });
    return { success: true, data: portalFields(updated) };
  }
}
