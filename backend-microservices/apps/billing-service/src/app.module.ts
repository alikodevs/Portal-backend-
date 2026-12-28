import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { ScheduleModule } from '@nestjs/schedule';
import { TerminusModule } from '@nestjs/terminus';
import { APP_GUARD } from '@nestjs/core';
import { AuthModule, JwtAuthGuard, PermissionsGuard } from '@workspace/auth';
import { AppLoggerModule } from '@workspace/logger';
import { EventBusModule } from '@workspace/event-bus';
import { SchedulerModule } from '@workspace/scheduler';
import { PrismaService } from './prisma/prisma.service';
import { HealthController } from './health.controller';
import { AppointmentBillingController, CheckoutController } from './invoices/checkout.controller';
import { RemindersController } from './invoices/reminders.controller';
import { InvoicesController } from './invoices/invoices.controller';
import { PaymentsController } from './payments/payments.controller';
import { SettlementService } from './payments/settlement.service';
import { StripeService } from './payments/stripe.service';
import { PaymentPlansController } from './payment-plans/payment-plans.controller';
import { InvoiceSchedulerService } from './jobs/invoice-scheduler.service';
import { OutboxRelayService } from './jobs/outbox-relay.service';

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true }),
    ScheduleModule.forRoot(),
    AppLoggerModule,
    AuthModule,
    EventBusModule,
    SchedulerModule,
    TerminusModule,
  ],
  controllers: [
    HealthController,
    RemindersController,
    AppointmentBillingController,
    CheckoutController,
    InvoicesController,
    PaymentPlansController,
    PaymentsController,
  ],
  providers: [
    PrismaService,
    SettlementService,
    StripeService,
    InvoiceSchedulerService,
    OutboxRelayService,
    { provide: APP_GUARD, useClass: JwtAuthGuard },
    { provide: APP_GUARD, useClass: PermissionsGuard },
  ],
  exports: [PrismaService],
})
export class AppModule {}
