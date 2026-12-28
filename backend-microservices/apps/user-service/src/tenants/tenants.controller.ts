import {
  ConflictException,
  ForbiddenException,
  Delete,
  BadRequestException,
  Body,
  Controller,
  Get,
  NotFoundException,
  Param,
  Post,
  Put,
  Req,
} from '@nestjs/common';
import { IsOptional, IsString } from 'class-validator';
import * as nodemailer from 'nodemailer';
import { portalFields } from '@workspace/common';
import { Matches, IsEmail, isUUID } from 'class-validator';
import { Public, RequirePermission } from '@workspace/auth';
import { EventBusService } from '@workspace/event-bus';
import { DomainEvents } from '@workspace/contracts';
import { PrismaService } from '../prisma/prisma.service';

class ProvisionDto {
  @IsString() name!: string;
  @Matches(/^[a-z0-9][a-z0-9_-]{1,62}$/i) slug!: string;
  @IsEmail() adminEmail!: string;
  @IsOptional() @IsString() adminName?: string;
  @IsOptional() @IsEmail() email?: string;
  @IsOptional() @IsString() phone?: string;
  @IsOptional() @IsString() address?: string;
  @IsOptional() @IsString() primaryColor?: string;
  @IsOptional() @IsString() secondaryColor?: string;
  @IsOptional() @IsString() tagline?: string;
}

class CreateTenantDto {
  @IsString() name!: string;
  @IsOptional() @IsString() subdomain?: string;
  @IsOptional() @IsString() contact_email?: string;
  @IsOptional() @IsString() time_zone?: string;
}

