import { Body, Controller, Delete, Get, NotFoundException, Param, Post, Put, Query, Req } from '@nestjs/common';
import { IsEmail, IsOptional, IsString } from 'class-validator';
import { portalFields, publicFirm } from '@workspace/common';
import { Public } from '@workspace/auth';
import { PrismaService } from '../prisma/prisma.service';

class CreateLeadDto {
  @IsString() full_name!: string;
  @IsEmail() email!: string;
  @IsOptional() @IsString() phone?: string;
  @IsOptional() @IsString() source?: string;
  @IsOptional() @IsString() case_type?: string;
  @IsOptional() @IsString() status?: string;
  @IsOptional() @IsString() notes?: string;
}

@Controller('api/leads')
export class LeadsController {
  constructor(private readonly prisma: PrismaService) {}

  @Public()
  @Post()
  async create(@Req() req: any, @Body() dto: CreateLeadDto) {
    const { id: tenantId } = await publicFirm(req.headers);
    const lead = await this.prisma.lead.create({
      data: {
        tenantId,
        fullName: dto.full_name,
        email: dto.email.toLowerCase(),
        phone: dto.phone ?? null,
        source: dto.source ?? null,
        caseType: (dto.case_type as any) ?? 'NOT_SURE',
        notes: dto.notes ?? null,
      },
    });
    return { success: true, data: portalFields(lead) };
  }

  @Get()
  async findAll(@Req() req: any, @Query('status') status?: string) {
    const tenantId = req.user?.tenant_id || req.headers['x-tenant-id'];
    const leads = await this.prisma.lead.findMany({
      where: { tenantId, ...(status ? { status: status as any } : {}) },
      orderBy: { createdAt: 'desc' },
    });
    return { success: true, count: leads.length, data: leads.map(portalFields) };
  }

  @Get(':id')
  async findOne(@Req() req: any, @Param('id') id: string) {
    const tenantId = req.user?.tenant_id || req.headers['x-tenant-id'];
    const lead = await this.prisma.lead.findFirst({ where: { id, tenantId } });
    if (!lead) throw new NotFoundException('Lead not found');
    return { success: true, data: portalFields(lead) };
  }

  @Put(':id')
  async update(@Req() req: any, @Param('id') id: string, @Body() dto: Partial<CreateLeadDto>) {
    const tenantId = req.user?.tenant_id || req.headers['x-tenant-id'];
    const existing = await this.prisma.lead.findFirst({ where: { id, tenantId } });
    if (!existing) throw new NotFoundException('Lead not found');

    const updated = await this.prisma.lead.update({
      where: { id },
      data: {
        ...(dto.status ? { status: dto.status as any } : {}),
        ...(dto.notes !== undefined ? { notes: dto.notes } : {}),
      },
    });
    return { success: true, data: updated };
  }

  @Delete(':id')
  async remove(@Req() req: any, @Param('id') id: string) {
    const tenantId = req.user?.tenant_id || req.headers['x-tenant-id'];
    const existing = await this.prisma.lead.findFirst({ where: { id, tenantId } });
    if (!existing) throw new NotFoundException('Lead not found');

    await this.prisma.lead.delete({ where: { id } });
    return { success: true, message: 'Lead deleted' };
  }
}
