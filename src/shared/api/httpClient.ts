import { getActivePortal, getPortalToken, getPortalTenantId, getPortalTenantSlug } from '@/lib/portalSession';
import { expireSession, refreshSession } from '@/lib/sessionCoordinator';
import { API_BASE_URL, publicTenantSlug } from './config';

export { API_BASE_URL };
export const DEFAULT_TENANT_ID = import.meta.env.VITE_TENANT_ID || '00000000-0000-0000-0000-000000000001';

export class ApiError extends Error {
  constructor(message: string, readonly status: number, readonly data?: unknown) {
    super(message);
    this.name = 'ApiError';
  }
}

export interface RequestOptions extends RequestInit {
  params?: object;
  skipAuthRefresh?: boolean;
  data?: unknown;
  idempotencyKey?: string;
  access?: 'public' | 'portal';
  responseType?: 'blob';
}

function requestUrl(base: string, path: string, params?: object) {
  if (!path.startsWith('/') || path.startsWith('//')) throw new Error('Expected a gateway path');
  const query = new URLSearchParams();
  for (const [key, value] of Object.entries(params ?? {})) {
    if (value !== undefined && value !== null && value !== '') query.append(key, String(value));
  }
  return base + path + (query.size ? (path.includes('?') ? '&' : '?') + query : '');
}

function decodeError(data: unknown, response: Response) {
  const payload = data as { message?: unknown; error?: string | { message?: unknown } } | null;
  const detail = typeof payload?.error === 'string' ? payload.error : payload?.error?.message;
  const message = payload?.message ?? detail;
  return new ApiError(typeof message === 'string' ? message : response.statusText || 'Request failed', response.status, data);
}

async function decode<T>(response: Response, responseType?: 'blob'): Promise<T> {
  if (response.ok && responseType === 'blob') return await response.blob() as T;
  const text = await response.text();
  let data: unknown = text;
  if (text && response.headers.get('content-type')?.includes('json')) {
    try {
      data = JSON.parse(text);
    } catch {
      throw new ApiError('Invalid server response', response.status);
    }
  }
  if (!response.ok) throw decodeError(data, response);
  if (data && typeof data === 'object' && 'success' in data) {
    if (data.success === false) throw decodeError(data, response);
    if ('data' in data) return data.data as T;
  }
  return data as T;
}

function buildBody(data: unknown, headers: Headers) {
  if (data === undefined) return undefined;
  if (data instanceof FormData) {
    headers.delete('content-type');
    return data;
  }
  headers.set('content-type', 'application/json');
  return JSON.stringify(data);
}

/** Tenant ownership is resolved by the authenticated server session. */
function sanitizePortalData(data: unknown, access: RequestOptions['access']) {
  if (access !== 'portal' || data === undefined) return data;
  if (data instanceof FormData) {
    const sanitized = new FormData();
    for (const [key, value] of data.entries()) {
      if (key !== 'tenant_id') sanitized.append(key, value);
    }
    return sanitized;
  }
  if (data && typeof data === 'object' && !Array.isArray(data)) {
    const { tenant_id: _tenantId, ...payload } = data as Record<string, unknown>;
    return payload;
  }
  return data;
}

export async function request<T = unknown>(path: string, options: RequestOptions = {}, base = API_BASE_URL): Promise<T> {
  const { params, skipAuthRefresh, data, idempotencyKey, access = 'portal', responseType, ...init } = options;
  if (access === 'portal' && base !== API_BASE_URL) throw new Error('Unexpected gateway origin');
  const portal = getActivePortal();
  const token = access === 'portal' ? getPortalToken(portal) : null;
  const tenantId = access === 'portal' ? getPortalTenantId(portal) : null;
  const headers = new Headers(init.headers);
  const body = init.body ?? buildBody(sanitizePortalData(data, access), headers);
  const url = requestUrl(base, path, params);
  headers.set('x-correlation-id', globalThis.crypto?.randomUUID?.() ?? 'web-' + Date.now() + '-' + Math.random().toString(36).slice(2));
  if (idempotencyKey) headers.set('idempotency-key', idempotencyKey);
  if (tenantId) headers.set('x-tenant-id', tenantId);
  else if (!headers.has('x-tenant-slug')) {
    headers.set('x-tenant-slug', (access === 'portal' && getPortalTenantSlug(portal)) || publicTenantSlug());
  }
  if (token) headers.set('authorization', 'Bearer ' + token);
  const send = () => fetch(url, { ...init, body, headers, credentials: init.credentials ?? (access === 'public' ? 'omit' : 'include') });
  let response = await send();
  if (response.status === 401 && token && !skipAuthRefresh && getPortalToken(portal) === token) {
    const refreshed = await refreshSession(portal);
    const nextToken = getPortalToken(portal);
    if (!refreshed && nextToken === token) expireSession(portal);
    if (refreshed && nextToken && getActivePortal() === portal && getPortalTenantId(portal) === tenantId) {
      headers.set('authorization', 'Bearer ' + nextToken);
      response = await send();
      if (response.status === 401 && getPortalToken(portal) === nextToken) expireSession(portal);
    }
  }
  return decode<T>(response, responseType);
}

function write(method: 'POST' | 'PUT' | 'PATCH') {
  return <T = unknown>(url: string, data?: unknown, options?: RequestOptions) =>
    request<T>(url, { method, data, ...options });
}

export const httpClient = {
  get: <T = unknown>(url: string, params?: object, options?: RequestOptions) =>
    request<T>(url, { method: 'GET', params, ...options }),
  post: write('POST'),
  put: write('PUT'),
  patch: write('PATCH'),
  delete: <T = unknown>(url: string, options?: RequestOptions) => request<T>(url, { method: 'DELETE', ...options }),
  blob: (url: string, params?: object) => request<Blob>(url, { method: 'GET', params, responseType: 'blob' }),
};

export const apiClient = httpClient;
export default httpClient;
