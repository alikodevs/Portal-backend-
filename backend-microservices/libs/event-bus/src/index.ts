import { Global, Injectable, Module, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import * as amqp from 'amqp-connection-manager';
import { ChannelWrapper } from 'amqp-connection-manager';
import { DomainEventEnvelope, DomainEvents } from '@workspace/contracts';
import { randomUUID } from 'node:crypto';

const EXCHANGE_NAME = 'serawitlaw.events';

@Injectable()
export class EventBusService implements OnModuleInit, OnModuleDestroy {
  private connection: amqp.AmqpConnectionManager | null = null;
  private channel: ChannelWrapper | null = null;

  async onModuleInit() {
    const url = process.env.RABBITMQ_URL || 'amqp://guest:guest@127.0.0.1:5672';
    this.connection = amqp.connect([url]);
    this.channel = this.connection.createChannel({
      json: true,
      setup: async (ch: any) => {
        await ch.assertExchange(EXCHANGE_NAME, 'topic', { durable: true });
      },
    });
  }

  async onModuleDestroy() {
    await this.channel?.close();
    await this.connection?.close();
  }

  async publish<T>(eventType: DomainEvents, tenantId: string, payload: T, correlationId?: string, eventId?: string) {
    if (!this.channel) return;
    const envelope: DomainEventEnvelope<T> = {
      eventId: eventId || randomUUID(),
      eventType,
      tenantId,
      correlationId,
      occurredAt: new Date().toISOString(),
      payload,
    };
    await this.channel.publish(EXCHANGE_NAME, eventType, envelope, { persistent: true });
  }

  /**
   * Relays unpublished outbox_events rows from any service's PrismaClient to RabbitMQ.
   */
  async relayPendingOutbox(prisma: { outboxEvent: any }): Promise<number> {
    const pending = await prisma.outboxEvent.findMany({
      where: { published: false },
      orderBy: { createdAt: 'asc' },
      take: 50,
    });
    for (const row of pending) {
      await this.publish(row.eventType as DomainEvents, row.tenantId || '', row.payload, undefined, row.id);
      await prisma.outboxEvent.update({ where: { id: row.id }, data: { published: true } });
    }
    return pending.length;
  }
}

@Global()
@Module({
  providers: [EventBusService],
  exports: [EventBusService],
})
export class EventBusModule {}
