import {
  ConflictException,
  ForbiddenException,
  BadRequestException,
  Delete,
  Body,
  Controller,
  Get,
  NotFoundException,
  Param,
  Patch,
  Post,
  Put,
  Query,
  Req,
} from '@nestjs/common';
import { resolveBookingClient, bookingKey, callService, portalFields } from '@workspace/common';
import { Appointment, AppointmentStatus } from '@prisma/client/practice';
import { checkSlot, futureSlot, meetingLink, queueAppointment } from './booking';
import { IsIn, IsNumber, Min, IsOptional, IsString, IsUUID } from 'class-validator';
import { RequirePermission } from '@workspace/auth';
import { DomainEvents } from '@workspace/contracts';
import { PrismaService } from '../prisma/prisma.service';

class CreateAppointmentDto {
  @IsOptional() @IsUUID() client_id?: string;
  @IsOptional() @IsUUID() matter_id?: string;
  @IsOptional() @IsUUID() lead_id?: string;
  @IsString() application_type!: string;
  @IsString() appointment_type!: string;
  @IsString() date_time!: string;
  @IsOptional() @IsIn(['PHONE', 'VIDEO', 'IN_PERSON']) consultation_type?: string;
  @IsOptional() @IsNumber({ maxDecimalPlaces: 2 }) @Min(0) consultation_fee?: number;
  @IsOptional() @IsString() client_note?: string;
  @IsOptional() @IsString() uscis_form_code?: string;
}

@Controller('api/appointments')
export class AppointmentsController {
  constructor(private readonly prisma: PrismaService) {}

  private isClient(user: any): boolean {
    return user?.role === 'CLIENT' || user?.user_type === 'client';
  }

  private async lookup(req: any, id: string) {
    const user = req.user;
    const row = await this.prisma.appointment.findFirst({
      where: { id, tenantId: user.tenant_id, ...(this.isClient(user) ? { clientId: user.id } : {}) },
      include: { lead: true },
    });
    if (!row) throw new NotFoundException('Appointment not found');
    return row;
  }

  private active(appt: Appointment) {
    if (['CANCELLED', 'NO_SHOW', 'COMPLETED'].includes(appt.status))
      throw new ConflictException('Appointment is closed');
  }

  private async billing<T>(action: 'checkout' | 'refund', appt: Appointment & { lead?: { email: string } | null }) {
    return callService<T>(
      (process.env.BILLING_SERVICE_URL || 'http://127.0.0.1:3004') + '/internal/appointments/' + action,
      {
        method: 'POST',
        headers: { 'content-type': 'application/json', 'x-service-key': bookingKey() },
        body: JSON.stringify({
          tenantId: appt.tenantId,
          appointmentId: appt.id,
          clientId: appt.clientId,
          paymentId: appt.paymentId,
          invoiceId: appt.invoiceId,
          amountCents: Math.round(Number(appt.consultationFee) * 100),
          email: appt.lead?.email,
        }),
      },
    );
  }

  @Get(':id')
  async findOne(@Req() req: any, @Param('id') id: string) {
    return { success: true, data: portalFields(await this.lookup(req, id)) };
  }

  @Delete(':id')
  @RequirePermission('manage_appointments')
  async remove(@Req() req: any, @Param('id') id: string) {
    const appt = await this.lookup(req, id);
    if (appt.paymentId || appt.invoiceId) throw new ConflictException('Cannot delete payment history');
    await this.prisma.appointment.delete({
      where: { id, tenantId: appt.tenantId, paymentId: null, invoiceId: null },
    });
    return { success: true };
  }

  @Post(':id/checkout')
  async checkout(@Req() req: any, @Param('id') id: string) {
    const appt = await this.lookup(req, id);
    if (!['REQUESTED', 'ACCEPTED_PENDING_PAYMENT'].includes(appt.status) || appt.paymentStatus === 'PAID') {
      throw new ConflictException('Appointment is not awaiting payment');
    }
    return this.billing('checkout', appt);
  }

  @Post(':id/send-meeting-email')
  @RequirePermission('manage_appointments')
  async sendMeetingEmail(@Req() req: any, @Param('id') id: string) {
    const appt = await this.lookup(req, id);
    if (!['CONFIRMED', 'BOOKED'].includes(appt.status) || (!appt.lead?.email && !appt.clientId)) {
      throw new ConflictException('A confirmed booking with a contact email is required');
    }
    await this.prisma.$transaction(async (tx) => {
      const updated = await tx.appointment.update({
        where: { id },
        data: {
          meetingLink: appt.meetingLink || meetingLink(appt.consultationType),
        },
      });
      await queueAppointment(tx, updated);
    });
    return { success: true, queued: true };
  }

