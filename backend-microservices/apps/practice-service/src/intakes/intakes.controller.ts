import { portalFields } from '@workspace/common';
import { InjuryCategory } from '@prisma/client/practice';
import { Param, Put, NotFoundException, Body, Controller, Get, Post, Query, Req } from '@nestjs/common';
import { IsDateString, IsEnum, IsOptional, IsString, IsUUID } from 'class-validator';
import { PrismaService } from '../prisma/prisma.service';

class InjuryDto {
  @IsEnum(InjuryCategory) injury_category!: InjuryCategory;
  @IsOptional() @IsDateString() accident_date?: string;
  @IsOptional() @IsString() location?: string;
  @IsOptional() @IsString() insurance_company?: string;
  @IsOptional() @IsString() employer_name?: string;
  @IsOptional() @IsString() medical_provider?: string;
  @IsOptional() @IsString() injury_summary?: string;
}

class UpsertIntakeDto {
  @IsOptional() @IsUUID() matter_id?: string;
  @IsOptional() @IsUUID() client_id?: string;
  @IsString() step_key!: string;
  @IsOptional() responses?: unknown;
}

@Controller('api/intakes')
export class IntakesController {
  constructor(private readonly prisma: PrismaService) {}

  private async matter(req: any, matterId: string) {
    const { tenant_id: tenantId, id, role, user_type } = req.user;
    const matter = await this.prisma.matter.findFirst({
      where: {
        id: matterId,
        tenantId,
        ...(role === 'CLIENT' || user_type === 'client' ? { clientId: id } : {}),
      },
      select: { id: true, tenantId: true },
    });
    if (!matter) throw new NotFoundException('Matter not found');
    return matter;
  }

  @Get('injury/:matterId')
  async injury(@Req() req: any, @Param('matterId') matterId: string) {
    const { tenantId } = await this.matter(req, matterId);
    const detail = await this.prisma.injuryCaseDetail.findFirst({ where: { tenantId, matterId } });
    return { success: true, data: detail ? portalFields(detail) : null };
  }

  @Post('injury/:matterId')
  async saveInjury(@Req() req: any, @Param('matterId') matterId: string, @Body() body: InjuryDto) {
    const { tenantId } = await this.matter(req, matterId);
    const data = {
      injuryCategory: body.injury_category,
      accidentDate: body.accident_date ? new Date(body.accident_date) : null,
      location: body.location,
      insuranceCompany: body.insurance_company,
      employerName: body.employer_name,
      medicalProvider: body.medical_provider,
      injurySummary: body.injury_summary,
    };
    const detail = await this.prisma.injuryCaseDetail.upsert({
      where: { matterId, tenantId },
      create: { tenantId, matterId, ...data },
      update: data,
    });
    return { success: true, data: portalFields(detail) };
  }

  @Put('injury/:matterId')
  updateInjury(@Req() req: any, @Param('matterId') matterId: string, @Body() body: InjuryDto) {
    return this.saveInjury(req, matterId, body);
  }

  @Get()
  async findAll(@Req() req: any, @Query('matter_id') matterId?: string) {
    const tenantId = req.user?.tenant_id || req.headers['x-tenant-id'];
    const rows = await this.prisma.intakeResponse.findMany({
      where: {
        tenantId,
        ...(req.user.role === 'CLIENT' ? { clientId: req.user.id } : {}),
        ...(matterId ? { matterId } : {}),
      },
      orderBy: { updatedAt: 'desc' },
    });
    return { success: true, count: rows.length, data: rows };
  }

  @Post()
  async upsert(@Req() req: any, @Body() dto: UpsertIntakeDto) {
    const tenantId = req.user?.tenant_id || req.headers['x-tenant-id'];
    if (dto.matter_id) await this.matter(req, dto.matter_id);
    const clientId = req.user.role === 'CLIENT' ? req.user.id : dto.client_id;
    const existing = await this.prisma.intakeResponse.findFirst({
      where: {
        tenantId,
        matterId: dto.matter_id ?? null,
        stepKey: dto.step_key,
        clientId: clientId ?? null,
      },
    });

    if (existing) {
      const updated = await this.prisma.intakeResponse.update({
        where: { id: existing.id },
        data: { responses: (dto.responses as any) ?? null },
      });
      return { success: true, data: updated };
    }

    const created = await this.prisma.intakeResponse.create({
      data: {
        tenantId,
        matterId: dto.matter_id ?? null,
        clientId: clientId ?? null,
        stepKey: dto.step_key,
        responses: (dto.responses as any) ?? null,
      },
    });
    return { success: true, data: created };
  }
}
