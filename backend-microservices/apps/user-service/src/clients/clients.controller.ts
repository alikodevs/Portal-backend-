import { Public, RequirePermission } from '@workspace/auth';
import { bookingKey, portalFields } from '@workspace/common';
import {
  Headers,
  ForbiddenException,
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
import { IsEmail, IsOptional, IsString } from 'class-validator';
import { PrismaService } from '../prisma/prisma.service';

export class CreateClientDto {
  @IsEmail() email!: string;
  @IsString() full_name!: string;
  @IsOptional() @IsString() phone?: string;
  @IsOptional() @IsString() address?: string;
}

@Controller('api/clients')
export class ClientsController {
  constructor(private readonly prisma: PrismaService) {}

  @Delete(':id')
  @RequirePermission('manage_clients')
  async remove(@Req() req: any, @Param('id') id: string) {
    const result = await this.prisma.client.deleteMany({ where: { tenantId: req.user.tenant_id, id } });
    if (!result.count) throw new NotFoundException('Client not found');
    return { success: true };
  }

  @Get()
  async findAll(@Req() req: any) {
    const tenantId = req.user?.tenant_id || req.headers['x-tenant-id'];
    const clients = await this.prisma.client.findMany({
      where: { tenantId, ...(req.user.role === 'CLIENT' ? { id: req.user.id } : {}) },
      orderBy: { createdAt: 'desc' },
    });
    return { success: true, count: clients.length, data: clients.map(portalFields) };
  }

  @Get(':id')
  async findOne(@Req() req: any, @Param('id') id: string) {
    const tenantId = req.user?.tenant_id || req.headers['x-tenant-id'];
    const client = await this.prisma.client.findFirst({
      where: { id, tenantId, ...(req.user.role === 'CLIENT' ? { AND: { id: req.user.id } } : {}) },
    });
    if (!client) throw new NotFoundException('Client not found');
    return { success: true, data: portalFields(client) };
  }

  @Post()
  @RequirePermission('manage_clients')
  async create(@Req() req: any, @Body() dto: CreateClientDto) {
    const tenantId = req.user?.tenant_id || req.headers['x-tenant-id'];
    const created = await this.prisma.client.create({
      data: {
        tenantId,
        email: dto.email.toLowerCase(),
        fullName: dto.full_name,
        phone: dto.phone ?? null,
        address: dto.address ?? null,
      },
    });
    return { success: true, data: portalFields(created) };
  }

  @Put(':id')
  async update(@Req() req: any, @Param('id') id: string, @Body() dto: Partial<CreateClientDto>) {
    const tenantId = req.user?.tenant_id || req.headers['x-tenant-id'];
    const existing = await this.prisma.client.findFirst({
      where: { id, tenantId, ...(req.user.role === 'CLIENT' ? { AND: { id: req.user.id } } : {}) },
    });
    if (!existing) throw new NotFoundException('Client not found');

    const updated = await this.prisma.client.update({
      where: { id },
      data: {
        ...(dto.full_name ? { fullName: dto.full_name } : {}),
        ...(dto.phone !== undefined ? { phone: dto.phone } : {}),
        ...(dto.address !== undefined ? { address: dto.address } : {}),
      },
    });
    return { success: true, data: portalFields(updated) };
  }
}

@Public()
@Controller('internal/clients')
export class BookingClientsController {
  constructor(private readonly prisma: PrismaService) {}

  @Post('resolve')
  async resolve(
    @Headers('x-service-key') key: string,
    @Headers('x-tenant-id') tenantId: string,
    @Body() dto: CreateClientDto,
  ) {
    if (key !== bookingKey() || !tenantId) throw new ForbiddenException();
    const email = dto.email.trim().toLowerCase();
    return this.prisma.$transaction(async (tx) => {
      const lock = tenantId + ':' + email;
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended(${lock},0))`;
      const select = { id: true, fullName: true };
      const client = await tx.client.findFirst({ where: { tenantId, email }, select });
      return (
        client ||
        tx.client.create({ data: { tenantId, email, fullName: dto.full_name, phone: dto.phone }, select })
      );
    });
  }
}
