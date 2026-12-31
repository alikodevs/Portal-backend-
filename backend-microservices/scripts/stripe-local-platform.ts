import type { RequestHandler } from 'express';

const publicRoutes = new Set(['GET /api/platform/public/site', 'POST /api/platform/public/leads']);

export const sandboxPlatformAccess: RequestHandler = (req, res, next) => {
  if (!/^\/api\/platform(?:\/|$)/i.test(req.path)) return next();
  if (!publicRoutes.has(req.method + ' ' + req.path)) {
    res.sendStatus(404);
    return;
  }
  // Public marketing uses the original platform, outside the Cedar sandbox.
  delete req.headers.authorization;
  delete req.headers.cookie;
  delete req.headers['x-tenant-id'];
  delete req.headers['x-tenant-slug'];
  next();
};
