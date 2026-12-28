import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { ScheduleModule } from '@nestjs/schedule';
import { TerminusModule } from '@nestjs/terminus';
import { APP_GUARD } from '@nestjs/core';
import { AuthModule, JwtAuthGuard, PermissionsGuard, SubscriptionGuard } from '@workspace/auth';
import { AppLoggerModule } from '@workspace/logger';
import { EventBusModule } from '@workspace/event-bus';
import { CacheModule } from '@workspace/cache';
import { PrismaService } from './prisma/prisma.service';
import { HealthController } from './health.controller';
import { AuthController } from './auth/auth.controller';
import { FirebaseService } from './auth/firebase.service';
import { NoticesController } from './tenants/notices.controller';
import { TenantsController } from './tenants/tenants.controller';
import { SubscriptionSyncController } from './tenants/subscription-sync.controller';
import { PlatformDirectoryController } from './tenants/platform-directory.controller';
import { BookingClientsController, ClientsController } from './clients/clients.controller';
import { EmployeesController } from './employees/employees.controller';
import { AuditLogsController } from './audit/audit-logs.controller';
import { RolesController } from './roles/roles.controller';
import { ProfilesController } from './profiles/profiles.controller';
import { OutboxRelayService } from './jobs/outbox-relay.service';
import { LicenseHeartbeatService } from './jobs/license-heartbeat.service';

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true }),
    ScheduleModule.forRoot(),
    AppLoggerModule,
    AuthModule,
    EventBusModule,
    CacheModule,
    TerminusModule,
  ],
  controllers: [
    HealthController,
    AuthController,
    NoticesController,
    TenantsController,
    SubscriptionSyncController,
    PlatformDirectoryController,
    BookingClientsController,
    ClientsController,
    EmployeesController,
    AuditLogsController,
    RolesController,
    ProfilesController,
  ],
  providers: [
    PrismaService,
    FirebaseService,
    OutboxRelayService,
    LicenseHeartbeatService,
    { provide: APP_GUARD, useClass: JwtAuthGuard },
    { provide: APP_GUARD, useClass: PermissionsGuard },
    { provide: APP_GUARD, useClass: SubscriptionGuard },
  ],
  exports: [PrismaService],
})
export class AppModule {}