@Controller('api/tenants')
export class TenantsController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly eventBus: EventBusService,
  ) {}

  private present(tenant: any) {
    const { smtp, ...branding } = tenant.branding || {};
    return portalFields({ ...tenant, branding });
  }

  @Public()
  @Get('current')
  async getCurrent(@Req() req: any) {
    const subdomain = String(req.headers['x-tenant-slug'] || '')
      .trim()
      .toLowerCase();
    const id = req.headers['x-tenant-id'];
    if (!subdomain && !id) throw new BadRequestException('Select a firm workspace');
    if (id && !isUUID(id)) throw new BadRequestException('Invalid firm ID');
    const tenant = await this.prisma.tenant.findFirst({
      where: { ...(subdomain ? { subdomain } : {}), ...(id ? { id } : {}) },
    });
    if (!tenant) throw new NotFoundException('Current tenant not found');
    return { success: true, data: this.present(tenant) };
  }

  @Put('current')
  @RequirePermission('manage_settings')
  async updateCurrent(@Req() req: any, @Body() body: Record<string, any>) {
    const tenantId = req.user?.tenant_id || req.headers['x-tenant-id'];
    const current = await this.prisma.tenant.findUniqueOrThrow({ where: { id: tenantId } });
    const branding = { ...((current.branding as Record<string, unknown>) || {}) };
    if (body.branding && typeof body.branding === 'object') {
      const { smtp, status, planKey, ...publicSettings } = body.branding;
      Object.assign(branding, publicSettings);
    }
    const updated = await this.prisma.tenant.update({
      where: { id: tenantId },
      data: {
        ...(body.branding ? { branding: branding as any } : {}),
        ...(body.logo_url !== undefined ? { logoUrl: body.logo_url } : {}),
        ...(body.enabled_modules !== undefined ? { enabledModules: body.enabled_modules } : {}),
        ...(body.name ? { name: body.name } : {}),
        ...(body.tagline !== undefined ? { tagline: body.tagline } : {}),
        ...(body.primary_color ? { primaryColor: body.primary_color } : {}),
        ...(body.secondary_color ? { secondaryColor: body.secondary_color } : {}),
        ...(body.contact_email !== undefined ? { contactEmail: body.contact_email } : {}),
        ...(body.phone !== undefined ? { phone: body.phone } : {}),
        ...(body.address !== undefined ? { address: body.address } : {}),
        ...(body.time_zone ? { timeZone: body.time_zone } : {}),
      },
    });
    return { success: true, data: this.present(updated) };
  }

  private smtpView(smtp: any) {
    if (!smtp) return null;
    const { pass, ...settings } = smtp;
    return { ...settings, has_password: Boolean(pass) };
  }

  @Post('provision')
  @RequirePermission('manage_settings')
  async provision(@Req() req: any, @Body() dto: ProvisionDto) {
    if (!['SUPER_ADMIN', 'PLATFORM_ADMIN'].includes(req.user.role)) throw new ForbiddenException();
    const subdomain = dto.slug.toLowerCase();
    const adminEmail = dto.adminEmail.toLowerCase();
    if (await this.prisma.tenant.findUnique({ where: { subdomain } }))
      throw new ConflictException('Firm already exists');
    const tenant = await this.prisma.$transaction(async (tx) => {
      const row = await tx.tenant.create({
        data: {
          subdomain,
          name: dto.name,
          contactEmail: dto.email || adminEmail,
          tagline: dto.tagline,
          primaryColor: dto.primaryColor,
          secondaryColor: dto.secondaryColor,
          phone: dto.phone,
          address: dto.address,
          profiles: { create: { email: adminEmail, fullName: dto.adminName, role: 'FIRM_ADMIN' } },
        },
      });
      await tx.outboxEvent.create({
        data: {
          tenantId: row.id,
          eventType: DomainEvents.TENANT_PROVISIONED,
          payload: { tenantId: row.id, subdomain, name: dto.name },
        },
      });
      return row;
    });
    return { success: true, tenantId: tenant.id, subdomain, adminEmail };
  }

  @Delete(':id')
  @RequirePermission('manage_settings')
  async remove(@Req() req: any, @Param('id') id: string) {
    if (!['SUPER_ADMIN', 'PLATFORM_ADMIN'].includes(req.user.role)) throw new ForbiddenException();
    const result = await this.prisma.tenant.deleteMany({
      where: {
        id,
        clients: { none: {} },
        profiles: { none: {} },
        employees: { none: {} },
        customRoles: { none: {} },
      },
    });
    if (!result.count) throw new ConflictException('Only empty firm records can be deleted');
    return { success: true };
  }

  @Get('smtp')
  @RequirePermission('manage_settings')
  async getSmtp(@Req() req: any) {
    const tenantId = req.user?.tenant_id || req.headers['x-tenant-id'];
    const tenant = await this.prisma.tenant.findUnique({ where: { id: tenantId } });
    const branding = (tenant?.branding as Record<string, any>) || {};
    return { success: true, data: this.smtpView(branding.smtp) };
  }

  @Put('smtp')
  @RequirePermission('manage_settings')
  async updateSmtp(@Req() req: any, @Body() smtpConfig: Record<string, any>) {
    const tenantId = req.user?.tenant_id || req.headers['x-tenant-id'];
    const tenant = await this.prisma.tenant.findUnique({ where: { id: tenantId } });
    if (!tenant) throw new NotFoundException('Tenant not found');

    const branding = (tenant.branding as Record<string, any>) || {};
    const previous = branding.smtp || {};
    const { pass, clear_password, reset_to_env, ...settings } = smtpConfig;
    if (reset_to_env) delete branding.smtp;
    else
      branding.smtp = {
        ...previous,
        ...settings,
        pass: clear_password ? '' : pass && pass !== '********' ? pass : previous.pass || '',
      };
    const updated = await this.prisma.tenant.update({
      where: { id: tenantId },
      data: { branding },
    });
    return { success: true, data: this.smtpView((updated.branding as any)?.smtp) };
  }

  @Post('smtp/test')
  @RequirePermission('manage_settings')
  async testSmtp(@Req() req: any, @Body() body: { to?: string }) {
    const tenantId = req.user?.tenant_id || req.headers['x-tenant-id'];
    const tenant = await this.prisma.tenant.findUnique({ where: { id: tenantId } });
    const smtp = (tenant?.branding as Record<string, any>)?.smtp || {};

    const host = smtp.host || process.env.SMTP_HOST;
    if (!host) throw new BadRequestException('SMTP host is not configured');

    const transporter = nodemailer.createTransport({
      host,
      port: Number(smtp.port || process.env.SMTP_PORT || 465),
      secure: smtp.secure !== undefined ? Boolean(smtp.secure) : process.env.SMTP_SECURE === 'true',
      auth:
        smtp.user || process.env.SMTP_USER
          ? { user: smtp.user || process.env.SMTP_USER, pass: smtp.pass || process.env.SMTP_PASS }
          : undefined,
    });

    await transporter.verify();
    if (body?.to) {
      await transporter.sendMail({
        from: smtp.from || process.env.MAIL_FROM || 'noreply@serawitlaw.com',
        to: body.to,
        subject: 'SerawitLaw SMTP Test',
        text: 'Your tenant SMTP configuration is working.',
      });
    }

    return { success: true, message: 'SMTP connection verified' };
  }

  @Get()
  @RequirePermission('manage_settings')
  async findAll() {
    const tenants = await this.prisma.tenant.findMany({ orderBy: { createdAt: 'desc' } });
    return { success: true, count: tenants.length, data: tenants.map((t) => this.present(t)) };
  }

  @Get(':id')
  @RequirePermission('manage_settings')
  async findOne(@Param('id') id: string) {
    const tenant = await this.prisma.tenant.findUnique({ where: { id } });
    if (!tenant) throw new NotFoundException('Tenant not found');
    return { success: true, data: this.present(tenant) };
  }

  @Post()
  @RequirePermission('manage_settings')
  async create(@Body() dto: CreateTenantDto) {
    const tenant = await this.prisma.tenant.create({
      data: {
        name: dto.name,
        subdomain: dto.subdomain?.toLowerCase() ?? null,
        contactEmail: dto.contact_email ?? null,
        timeZone: dto.time_zone ?? 'America/New_York',
      },
    });
    await this.eventBus.publish(DomainEvents.TENANT_PROVISIONED, tenant.id, {
      tenantId: tenant.id,
      name: tenant.name,
      subdomain: tenant.subdomain,
    });
    return { success: true, data: tenant };
  }

  @Put(':id')
  @RequirePermission('manage_settings')
  async update(@Param('id') id: string, @Body() dto: Partial<CreateTenantDto>) {
    const existing = await this.prisma.tenant.findUnique({ where: { id } });
    if (!existing) throw new NotFoundException('Tenant not found');

    const updated = await this.prisma.tenant.update({
      where: { id },
      data: {
        ...(dto.name ? { name: dto.name } : {}),
        ...(dto.contact_email !== undefined ? { contactEmail: dto.contact_email } : {}),
        ...(dto.time_zone ? { timeZone: dto.time_zone } : {}),
      },
    });
    return { success: true, data: this.present(updated) };
  }
}
