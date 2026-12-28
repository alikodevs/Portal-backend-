import { JwtService } from '@nestjs/jwt';
import { CacheService } from '@workspace/cache';

export function createSubscriptionMiddleware(cache: CacheService, jwtService: JwtService) {
  return async (req: any, res: any, next: () => void) => {
    const url = req.originalUrl || req.url || '';
    if (url.startsWith('/health') || url.startsWith('/api/docs') || url.startsWith('/api/internal/subscription-sync')) {
      return next();
    }

    let tenantId = (req.headers['x-tenant-id'] as string) || '';
    if (!tenantId && req.headers?.authorization?.startsWith('Bearer ')) {
      try {
        const decoded: any = jwtService.decode(req.headers.authorization.slice(7));
        tenantId = decoded?.tenant_id || '';
      } catch {
        // ignore invalid token here; downstream JwtAuthGuard handles auth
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
