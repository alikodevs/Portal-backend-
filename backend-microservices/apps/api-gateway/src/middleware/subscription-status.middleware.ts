import { JwtService } from '@nestjs/jwt';
import { CacheService } from '@workspace/cache';

const challengeRoutes = new Set([
  'GET /api/auth/me',
  'POST /api/auth/mfa/enroll',
  'POST /api/auth/mfa/verify',
  'POST /api/auth/logout',
]);

async function currentStaff(authorization: string, claims: any) {
  if (claims.aal !== 'aal2' || !claims.id || !claims.tenant_id) return false;
  const origin = process.env.USER_SERVICE_URL || 'http://127.0.0.1:3001';
  const response = await fetch(origin + '/api/auth/me', {
    headers: { authorization }, signal: AbortSignal.timeout(5000), redirect: 'error',
  });
  if (!response.ok) return false;
  const { user } = await response.json() as { user?: {
    aal: string; user_type: string; id: string; tenant_id: string; role: string; permissions: unknown;
  } };
  return user?.aal === 'aal2' && user.user_type === 'staff' && user.id === claims.id &&
    user.tenant_id === claims.tenant_id && user.role === claims.role &&
    JSON.stringify(user.permissions) === JSON.stringify(claims.permissions);
}

export function createSubscriptionMiddleware(cache: CacheService, jwtService: JwtService) {
  return async (req: any, res: any, next: () => void) => {
    const url = req.originalUrl || req.url || '';
    delete req.headers['x-subscription-status'];
    if (url.startsWith('/webhooks/stripe/')) {
      delete req.headers['x-tenant-id'];
      return next();
    }
    if (url.startsWith('/health') || url.startsWith('/api/docs') || url.startsWith('/api/internal/subscription-sync')) {
      return next();
    }

    let tenantId = (req.headers['x-tenant-id'] as string) || '';
    if (req.headers?.authorization?.startsWith('Bearer ') && !url.startsWith('/api/platform')) {
      let decoded;
      try {
        decoded = await jwtService.verifyAsync(req.headers.authorization.slice(7));
        tenantId = decoded?.tenant_id || '';
        if (tenantId) req.headers['x-tenant-id'] = tenantId;
      } catch {
        delete req.headers['x-tenant-id'];
        tenantId = '';
      }
      if (decoded?.user_type === 'staff' && !challengeRoutes.has(req.method + ' ' + url.split('?')[0])) {
        try {
          if (!await currentStaff(req.headers.authorization, decoded)) {
            return res.status(403).json({ message: 'Verify your staff session before continuing.' });
          }
        } catch {
          return res.status(503).json({ message: 'Staff membership verification is temporarily unavailable.' });
        }
      }
    }

    if (tenantId) {
      const sub = await cache.get<{ status?: string }>(`tenant:sub:${tenantId}`).catch(() => null);
      if (sub?.status) {
        const status = sub.status.toUpperCase();
        req.headers['x-subscription-status'] = status;
        if (status === 'SUSPENDED' || status === 'CANCELLED') {
          return res.status(403).json({
            success: false,
            statusCode: 403,
            message: 'Firm subscription is suspended or cancelled',
          });
        }
      }
    }

    return next();
  };
}
