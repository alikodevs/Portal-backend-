import { Injectable, OnModuleInit } from '@nestjs/common';
import { cert, getApps, initializeApp } from 'firebase-admin/app';
import { getMessaging } from 'firebase-admin/messaging';
import * as fs from 'node:fs';
import * as path from 'node:path';
import { AppLoggerService } from '@workspace/logger';
import { PrismaService } from '../prisma/prisma.service';

@Injectable()
export class PushService implements OnModuleInit {
  constructor(
    private readonly prisma: PrismaService,
    private readonly logger: AppLoggerService,
  ) {}

  onModuleInit() {
    if (getApps().length > 0) return;

    const saPath = process.env.FIREBASE_SERVICE_ACCOUNT_PATH;
    if (saPath) {
      const resolved = path.isAbsolute(saPath) ? saPath : path.resolve(process.cwd(), saPath);
      if (fs.existsSync(resolved)) {
        const serviceAccount = JSON.parse(fs.readFileSync(resolved, 'utf8'));
        initializeApp({ credential: cert(serviceAccount) });
        this.logger.log('FCM PushService initialized from service account', 'PushService');
        return;
      }
    }

    if (process.env.FIREBASE_PROJECT_ID && process.env.FIREBASE_CLIENT_EMAIL && process.env.FIREBASE_PRIVATE_KEY) {
      initializeApp({
        credential: cert({
          projectId: process.env.FIREBASE_PROJECT_ID,
          clientEmail: process.env.FIREBASE_CLIENT_EMAIL,
          privateKey: process.env.FIREBASE_PRIVATE_KEY.replace(/\\n/g, '\n'),
        }),
      });
      this.logger.log('FCM PushService initialized from env credentials', 'PushService');
      return;
    }

    this.logger.warn('Firebase credentials not configured; push notifications will log only', 'PushService');
  }

  async registerDevice(tenantId: string, userId: string, userType: 'CLIENT' | 'STAFF', token: string, platform = 'web') {
    return this.prisma.deviceToken.upsert({
      where: { tenantId_token: { tenantId, token } },
      update: { userId, userType, platform, active: true },
      create: { tenantId, userId, userType, token, platform, active: true },
    });
  }

  async unregisterDevice(tenantId: string, token: string) {
    return this.prisma.deviceToken.updateMany({
      where: { tenantId, token },
      data: { active: false },
    });
  }

  async sendToUser(tenantId: string, userId: string, title: string, body: string, data?: Record<string, string>) {
    const devices = await this.prisma.deviceToken.findMany({
      where: { tenantId, userId, active: true },
    });
    return this.dispatch(devices.map((d) => d.token), title, body, data);
  }

  async sendToStaff(tenantId: string, title: string, body: string, data?: Record<string, string>) {
    const devices = await this.prisma.deviceToken.findMany({
      where: { tenantId, userType: 'STAFF', active: true },
    });
    return this.dispatch(devices.map((d) => d.token), title, body, data);
  }

  private async dispatch(tokens: string[], title: string, body: string, data?: Record<string, string>) {
    if (tokens.length === 0) return { sent: 0 };
    if (getApps().length === 0) {
      this.logger.debug(`FCM not initialized; skipping push to ${tokens.length} devices: ${title}`, 'PushService');
      return { sent: 0, skipped: true };
    }

    const res = await getMessaging().sendEachForMulticast({
      tokens,
      notification: { title, body },
      data,
    });
    return { sent: res.successCount, failed: res.failureCount };
  }
}
