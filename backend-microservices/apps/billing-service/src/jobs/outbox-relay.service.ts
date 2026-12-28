import { Injectable } from '@nestjs/common';
import { Interval } from '@nestjs/schedule';
import { EventBusService } from '@workspace/event-bus';
import { PrismaService } from '../prisma/prisma.service';

@Injectable()
export class OutboxRelayService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly eventBus: EventBusService,
  ) {}

  @Interval(5000)
  async handleOutbox() {
    if (process.env.ENABLE_OUTBOX_RELAY === 'false') return;
    await this.eventBus.relayPendingOutbox(this.prisma).catch(() => undefined);
  }
}