  @Get()
  async findAll(@Req() req: any, @Query('status') status?: string) {
    const tenantId = req.user?.tenant_id || req.headers['x-tenant-id'];
    const where: any = { tenantId };
    if (status) where.status = status;
    const q = req.query || {};
    if (q.client_id) where.clientId = q.client_id;
    if (q.matter_id) where.matterId = q.matter_id;
    if (q.reference_number) where.referenceNumber = q.reference_number;
    if (q.date_from || q.date_to)
      where.dateTime = {
        gte: q.date_from ? new Date(q.date_from) : undefined,
        lte: q.date_to ? new Date(q.date_to) : undefined,
      };
    if (this.isClient(req.user)) where.clientId = req.user.id;

    const rows = await this.prisma.appointment.findMany({
      where,
      include: { lead: true },
      orderBy: { dateTime: 'asc' },
    });
    return {
      success: true,
      count: rows.length,
      data: rows.map((row) => portalFields({ ...row, lead: row.lead ? portalFields(row.lead) : null })),
    };
  }

  @Post()
  @RequirePermission('manage_appointments')
  async create(@Req() req: any, @Body() dto: CreateAppointmentDto) {
    const tenantId = req.user?.tenant_id || req.headers['x-tenant-id'];
    const clientId = this.isClient(req.user) ? req.user.id : (dto.client_id ?? null);
    const consultationFee = dto.consultation_fee ?? 0;

    const appt = await this.prisma.$transaction(async (tx) => {
      const dateTime = futureSlot(dto.date_time);
      await checkSlot(tx, tenantId, dateTime);
      const created = await tx.appointment.create({
        data: {
          tenantId,
          clientId,
          matterId: dto.matter_id ?? null,
          leadId: dto.lead_id ?? null,
          applicationType: dto.application_type as any,
          appointmentType: dto.appointment_type as any,
          dateTime,
          consultationType: dto.consultation_type || 'VIDEO',
          consultationFee,
          status: consultationFee > 0 ? 'ACCEPTED_PENDING_PAYMENT' : 'BOOKED',
          meetingLink: consultationFee > 0 ? null : meetingLink(dto.consultation_type || 'VIDEO'),
          clientNote: dto.client_note ?? null,
          uscisFormCode: dto.uscis_form_code ?? null,
        },
      });
      await queueAppointment(tx, created);
      return created;
    });
    return { success: true, data: portalFields(appt) };
  }

  @Put(':id')
  @RequirePermission('manage_appointments')
  async update(
    @Req() req: any,
    @Param('id') id: string,
    @Body() body: { status?: AppointmentStatus; date_time?: string },
  ) {
    const appt = await this.lookup(req, id);
    this.active(appt);
    if (body.status && !['BOOKED', 'COMPLETED', 'NO_SHOW'].includes(body.status)) {
      throw new BadRequestException('Use the appointment action for this status');
    }
    const dateTime = body.date_time ? futureSlot(body.date_time) : undefined;
    const row = await this.prisma.$transaction(async (tx) => {
      if (dateTime) await checkSlot(tx, appt.tenantId, dateTime, id);
      return tx.appointment.update({
        where: { id, status: appt.status },
        data: {
          status: body.status,
          dateTime,
          ...(dateTime ? { reminderSentAt: null } : {}),
        },
      });
    });
    return { success: true, data: portalFields(row) };
  }

  private async confirm(appt: Appointment, time: Date) {
    this.active(appt);
    const needsPayment = Number(appt.consultationFee) > 0 && appt.paymentStatus !== 'PAID';
    const row = await this.prisma.$transaction(async (tx) => {
      await checkSlot(tx, appt.tenantId, time, appt.id);
      const updated = await tx.appointment.update({
        where: { id: appt.id, status: appt.status, proposedDateTime: appt.proposedDateTime },
        data: {
          dateTime: time,
          proposedDateTime: null,
          proposedBy: null,
          reminderSentAt: null,
          status: needsPayment ? 'ACCEPTED_PENDING_PAYMENT' : 'CONFIRMED',
          meetingLink: needsPayment ? null : appt.meetingLink || meetingLink(appt.consultationType),
        },
      });
      if (!needsPayment) await queueAppointment(tx, updated);
      return updated;
    });
    return { success: true, data: portalFields(row) };
  }

  @Patch(':id/accept')
  @RequirePermission('manage_appointments')
  async accept(@Req() req: any, @Param('id') id: string) {
    const appt = await this.lookup(req, id);
    if (appt.status === 'RESCHEDULE_PROPOSED')
      throw new ConflictException('Accept the reschedule proposal separately');
    return this.confirm(appt, appt.dateTime);
  }

  @Post(':id/reschedule')
  async reschedule(
    @Req() req: any,
    @Param('id') id: string,
    @Body() body: { proposedDateTime?: string; date_time?: string; reason?: string },
  ) {
    const appt = await this.lookup(req, id);
    this.active(appt);
    const time = futureSlot(body.proposedDateTime || body.date_time || '');
    const updated = await this.prisma.$transaction(async (tx) => {
      await checkSlot(tx, appt.tenantId, time, id);
      return tx.appointment.update({
        where: { id, status: appt.status },
        data: {
          status: 'RESCHEDULE_PROPOSED',
          proposedDateTime: time,
          proposedBy: this.isClient(req.user) ? 'CLIENT' : 'STAFF',
          rescheduleCount: { increment: 1 },
          ...(body.reason ? { clientNote: [appt.clientNote, body.reason].filter(Boolean).join('\n') } : {}),
        },
      });
    });
    return { success: true, data: portalFields(updated) };
  }

