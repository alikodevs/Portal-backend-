import {
  BadRequestException,
  Body,
  ConflictException,
  Controller,
  ForbiddenException,
  Headers,
  NotFoundException,
  Post,
} from '@nestjs/common';
import { IsEmail, IsEnum, IsIn, IsObject, IsOptional, IsString, MaxLength } from 'class-validator';
import { AppointmentType, LeadCaseType, Prisma } from '@prisma/client/practice';
import { randomUUID } from 'node:crypto';
import { Public } from '@workspace/auth';
import { callService, resolveBookingClient, bookingKey, portalFields, publicFirm } from '@workspace/common';
import { PrismaService } from '../prisma/prisma.service';
import {
  checkSlot,
  consultationFee,
  futureSlot,
  meetingLink,
  publicAppointment,
  queueAppointment,
} from '../appointments/booking';

class BookingDto {
  @IsOptional() @IsString() paymentIntentId?: string;
  @IsOptional() @IsIn(['contact', 'booking']) kind?: string;
  @IsString() @MaxLength(255) name!: string;
  @IsEmail() @MaxLength(255) email!: string;
  @IsOptional() @IsString() @MaxLength(50) phone?: string;
  @IsOptional() @IsString() caseType?: string;
  @IsOptional() @IsString() message?: string;
  @IsOptional() @IsEnum(AppointmentType) appointmentType?: AppointmentType;
  @IsOptional() @IsString() applicationType?: string;
  @IsOptional() @IsString() uscisFormCode?: string;
  @IsOptional() @IsString() dateTime?: string;
  @IsOptional() @IsString() clientNote?: string;
  @IsOptional() @IsIn(['VIDEO', 'PHONE', 'IN_PERSON']) consultationType?: string;
  @IsOptional() @IsObject() bookingDetails?: Record<string, any>;
  @IsOptional() @IsString() practiceArea?: string;
}

const caseType = (value?: string) => Object.values(LeadCaseType).find((k) => k === value) || 'NOT_SURE';

@Public()
@Controller()
export class BookingController {
  constructor(private readonly prisma: PrismaService) {}

  @Post('api/intakes/public')
  async intake(@Headers() headers: Record<string, string>, @Body() input: BookingDto) {
    if (!input.kind) throw new BadRequestException('Select a request type');
    return this.reserve(headers, input, false);
  }

  // Only service-to-service calls reach these routes. They are outside /api.
  @Post('internal/bookings/reserve')
  async checkout(@Headers() headers: Record<string, string>, @Body() input: BookingDto) {
    this.authorize(headers['x-service-key']);
    return this.reserve(headers, { ...input, kind: 'booking' }, true);
  }

  private authorize(key: string) {
    if (key !== bookingKey()) throw new ForbiddenException();
  }

