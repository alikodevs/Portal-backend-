function defaultApiBase() {
  if (typeof window !== 'undefined' && window.location.hostname.endsWith('.alikohub.com')) {
    return 'https://serawitlawbackend.alikohub.com/api';
  }
  return import.meta.env.PROD ? '/api' : 'http://127.0.0.1:3000/api';
}

export const API_BASE_URL = (import.meta.env.VITE_API_BASE_URL || defaultApiBase()).replace(/\/$/, '');
export const DEFAULT_TENANT_SLUG = import.meta.env.VITE_TENANT_SLUG || 'serawit';

export function normalizeTenantSlug(slug: string) {
  const value = slug.trim().toLowerCase();
  return value === 'serawitlaw' ? DEFAULT_TENANT_SLUG : value;
}

export function publicTenantSlug() {
  if (typeof window === 'undefined') return DEFAULT_TENANT_SLUG;
  const { search, pathname, hostname } = window.location;
  const parts = hostname.split('.');
  const reserved = ['www', 'practiceportal', 'admin', 'api', 'serawitlawbackend', 'serawitlaw', 'localhost', '127'];
  const host = parts.length > 2 && !reserved.includes(parts[0]) ? parts[0] : null;
  return normalizeTenantSlug(new URLSearchParams(search).get('tenant')?.trim()
    || pathname.match(/^\/f\/([^/]+)/i)?.[1] || host || DEFAULT_TENANT_SLUG);
}
