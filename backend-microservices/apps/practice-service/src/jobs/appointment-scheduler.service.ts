import { Injectable, OnModuleInit } from '@nestjs/common';
import { SchedulerService } from '@workspace/scheduler';
import { queueAppointment } from '../appointments/booking';
import { AppLoggerService } from '@workspace/logger';
import { PrismaService } from '../prisma/prisma.service';

const QUEUE_NAME = 'practice.appointment-reminders';

@Injectable()
export class AppointmentSchedulerService implements OnModuleInit {
  constructor(
    private readonly scheduler: SchedulerService,
    private readonly prisma: PrismaService,
    private readonly logger: AppLoggerService,
  ) {}

  async onModuleInit() {
    if (process.env.ENABLE_BULLMQ_WORKERS === 'false') return;

    this.scheduler.registerWorker(QUEUE_NAME, async () => {
      const now = new Date();
      const in24h = new Date(now.getTime() + 24 * 60 * 60 * 1000);

      const upcoming = await this.prisma.appointment.findMany({
        where: {
          status: { in: ['BOOKED', 'CONFIRMED'] },
          reminderSentAt: null,
          dateTime: { gte: now, lte: in24h },
        },
        take: 100,
      });

      for (const appt of upcoming) {
        await this.prisma.$transaction(async (tx) => {
          const claim = await tx.appointment.updateMany({
            where: { id: appt.id, status: appt.status, dateTime: appt.dateTime, reminderSentAt: null },
            data: { reminderSentAt: now },
          });
          if (claim.count) await queueAppointment(tx, appt, true);
        });
      }

      if (upcoming.length > 0) {
        this.logger.log(`Queued ${upcoming.length} 24h appointment reminders`, 'AppointmentScheduler');
      }
    });

    const queue = this.scheduler.getQueue(QUEUE_NAME);
    await queue.add('scan-upcoming-appointments', {}, { repeat: { pattern: '*/15 * * * *' } });
  }
}
