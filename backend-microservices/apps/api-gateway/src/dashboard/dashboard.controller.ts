import { overview } from './overview';
import { ServiceUnavailableException, ForbiddenException, Controller, Get, Req } from '@nestjs/common';
import { CacheService } from '@workspace/cache';

@Controller('api/dashboard')
export class DashboardController {
  constructor(private readonly cache: CacheService) {}

  private forwardHeaders(req: any): Record<string, string> {
    const headers: Record<string, string> = {};
    if (req.headers?.authorization) headers['authorization'] = req.headers.authorization;
    if (req.headers?.['x-tenant-id']) headers['x-tenant-id'] = req.headers['x-tenant-id'];
    if (req.headers?.['x-correlation-id']) headers['x-correlation-id'] = req.headers['x-correlation-id'];
    return headers;
  }

  private async fetchJson(url: string, headers: Record<string, string>): Promise<any> {
    const res = await fetch(url, { headers, signal: AbortSignal.timeout(8000) }).catch(() => null);
    if (!res?.ok) throw new ServiceUnavailableException('Dashboard data unavailable');
    return res.json();
  }

  @Get('overview')
  async getOverview(@Req() req: any) {
    const tenantId = req.user?.tenant_id || req.headers['x-tenant-id'] || 'default';
    if (req.user?.role === 'CLIENT') throw new ForbiddenException();
    const timeframe = ['today', '7d', 'ytd'].includes(req.query?.timeframe) ? req.query.timeframe : '30d';
    const cacheKey = `dashboard:overview:v2:${timeframe}:${tenantId}:${req.user?.id || 'anon'}`;
    const cached = await this.cache.get<any>(cacheKey);
    if (cached) return { success: true, cached: true, data: cached };

    const headers = this.forwardHeaders(req);
    const practiceUrl = process.env.PRACTICE_SERVICE_URL || 'http://127.0.0.1:3002';
    const billingUrl = process.env.BILLING_SERVICE_URL || 'http://127.0.0.1:3004';
    const userUrl = process.env.USER_SERVICE_URL || 'http://127.0.0.1:3001';

    const [matters, appointments, tasks, invoices, clients, leads, documents] = await Promise.all(
      [
        practiceUrl + '/api/matters',
        practiceUrl + '/api/appointments',
        practiceUrl + '/api/tasks',
        billingUrl + '/api/invoices',
        userUrl + '/api/clients',
        practiceUrl + '/api/leads',
        practiceUrl + '/api/documents',
      ].map(async (url) => {
        const result = await this.fetchJson(url, headers);
        if (!Array.isArray(result?.data)) throw new ServiceUnavailableException('Missing dashboard data');
        return result.data;
      }),
    );
    const data = overview({ matters, appointments, tasks, invoices, clients, leads, documents }, timeframe);

    await this.cache.set(cacheKey, data, 30);
    return { success: true, cached: false, data };
  }

  @Get('stats')
  async getStats(@Req() req: any) {
    const { data } = await this.getOverview(req);
    return { success: true, data: data.stats };
  }

  @Get('todays-appointments')
  async getTodaysAppointments(@Req() req: any) {
    const headers = this.forwardHeaders(req);
    const practiceUrl = process.env.PRACTICE_SERVICE_URL || 'http://127.0.0.1:3002';
    const result = await this.fetchJson(`${practiceUrl}/api/appointments`, headers);
    const today = new Date().toISOString().slice(0, 10);
    const rows = (result?.data || []).filter((a: any) => String(a.dateTime || '').startsWith(today));
    return { success: true, count: rows.length, data: rows };
  }

  @Get('activity')
  async getActivity(@Req() req: any) {
    const headers = this.forwardHeaders(req);
    const userUrl = process.env.USER_SERVICE_URL || 'http://127.0.0.1:3001';
    const result = await this.fetchJson(`${userUrl}/api/audit-logs`, headers);
    return { success: true, count: result?.count ?? 0, data: result?.data ?? [] };
  }
}
