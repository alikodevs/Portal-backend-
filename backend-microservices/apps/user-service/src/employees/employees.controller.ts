import { RequirePermission } from '@workspace/auth';
import { portalFields } from '@workspace/common';
import { StaffRole } from '@prisma/client/user';
import { hash } from 'bcrypt';
import { smtpTransport } from '../tenants/notices.controller';
import {
  ForbiddenException,
  BadRequestException,
  ConflictException,
  Delete,
  Body,
  Controller,
  Get,
  NotFoundException,
  Param,
  Post,
  Put,
  Req,
} from '@nestjs/common';
import { IsArray, IsBoolean, IsEnum, MinLength, IsEmail, IsOptional, IsString } from 'class-validator';
import { PrismaService } from '../prisma/prisma.service';

class StaffAccessDto {
  @IsOptional() @IsString() @MinLength(8) password?: string;
  @IsOptional() @IsEnum(StaffRole) role?: StaffRole;
  @IsOptional() @IsArray() @IsString({ each: true }) permissions?: string[];
  @IsOptional() @IsBoolean() notify_email?: boolean;
}

class CreateEmployeeDto {
  @IsString() full_name!: string;
  @IsEmail() email!: string;
  @IsString() role!: string;
  @IsOptional() @IsString() phone?: string;
  @IsOptional() @IsString() department?: string;
}

@Controller('api/employees')
export class EmployeesController {
  constructor(private readonly prisma: PrismaService) {}

  @Post(':id/credentials')
  @RequirePermission('manage_team')
  async configure(@Req() req: any, @Param('id') id: string, @Body() dto: StaffAccessDto) {
    if (!dto.password) throw new BadRequestException('Password is required');
    return this.staffAccess(req, id, dto, dto.notify_email !== false);
  }

  @Post(':id/send-credentials')
  @RequirePermission('manage_team')
  async sendAccess(@Req() req: any, @Param('id') id: string, @Body() dto: StaffAccessDto) {
    return this.staffAccess(req, id, dto, true);
  }

  private async staffAccess(req: any, id: string, dto: StaffAccessDto, notify: boolean) {
    const tenantId = req.user.tenant_id;
    const employee = await this.prisma.employee.findFirst({ where: { tenantId, id }, include: { tenant: true } });
    if (!employee) throw new NotFoundException('Employee not found');
    if (employee.status !== 'ACTIVE') throw new ConflictException('Employee is not active');
    const email = employee.email.toLowerCase();
    const previous = await this.prisma.profile.findFirst({
      where: { tenantId, OR: [{ employeeId: id }, { email }] },
    });
    if (previous && previous.employeeId !== id)
      throw new ConflictException('Email already assigned to another account');
    if (!previous && !dto.password)
      throw new BadRequestException('Configure staff access before sending instructions');
    const role = dto.role || previous?.role || (employee.role === 'ADMIN' ? 'FIRM_ADMIN' : employee.role);
    if ([role, previous?.role].includes('SUPER_ADMIN') && req.user.role !== 'SUPER_ADMIN')
      throw new ForbiddenException();
    if ([role, previous?.role].includes('FIRM_ADMIN') && !['FIRM_ADMIN', 'SUPER_ADMIN'].includes(req.user.role))
      throw new ForbiddenException();
    if (dto.password) {
      const data = {
        tenantId,
        email,
        employeeId: id,
        fullName: employee.fullName,
        role,
        permissions: dto.permissions ?? previous?.permissions ?? employee.permissions ?? [],
        passwordHash: await hash(dto.password, 10),
      };
      if (previous) await this.prisma.profile.update({ where: { id: previous.id }, data });
      else await this.prisma.profile.create({ data });
    }
    let sent = false;
    if (notify) {
      const smtp = (employee.tenant.branding as any)?.smtp || {};
      const transport = smtpTransport(smtp);
      if (transport) {
        const origin = process.env.FRONTEND_URL || 'http://localhost:8080';
        const slug = encodeURIComponent(employee.tenant.subdomain || '');
        // Account instructions never include a reusable password.
        sent = await transport
          .sendMail({
            to: email,
            from: smtp.from_email || smtp.from || process.env.MAIL_FROM,
            subject: 'Staff portal access',
            text:
              'Sign in to ' +
              employee.tenant.name +
              ' at ' +
              origin +
              '/sign-in?tab=staff&tenant=' +
              slug +
              '\nChoose a new password at ' +
              origin +
              '/forgot-password?tenant=' +
              slug,
          })
          .then(
            () => true,
            () => false,
          );
      }
    }
    return {
      success: true,
      data: {
        has_credentials: Boolean(dto.password || previous?.passwordHash),
        portal_role: role,
        emailNotification: { requested: notify, sent },
      },
      message: sent ? 'Sign-in instructions sent' : notify ? 'Email delivery unavailable' : 'Access updated',
    };
  }

