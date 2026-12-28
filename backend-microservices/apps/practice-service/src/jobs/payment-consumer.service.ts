import { Injectable, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { AmqpConnectionManager, ChannelWrapper, connect } from 'amqp-connection-manager';
import { DomainEventEnvelope, DomainEvents } from '@workspace/contracts';
import { AppLoggerService } from '@workspace/logger';
import { PrismaService } from '../prisma/prisma.service';
import { meetingLink, queueAppointment } from '../appointments/booking';

type PaymentEvent = DomainEventEnvelope<{
  invoiceId: string;
  paymentId: string;
  invoicePaid: boolean;
  appointmentId?: string;
}>;

@Injectable()
export class PaymentConsumerService implements OnModuleInit, OnModuleDestroy {
  private connection?: AmqpConnectionManager;
  private channel?: ChannelWrapper;
  constructor(
    private readonly prisma: PrismaService,
    private readonly logger: AppLoggerService,
  ) {}

  onModuleInit() {
    this.connection = connect([process.env.RABBITMQ_URL || 'amqp://guest:guest@127.0.0.1:5672']);
    this.channel = this.connection.createChannel({
      setup: async (ch: any) => {
        const queue = 'practice-service.payments';
        await ch.assertExchange('serawitlaw.events', 'topic', { durable: true });
        await ch.assertQueue(queue, { durable: true });
        await ch.bindQueue(queue, 'serawitlaw.events', DomainEvents.PAYMENT_SUCCEEDED);
        await ch.prefetch(5);
        await ch.consume(queue, async (msg: any) => {
          if (!msg) return;
          try {
            await this.handle(JSON.parse(msg.content.toString()));
            ch.ack(msg);
          } catch (error) {
            this.logger.error('Failed to apply invoice payment', String(error), 'PaymentConsumer');
            ch.nack(msg, false, !msg.fields.redelivered);
          }
        });
      },
    });
  }

  async handle(event: PaymentEvent) {
    const { invoiceId, paymentId, invoicePaid, appointmentId } = event.payload;
    if (!invoicePaid || !event.tenantId || !invoiceId || !paymentId) return;
    // Hosted appointment checkout has a synchronous confirmation path. This
    // consumer handles ordinary invoice payments linked to appointments.
    if (appointmentId) return;
    const tenantId = event.tenantId;
    await this.prisma.$transaction(async (tx) => {
      const rows = await tx.appointment.findMany({
        where: {
          tenantId,
          invoiceId,
          paymentStatus: { not: 'PAID' },
          status: { in: ['BOOKED', 'REQUESTED', 'ACCEPTED_PENDING_PAYMENT', 'CONFIRMED'] },
        },
      });
      for (const appt of rows) {
        const changed = await tx.appointment.updateMany({
          where: { id: appt.id, tenantId, invoiceId, paymentStatus: appt.paymentStatus, status: appt.status },
          data: {
            paymentId,
            paymentStatus: 'PAID',
            status: 'CONFIRMED',
            meetingLink: appt.meetingLink || meetingLink(appt.consultationType),
          },
        });
        if (changed.count) {
          const updated = await tx.appointment.findUniqueOrThrow({ where: { id: appt.id } });
          await queueAppointment(tx, updated);
        }
      }
    });
  }

  async onModuleDestroy() {
    await this.channel?.close();
    await this.connection?.close();
  }
}