  @Patch(':id/reschedule/accept')
  async acceptReschedule(@Req() req: any, @Param('id') id: string) {
    const appt = await this.lookup(req, id);
    if (appt.status !== 'RESCHEDULE_PROPOSED' || !appt.proposedDateTime)
      throw new ConflictException('No pending proposal');
    if ((appt.proposedBy === 'CLIENT') === this.isClient(req.user))
      throw new ForbiddenException('Cannot accept your own proposal');
    return this.confirm(appt, futureSlot(appt.proposedDateTime.toISOString()));
  }

  @Post(':id/no-show')
  @RequirePermission('manage_appointments')
  async reportNoShow(@Req() req: any, @Param('id') id: string) {
    const tenantId = req.user?.tenant_id || req.headers['x-tenant-id'];
    const existing = await this.prisma.appointment.findFirst({ where: { id, tenantId } });
    if (!existing) throw new NotFoundException('Appointment not found');

    const updated = await this.prisma.appointment.update({
      where: { id },
      data: { status: 'NO_SHOW' },
    });
    return { success: true, data: updated };
  }

  @Post(':id/convert-to-matter')
  @RequirePermission('manage_appointments')
  async convertToMatter(
    @Req() req: any,
    @Param('id') id: string,
    @Body() body: { title?: string; caseType?: string; retainerAmount?: number },
  ) {
    const appt = await this.lookup(req, id);
    const tenantId = appt.tenantId;
    if (appt.status === 'CANCELLED') throw new ConflictException('Cannot convert a cancelled appointment');
    const amount = Number(body.retainerAmount ?? 1500);
    if (!Number.isFinite(amount) || amount < 0) throw new BadRequestException('Invalid retainer');
    const client = appt.clientId
      ? { id: appt.clientId }
      : appt.lead
        ? await resolveBookingClient(tenantId, appt.lead)
        : null;
    if (!client) throw new BadRequestException('A client or lead is required');
    const data = await this.prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM appointments WHERE id=${id}::uuid AND tenant_id=${tenantId}::uuid FOR UPDATE`;
      const current = await tx.appointment.findFirstOrThrow({
        where: { id, tenantId },
        include: { matter: true },
      });
      if (current.status === 'CANCELLED') throw new ConflictException('Cancelled appointment');
      if (current.matter)
        return { matter: portalFields(current.matter), appointment: portalFields(current), client };
      const matter = await tx.matter.create({
        data: {
          tenantId,
          clientId: client.id,
          title: body.title || appt.applicationType + ' Matter',
          caseType: body.caseType || appt.applicationType,
          stage: 'RETAINED',
          feeModel: 'FLAT_FEE',
          totalFee: amount,
          referenceNumber: 'MAT-' + id,
        },
      });
      if (appt.leadId)
        await tx.lead.update({ where: { id: appt.leadId, tenantId }, data: { status: 'RETAINED' } });
      const appointment = await tx.appointment.update({
        where: { id },
        data: { clientId: client.id, matterId: matter.id, status: 'COMPLETED' },
      });
      await tx.outboxEvent.create({
        data: {
          tenantId,
          eventType: DomainEvents.MATTER_CREATED,
          payload: { matterId: matter.id, clientId: client.id, title: matter.title },
        },
      });
      return { client, matter: portalFields(matter), appointment: portalFields(appointment) };
    });
    return { success: true, data };
  }

  @Patch(':id/cancel')
  async cancel(@Req() req: any, @Param('id') id: string) {
    return this.cancelPost(req, id);
  }

  @Post(':id/cancel')
  async cancelPost(@Req() req: any, @Param('id') id: string) {
    const appt = await this.lookup(req, id);
    const retry = appt.status === 'CANCELLED' && appt.paymentStatus === 'REFUND_PENDING';
    if (!retry) this.active(appt);
    const eligible =
      retry ||
      (appt.paymentStatus === 'PAID' &&
        Number(appt.consultationFee) > 0 &&
        appt.dateTime.getTime() - Date.now() >= 86400000);
    // A concurrent webhook may already have completed the refund during a retry.
    let updated = retry
      ? appt
      : await this.prisma.appointment.update({
          where: { id, status: appt.status, paymentId: appt.paymentId },
          data: { status: 'CANCELLED', ...(eligible ? { paymentStatus: 'REFUND_PENDING' } : {}) },
        });
    if (eligible && appt.paymentId && appt.invoiceId) {
      const refund = await this.billing<{ status: string }>('refund', appt);
      if (refund.status === 'REFUNDED')
        updated = await this.prisma.appointment.update({ where: { id }, data: { paymentStatus: 'REFUNDED' } });
    }
    return { success: true, data: portalFields(updated), refundEligible: eligible };
  }
}
