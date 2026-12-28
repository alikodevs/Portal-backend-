import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { ScheduleModule } from '@nestjs/schedule';
import { TerminusModule } from '@nestjs/terminus';
import { APP_GUARD } from '@nestjs/core';
import { AuthModule, JwtAuthGuard, PermissionsGuard } from '@workspace/auth';
import { AppLoggerModule } from '@workspace/logger';
import { EventBusModule } from '@workspace/event-bus';
import { SchedulerModule } from '@workspace/scheduler';
import { StorageModule } from '@workspace/storage';
import { PrismaService } from './prisma/prisma.service';
import { HealthController } from './health.controller';
import { AssignmentsController } from './matters/assignments.controller';
import { MattersController } from './matters/matters.controller';
import { LeadsController } from './leads/leads.controller';
import { TasksController } from './tasks/tasks.controller';
import { AppointmentsController } from './appointments/appointments.controller';
import { DocumentsController } from './documents/documents.controller';
import { PracticesController } from './practices/practices.controller';
import { BookingController } from './intakes/booking.controller';
import { IntakesController } from './intakes/intakes.controller';
import { PaymentConsumerService } from './jobs/payment-consumer.service';
import { AppointmentSchedulerService } from './jobs/appointment-scheduler.service';
import { OutboxRelayService } from './jobs/outbox-relay.service';

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true }),
    ScheduleModule.forRoot(),
    AppLoggerModule,
    AuthModule,
    EventBusModule,
    SchedulerModule,
    StorageModule,
    TerminusModule,
  ],
  controllers: [
    HealthController,
    AssignmentsController,
    MattersController,
    LeadsController,
    TasksController,
    AppointmentsController,
    DocumentsController,
    PracticesController,
    BookingController,
    IntakesController,
  ],
  providers: [
    PrismaService,
    PaymentConsumerService,
    AppointmentSchedulerService,
    OutboxRelayService,
    { provide: APP_GUARD, useClass: JwtAuthGuard },
    { provide: APP_GUARD, useClass: PermissionsGuard },
  ],
  exports: [PrismaService],
})
export class AppModule {}