  @Get(':id')
  @RequirePermission('manage_team')
  async detail(@Req() req: any, @Param('id') id: string) {
    const employee = await this.prisma.employee.findFirst({ where: { id, tenantId: req.user.tenant_id } });
    if (!employee) throw new NotFoundException('Employee not found');
    return { success: true, data: portalFields(employee) };
  }

  @Delete(':id')
  @RequirePermission('manage_team')
  async remove(@Req() req: any, @Param('id') id: string) {
    const tenantId = req.user.tenant_id;
    await this.prisma.$transaction(async (tx) => {
      const result = await tx.employee.deleteMany({ where: { id, tenantId } });
      if (!result.count) throw new NotFoundException('Employee not found');
      await tx.profile.deleteMany({ where: { tenantId, employeeId: id } });
    });
    return { success: true };
  }

  @Get()
  async findAll(@Req() req: any) {
    const tenantId = req.user?.tenant_id || req.headers['x-tenant-id'];
    const employees = await this.prisma.employee.findMany({
      where: { tenantId },
      orderBy: { createdAt: 'desc' },
    });
    const profiles = await this.prisma.profile.findMany({
      where: { tenantId, employeeId: { in: employees.map((e) => e.id) } },
      select: { employeeId: true, id: true, role: true, passwordHash: true },
    });
    const accounts = new Map(profiles.map((row) => [row.employeeId, row]));
    return {
      success: true,
      count: employees.length,
      data: employees.map((employee) => {
        const profile = accounts.get(employee.id);
        return {
          ...portalFields(employee),
          user_id: profile?.id,
          portal_role: profile?.role,
          has_credentials: Boolean(profile?.passwordHash),
        };
      }),
    };
  }

  @Post()
  @RequirePermission('manage_team')
  async create(@Req() req: any, @Body() dto: CreateEmployeeDto) {
    const tenantId = req.user?.tenant_id || req.headers['x-tenant-id'];
    const employee = await this.prisma.employee.create({
      data: {
        tenantId,
        fullName: dto.full_name,
        email: dto.email.toLowerCase(),
        role: dto.role as any,
        phone: dto.phone ?? null,
        department: dto.department ?? null,
      },
    });
    return { success: true, data: employee };
  }

  @Put(':id')
  @RequirePermission('manage_team')
  async update(
    @Req() req: any,
    @Param('id') id: string,
    @Body() dto: Partial<CreateEmployeeDto> & { status?: string },
  ) {
    const tenantId = req.user?.tenant_id || req.headers['x-tenant-id'];
    const existing = await this.prisma.employee.findFirst({ where: { id, tenantId } });
    if (!existing) throw new NotFoundException('Employee not found');

    const updated = await this.prisma.employee.update({
      where: { id },
      data: {
        ...(dto.full_name ? { fullName: dto.full_name } : {}),
        ...(dto.role ? { role: dto.role as any } : {}),
        ...(dto.phone !== undefined ? { phone: dto.phone } : {}),
        ...(dto.department !== undefined ? { department: dto.department } : {}),
        ...(dto.status ? { status: dto.status } : {}),
      },
    });
    return { success: true, data: portalFields(updated) };
  }
}