  private async reserve(headers: Record<string, string>, input: BookingDto, checkout: boolean) {
    if (!input.name.trim()) throw new BadRequestException('Name required');
    const { id: tenantId, branding } = await publicFirm(headers);
    const contact = {
      tenantId,
      fullName: input.name.trim(),
      email: input.email.toLowerCase(),
      phone: input.phone,
    };
    if (input.kind === 'contact') {
      const lead = await this.prisma.lead.create({
        data: {
          ...contact,
          source: 'contact_form',
          notes: input.message,
          caseType: caseType(input.caseType),
        },
      });
      return { success: true, data: { lead: portalFields(lead) } };
    }

    const dateTime = futureSlot(input.dateTime || '');
    const appointmentType = input.appointmentType || 'CONSULT';
    const applicationType = caseType(input.applicationType);
    const consultationType = input.consultationType || 'VIDEO';
    const fee = consultationFee(
      branding,
      appointmentType,
      input.practiceArea || input.bookingDetails?.practiceArea,
    );
    if (checkout && fee < 0.5) throw new BadRequestException('This fee is not eligible for Stripe checkout');
    const confirmed = fee === 0;
    const intentId = !checkout && fee > 0 ? input.paymentIntentId : undefined;
    const amountCents = Math.round(fee * 100);
    const inline = (extra: object) =>
      callService<{ invoiceId: string; paymentId: string }>(
        (process.env.BILLING_SERVICE_URL || 'http://127.0.0.1:3004') + '/internal/appointments/inline',
        {
          method: 'POST',
          headers: { 'content-type': 'application/json', 'x-service-key': bookingKey() },
          body: JSON.stringify({ tenantId, intentId, amountCents, email: contact.email, ...extra }),
        },
      );
    if (intentId) await inline({});
    const result = await this.prisma.$transaction(async (tx) => {
      if (intentId) {
        await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended(${intentId}, 0))`;
        const existing = await tx.appointment.findUnique({
          where: { bookingIntentId: intentId },
          include: { lead: true },
        });
        if (existing) {
          if (
            existing.tenantId !== tenantId ||
            existing.dateTime.getTime() !== dateTime.getTime() ||
            existing.lead?.email !== contact.email ||
            Number(existing.consultationFee) !== fee
          ) {
            throw new ConflictException('Payment already assigned to another booking');
          }
          return {
            success: true,
            data: {
              appointment: publicAppointment(existing),
              lead: portalFields(existing.lead),
              emailNotification: { queued: false },
            },
          };
        }
      }
      await checkSlot(tx, tenantId, dateTime);
      const lead = await tx.lead.create({
        data: {
          ...contact,
          caseType: applicationType,
          source: checkout ? 'website_booking_stripe' : 'website_booking',
          status: 'CONSULT_SCHEDULED',
          notes: input.clientNote,
        },
      });
      const appointment = await tx.appointment.create({
        data: {
          tenantId,
          bookingIntentId: intentId,
          leadId: lead.id,
          appointmentType,
          applicationType,
          consultationType,
          dateTime,
          referenceNumber: 'CONS-' + new Date().getUTCFullYear() + '-' + randomUUID().slice(0, 12).toUpperCase(),
          clientNote: input.clientNote,
          uscisFormCode: input.uscisFormCode,
          consultationFee: fee,
          bookingDetails: input.bookingDetails as Prisma.InputJsonObject | undefined,
          paymentStatus: confirmed ? 'PAID' : 'UNPAID',
          status: confirmed ? 'CONFIRMED' : 'REQUESTED',
          meetingLink: confirmed ? meetingLink(consultationType) : null,
        },
      });
      if (!checkout && !intentId) await queueAppointment(tx, appointment);
      return {
        success: true,
        data: {
          appointment: publicAppointment({ ...appointment, lead }),
          emailNotification: { queued: !checkout },
          lead: portalFields(lead),
        },
      };
    });
    if (!intentId) return result;
    const appointmentId = String(result.data.appointment.id);
    const { id: clientId } = await resolveBookingClient(tenantId, contact);
    const { invoiceId, paymentId } = await inline({ appointmentId, clientId });
    const confirmation = await this.settle(bookingKey(), {
      tenantId,
      appointmentId,
      clientId,
      action: 'confirm',
      invoiceId,
      paymentId,
      amountCents,
    });
    return { success: true, data: { ...result.data, ...confirmation } };
  }

  @Post('internal/bookings/prepare')
  async prepare(
    @Headers('x-service-key') key: string,
    @Body() input: { tenantId: string; appointmentId: string; amountCents: number },
  ) {
    this.authorize(key);
    const { tenantId, appointmentId: id } = input;
    if (!id || !tenantId) throw new BadRequestException('Missing reservation');
    const appointment = await this.prisma.appointment.findFirst({
      where: { id, tenantId },
      include: { lead: true },
    });
    if (!appointment || Math.round(Number(appointment.consultationFee) * 100) !== input.amountCents) {
      throw new ConflictException('Reservation or amount mismatch');
    }
    if (appointment.clientId) return { clientId: appointment.clientId };
    if (!appointment.lead) throw new ConflictException('Missing booking contact');
    const client = await resolveBookingClient(tenantId, appointment.lead);
    return { clientId: client.id };
  }

  @Post('internal/bookings/settle')
  async settle(
    @Headers('x-service-key') key: string,
    @Body()
    input: {
      tenantId: string;
      appointmentId: string;
      action: 'release' | 'confirm';
      clientId?: string;
      invoiceId?: string;
      paymentId?: string;
      amountCents?: number;
    },
  ) {
    this.authorize(key);
    const { tenantId, appointmentId: id, invoiceId, paymentId } = input;
    if (!tenantId || !id) throw new BadRequestException('Missing reservation');
    return this.prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM appointments WHERE id = ${id}::uuid AND tenant_id = ${tenantId}::uuid FOR UPDATE`;
      const appt = await tx.appointment.findFirst({ where: { id, tenantId }, include: { lead: true } });
      if (!appt) throw new NotFoundException('Reservation not found');
      if (input.action === 'release') {
        if (appt.status === 'REQUESTED' && !appt.paymentId) {
          await tx.appointment.update({ where: { id }, data: { status: 'CANCELLED' } });
        }
        return { success: true };
      }
      if (
        input.action !== 'confirm' ||
        !invoiceId ||
        !paymentId ||
        input.amountCents !== Math.round(Number(appt.consultationFee) * 100)
      ) {
        throw new BadRequestException('Payment does not match the reservation');
      }
      if (appt.paymentId === paymentId) return { appointment: publicAppointment(appt) };
      if (appt.paymentId || !['REQUESTED', 'ACCEPTED_PENDING_PAYMENT'].includes(appt.status)) {
        throw new ConflictException('Reservation is no longer payable');
      }
      const updated = await tx.appointment.update({
        where: { id },
        data: {
          invoiceId,
          paymentId,
          clientId: appt.clientId || input.clientId,
          paymentStatus: 'PAID',
          status: 'CONFIRMED',
          meetingLink: appt.meetingLink || meetingLink(appt.consultationType),
        },
      });
      await queueAppointment(tx, updated);
      return {
        appointment: publicAppointment({ ...updated, lead: appt.lead }),
        emailNotification: { queued: true },
      };
    });
  }
}
