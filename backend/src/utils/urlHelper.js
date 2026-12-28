/**
 * Resolves the public-facing frontend portal base URL for emails & Stripe redirects.
 */
const PRODUCTION_FRONTEND_DEFAULT = 'https://practiceportal.alikohub.com';

const isLocalUrl = (url) => /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?/i.test(String(url || '').trim());

export function resolvePortalBaseUrl(req = null) {
  const configured = process.env.FRONTEND_URL ? process.env.FRONTEND_URL.trim().replace(/\/+$/, '') : '';
  if (configured && !isLocalUrl(configured)) {
    return configured;
  }

  const origin = req?.headers?.origin ? String(req.headers.origin).trim().replace(/\/+$/, '') : '';
  if (origin && !isLocalUrl(origin)) {
    return origin;
  }

  const referer = req?.headers?.referer ? String(req.headers.referer).trim() : '';
  if (referer) {
    try {
      const refOrigin = new URL(referer).origin;
      if (!isLocalUrl(refOrigin)) return refOrigin;
    } catch {}
  }

  const host = String(req?.headers?.['x-forwarded-host'] || req?.headers?.host || '').toLowerCase();
  const isLocalHostHeader = !host || host.includes('localhost') || host.includes('127.0.0.1');

  if (process.env.NODE_ENV === 'production' || (host && !isLocalHostHeader)) {
    return PRODUCTION_FRONTEND_DEFAULT;
  }

  // Background jobs (no req) default to production URL unless explicitly running in development
  if (!req && process.env.NODE_ENV !== 'development') {
    return PRODUCTION_FRONTEND_DEFAULT;
  }

  return configured || origin || 'http://localhost:8080';
}

export default { resolvePortalBaseUrl };
