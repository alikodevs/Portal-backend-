import { Injectable, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import * as amqp from 'amqp-connection-manager';
import { ChannelWrapper } from 'amqp-connection-manager';
import { bookingKey, callService } from '@workspace/common';
import { DomainEventEnvelope, DomainEvents } from '@workspace/contracts';
import { AppLoggerService } from '@workspace/logger';
import { PrismaService } from '../prisma/prisma.service';
import { RealtimeGateway } from '../realtime/realtime.gateway';
import { MailService } from '../mail/mail.service';
import { PushService } from '../push/push.service';

const EXCHANGE_NAME = 'serawitlaw.events';
const QUEUE_NAME = 'communication-service.events';

@Injectable()
export class EventsConsumerService implements OnModuleInit, OnModuleDestroy {
  private connection: amqp.AmqpConnectionManager | null = null;
  private channel: ChannelWrapper | null = null;

  constructor(
    private readonly prisma: PrismaService,
    private readonly realtime: RealtimeGateway,
    private readonly mail: MailService,
    private readonly pushService: PushService,
    private readonly logger: AppLoggerService,
  ) {}

  async onModuleInit() {
    const url = process.env.RABBITMQ_URL || 'amqp://guest:guest@127.0.0.1:5672';
    this.connection = amqp.connect([url]);
    this.channel = this.connection.createChannel({
      setup: async (ch: any) => {
        await ch.assertExchange(EXCHANGE_NAME, 'topic', { durable: true });
        await ch.assertQueue(QUEUE_NAME, { durable: true });
        await ch.bindQueue(QUEUE_NAME, EXCHANGE_NAME, DomainEvents.PAYMENT_SUCCEEDED);
        await ch.bindQueue(QUEUE_NAME, EXCHANGE_NAME, DomainEvents.MATTER_STAGE_CHANGED);
        await ch.bindQueue(QUEUE_NAME, EXCHANGE_NAME, DomainEvents.APPOINTMENT_BOOKED);
        await ch.bindQueue(QUEUE_NAME, EXCHANGE_NAME, DomainEvents.DOCUMENT_UPLOADED);
        await ch.bindQueue(QUEUE_NAME, EXCHANGE_NAME, DomainEvents.PASSWORD_RESET_REQUESTED);
        await ch.bindQueue(QUEUE_NAME, EXCHANGE_NAME, DomainEvents.AFFILIATE_COMMISSION_EARNED);

        await ch.consume(QUEUE_NAME, async (msg: any) => {
          if (!msg) return;
          try {
            const envelope: DomainEventEnvelope<any> = JSON.parse(msg.content.toString());
            await this.handleEvent(envelope);
            ch.ack(msg);
          } catch (err: any) {
            this.logger.error(`Failed processing event: ${err?.message}`, err?.stack, 'EventsConsumer');
            ch.nack(msg, false, false);
          }
        });
      },
    });
  }

  async onModuleDestroy() {
    await this.channel?.close();
    await this.connection?.close();
  }

  private async handleEvent(envelope: DomainEventEnvelope<any>) {
    const alreadyProcessed = await this.prisma.processedEvent.findUnique({
      where: { eventId: envelope.eventId },
    });
    if (alreadyProcessed) return;

    if (envelope.eventType === DomainEvents.PASSWORD_RESET_REQUESTED) {
      await this.prisma.processedEvent.create({ data: { eventId: envelope.eventId } });
      if (envelope.payload?.recipientEmail && envelope.payload?.code) {
        await this.mail.sendEmail(
          envelope.payload.recipientEmail,
          'Your Password Reset Code',
          `<p>Your password reset code is <strong>${envelope.payload.code}</strong>. It expires in 15 minutes.</p>`,
        );
      }
      return;
    }

    if (envelope.eventType === DomainEvents.AFFILIATE_COMMISSION_EARNED) {
      await this.prisma.processedEvent.create({ data: { eventId: envelope.eventId } });
      const { salesRepUserId, recipientEmail, firmName, commissionAmount, status } = envelope.payload || {};
      const msg = `You earned a $${commissionAmount} commission (${status}) from ${firmName}.`;
      if (salesRepUserId) {
        this.realtime.emitToUser(salesRepUserId, 'affiliate.commission_earned', envelope.payload);
        await this.pushService.sendToUser(envelope.tenantId, salesRepUserId, 'Commission Earned', msg);
      }
      if (recipientEmail) {
        await this.mail.sendEmail(recipientEmail, 'Commission Earned - SerawitLaw', `<p>${msg}</p>`);
      }
      return;
    }

    const titleMap: Record<string, string> = {
      [DomainEvents.PAYMENT_SUCCEEDED]: 'Payment received',
      [DomainEvents.MATTER_STAGE_CHANGED]: 'Case stage updated',
      [DomainEvents.APPOINTMENT_BOOKED]: 'Consultation booked',
      [DomainEvents.DOCUMENT_UPLOADED]: 'New document uploaded',
    };

    const { recipientEmail, meetingLink, ...metadata } = envelope.payload || {};
    const title =
      envelope.eventType === DomainEvents.APPOINTMENT_BOOKED
        ? metadata.reminder
          ? 'Consultation reminder'
          : metadata.status === 'REQUESTED'
            ? 'Consultation requested'
            : 'Consultation booked'
        : titleMap[envelope.eventType];
    if (!title || !envelope.tenantId) return;

    const notification = await this.prisma.$transaction(async (tx) => {
      await tx.processedEvent.create({ data: { eventId: envelope.eventId } });
      return tx.notification.create({
        data: {
          tenantId: envelope.tenantId,
          recipientType: envelope.payload?.clientId ? 'CLIENT' : 'STAFF',
          recipientId: envelope.payload?.clientId ?? null,
          type: envelope.eventType,
          title,
          metadata,
        },
      });
    });

    this.realtime.emitToTenant(envelope.tenantId, 'notification.created', notification);

    if (envelope.payload?.clientId) {
      this.realtime.emitToUser(envelope.payload.clientId, 'notification.created', notification);
      await this.pushService.sendToUser(envelope.tenantId, envelope.payload.clientId, title, title, {
        eventType: envelope.eventType,
      });
    } else {
      await this.pushService.sendToStaff(envelope.tenantId, title, title, {
        eventType: envelope.eventType,
      });
    }

    if (envelope.eventType === DomainEvents.APPOINTMENT_BOOKED && process.env.INTERNAL_SERVICE_KEY) {
      const base = process.env.USER_SERVICE_URL || 'http://127.0.0.1:3001';
      const delivery = await callService<{ success: boolean; reason?: string }>(
        base + '/internal/notices/appointment',
        {
          method: 'POST',
          headers: { 'x-service-key': bookingKey(), 'content-type': 'application/json' },
          body: JSON.stringify({ ...metadata, title, tenantId: envelope.tenantId, recipientEmail, meetingLink }),
        },
      );
      if (!delivery.success) this.logger.warn(delivery.reason || 'Appointment email skipped', 'EventsConsumer');
    } else if (recipientEmail) {
      const details =
        envelope.eventType === DomainEvents.APPOINTMENT_BOOKED
          ? '<p>' +
            new Date(metadata.dateTime).toUTCString() +
            '</p>' +
            (meetingLink && /^https:\/\/meet\.jit\.si\/[a-zA-Z0-9_-]+$/.test(meetingLink)
              ? '<p>Join ' + meetingLink + '</p>'
              : '')
          : '';
      await this.mail.sendEmail(recipientEmail, title, '<p>' + title + '</p>' + details);
    }
  }
}
