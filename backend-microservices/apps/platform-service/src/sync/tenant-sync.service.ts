import { Injectable, Logger } from '@nestjs/common';
import { Interval } from '@nestjs/schedule';
import { createHmac } from 'node:crypto';
import { PrismaService } from '../prisma/prisma.service';

export interface TenantSyncPayload {
  firmSlug: string;
  status: string;
  planKey?: string | null;
  enabledModules?: unknown;
  currentPeriodEnd?: string | null;
}

@Injectable()
export class TenantSyncService {
  private readonly logger = new Logger(TenantSyncService.name);

  constructor(private readonly prisma: PrismaService) {}

  signPayload(timestamp: string, rawBody: string): string {
    const secret = process.env.CONTROL_PLANE_WEBHOOK_SECRET;
    if (!secret || secret==='change-me-hmac-secret') throw new Error('Configure CONTROL_PLANE_WEBHOOK_SECRET');
    return createHmac('sha256', secret).update(`${timestamp}.${rawBody}`).digest('hex');
  }

  async dispatchToFirm(firmId: string, apiBaseUrl: string | null | undefined, payload: TenantSyncPayload) {
    const log = await this.prisma.syncDeliveryLog.create({
      data: { firmId, payload: payload as any, status: apiBaseUrl ? 'PENDING' : 'SKIPPED' },
    });
    if (!apiBaseUrl) return { pushed: false, reason: 'no_api_base_url', logId: log.id };
    return this.attemptDelivery(log.id, apiBaseUrl, payload);
  }

  async attemptDelivery(logId: string, apiBaseUrl: string, payload: TenantSyncPayload) {
    const timestamp = Date.now().toString();
    const rawBody = JSON.stringify(payload);
    try {
      const signature = this.signPayload(timestamp, rawBody);
      const target = `${apiBaseUrl.replace(/\/$/, '')}/api/internal/subscription-sync`;
      const res = await fetch(target, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Platform-Timestamp': timestamp,
          'X-Platform-Signature': signature,
        },
        body: rawBody,
      });

      await this.prisma.syncDeliveryLog.update({
        where: { id: logId },
        data: {
          status: res.ok ? 'DELIVERED' : 'FAILED',
          httpStatus: res.status,
          attempts: { increment: 1 },
          lastError: res.ok ? null : `HTTP ${res.status}`,
        },
      });
      return { pushed: res.ok, httpStatus: res.status };
    } catch (err: any) {
      await this.prisma.syncDeliveryLog.update({
        where: { id: logId },
        data: {
          status: 'FAILED',
          attempts: { increment: 1 },
          lastError: err?.message || 'Network error',
        },
      });
      this.logger.warn(`Sync delivery failed for ${apiBaseUrl}: ${err?.message}`);
      return { pushed: false, error: err?.message };
    }
  }

  @Interval(60000)
  async retryFailedDeliveries() {
    if (process.env.ENABLE_SYNC_RETRIES === 'false') return;
    const failed = await this.prisma.syncDeliveryLog.findMany({
      where: { status: 'FAILED', attempts: { lt: 5 } },
      include: { firm: true },
      take: 20,
    });
    for (const item of failed) {
      if (item.firm?.apiBaseUrl) {
        await this.attemptDelivery(item.id, item.firm.apiBaseUrl, item.payload as unknown as TenantSyncPayload);
      }
    }
  }
}
