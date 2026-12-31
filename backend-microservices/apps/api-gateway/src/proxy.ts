import { createProxyMiddleware } from 'http-proxy-middleware';
import type { Request, Response } from 'express';
import type { RequestHandler } from 'express';

export function mountServiceProxies(
  app: { use(path: string | string[], handler: RequestHandler): unknown },
  env = process.env,
) {
  const userUrl = env.USER_SERVICE_URL || 'http://127.0.0.1:3001';
  const practiceUrl = env.PRACTICE_SERVICE_URL || 'http://127.0.0.1:3002';
  const commUrl = env.COMMUNICATION_SERVICE_URL || 'http://127.0.0.1:3003';
  const billingUrl = env.BILLING_SERVICE_URL || 'http://127.0.0.1:3004';
  const platformUrl = env.PLATFORM_SERVICE_URL || env.LEGACY_MONOLITH_URL || 'http://127.0.0.1:4000';

  const makeProxy = (target: string, ws = false) =>
    createProxyMiddleware<Request, Response>({
      target,
      changeOrigin: true,
      ws,
      pathRewrite: (_path, req) => req.originalUrl,
    });

  app.use('/api/employees/:id/cases', makeProxy(practiceUrl));

  // 1. User Service Routes (Tenant & Internal Sync)
  app.use(
    [
      '/api/auth',
      '/api/tenants',
      '/api/profiles',
      '/api/clients',
      '/api/employees',
      '/api/roles',
      '/api/audit-logs',
      '/api/internal',
    ],
    makeProxy(userUrl),
  );

  // 2. Practice Service Routes
  app.use(
    [
      '/api/matters',
      '/api/leads',
      '/api/tasks',
      '/api/documents',
      '/api/appointments',
      '/api/intakes',
      '/api/practices',
      '/api/uscis-forms',
    ],
    makeProxy(practiceUrl),
  );

  // 3. Communication Service Routes (HTTP + WebSocket)
  app.use(['/api/messages', '/api/notifications'], makeProxy(commUrl, true));

  app.use('/webhooks/stripe', makeProxy(billingUrl));

  // 4. Billing Service Routes
  app.use(['/api/invoices', '/api/payments'], makeProxy(billingUrl));

  // Keep platform sessions and data together until the platform cutover.
  app.use('/api/platform', makeProxy(platformUrl));
}
