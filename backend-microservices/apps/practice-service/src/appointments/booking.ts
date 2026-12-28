import { BadRequestException, ConflictException } from '@nestjs/common';
import { Appointment, Prisma } from '@prisma/client/practice';
import { randomUUID } from 'node:crypto';
import { DomainEvents } from '@workspace/contracts';
import { portalFields } from '@workspace/common';

export function futureSlot(value: string) {
  const time = new Date(value);
  if (!Number.isFinite(time.getTime()) || time.getTime() <= Date.now()) {
    throw new BadRequestException('A future appointment time is required');
  }
  return time;
}

export async function checkSlot(tx: Prisma.TransactionClient, tenantId: string, time: Date, excludeId?: string) {
  // A lock on matching rows alone cannot protect an empty slot. Serialize the
  // short availability check and write per firm, including one-second tolerance.
  await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended(${tenantId}, 0))`;
  const other = await tx.appointment.findFirst({
    where: {
      tenantId,
      ...(excludeId ? { id: { not: excludeId } } : {}),
      status: { in: ['REQUESTED', 'ACCEPTED_PENDING_PAYMENT', 'CONFIRMED', 'BOOKED', 'RESCHEDULE_PROPOSED'] },
      dateTime: { gte: new Date(+time - 1000), lte: new Date(+time + 1000) },
    },
    select: { id: true },
  });
  if (other) throw new ConflictException('That consultation time is already reserved');
}

export function consultationFee(branding: any, type: string, practice?: string) {
  const aliases: Record<string, string> = {
    CONSULT: 'INITIAL_CONSULTATION',
    DOC_REVIEW: 'DOCUMENT_REVIEW',
    FOLLOW_UP: 'CASE_FOLLOWUP',
  };
  const prices = branding?.consultation_pricing;
  const fee =
    [
      practice ? prices?.by_practice?.[practice] : undefined,
      prices?.by_type?.[type],
      prices?.by_type?.[aliases[type]],
      prices?.default_fee,
      branding?.consultation_fee,
    ].find((v) => typeof v === 'number' && Number.isFinite(v)) ?? 0;
  return Math.max(0, Math.round(fee * 100) / 100);
}

export function meetingLink(mode: string) {
  return mode === 'VIDEO' ? 'https://meet.jit.si/consult-' + randomUUID() : null;
}

export function publicAppointment(appt: Appointment & { lead?: { fullName: string; email: string } | null }) {
  const {
    id,
    referenceNumber,
    consultationType,
    consultationFee,
    dateTime,
    meetingLink,
    paymentStatus,
    status,
    lead,
  } = appt;
  return portalFields({
    id,
    referenceNumber,
    consultationType,
    consultationFee,
    dateTime,
    meetingLink,
    paymentStatus,
    status,
    lead: lead ? portalFields({ fullName: lead.fullName, email: lead.email }) : null,
  });
}

export async function queueAppointment(tx: Prisma.TransactionClient, appt: Appointment, reminder = false) {
  const lead = appt.leadId
    ? await tx.lead.findFirst({
        where: { id: appt.leadId, tenantId: appt.tenantId },
        select: { email: true },
      })
    : null;
  await tx.outboxEvent.create({
    data: {
      eventType: DomainEvents.APPOINTMENT_BOOKED,
      tenantId: appt.tenantId,
      payload: {
        appointmentId: appt.id,
        clientId: appt.clientId,
        dateTime: appt.dateTime.toISOString(),
        referenceNumber: appt.referenceNumber,
        recipientEmail: lead?.email ?? null,
        meetingLink: appt.meetingLink,
        reminder,
        status: appt.status,
      },
    },
  });
}
