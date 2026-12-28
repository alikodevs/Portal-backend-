import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { TerminusModule } from '@nestjs/terminus';
import { APP_GUARD } from '@nestjs/core';
import { AuthModule, JwtAuthGuard } from '@workspace/auth';
import { AppLoggerModule } from '@workspace/logger';
import { EventBusModule } from '@workspace/event-bus';
import { StorageModule } from '@workspace/storage';
import { PrismaService } from './prisma/prisma.service';
import { HealthController } from './health.controller';
import { NotificationsController } from './notifications/notifications.controller';
import { MessagesController } from './messages/messages.controller';
import { RealtimeGateway } from './realtime/realtime.gateway';
import { EventsConsumerService } from './events/events-consumer.service';
import { MailService } from './mail/mail.service';
import { PushService } from './push/push.service';
import { PushController } from './push/push.controller';

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true }),
    AppLoggerModule,
    AuthModule,
    EventBusModule,
    StorageModule,
    TerminusModule,
  ],
  controllers: [HealthController, NotificationsController, MessagesController, PushController],
  providers: [
    PrismaService,
    RealtimeGateway,
    MailService,
    PushService,
    EventsConsumerService,
    { provide: APP_GUARD, useClass: JwtAuthGuard },
  ],
  exports: [PrismaService],
})
export class AppModule {}
