import {
  BadGatewayException,
  BadRequestException,
  ForbiddenException,
  HttpException,
  ServiceUnavailableException,
} from '@nestjs/common';

// Preserve the Nest response while supporting field names used by the portal.
export function portalFields<T extends object>(record: T) {
  const result: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(record)) {
    if (key === 'passwordHash' || key === 'password_hash') continue;
    result[key] = value;
    const legacy = key.replace(/[A-Z]/g, (letter) => '_' + letter.toLowerCase());
    if (legacy !== key) result[legacy] = value;
  }
  return result;
}

export function bookingKey() {
  const key = process.env.INTERNAL_SERVICE_KEY;
  if (!key) throw new ServiceUnavailableException('Booking integration is not configured');
  return key;
}

export async function callService<T>(url: string, options: RequestInit): Promise<T> {
  const res = await fetch(url, { ...options, signal: AbortSignal.timeout(10000) }).catch(() => {
    throw new ServiceUnavailableException('Upstream service unavailable');
  });
  const data: any = await res.json().catch(() => null);
  if (!res.ok && res.status < 500) throw new HttpException(data?.message || 'Request rejected', res.status);
  if (!res.ok || !data) throw new BadGatewayException('Invalid upstream service response');
  return data;
}

export function firmHeaders(headers: Record<string, unknown>) {
  const result: Record<string, string> = {};
  for (const field of ['x-tenant-slug', 'x-tenant-id']) {
    const value = headers[field];
    if (typeof value === 'string' && value.trim()) result[field] = value.trim();
  }
  if (!Object.keys(result).length) throw new BadRequestException('Select a firm workspace');
  return result;
}

export async function publicFirm(headers: Record<string, unknown>) {
  const base = process.env.USER_SERVICE_URL || 'http://127.0.0.1:3001';
  const { data } = await callService<{ data: { id: string; branding: Record<string, any> } }>(
    base + '/api/tenants/current',
    { headers: firmHeaders(headers) },
  );
  if (!data?.id) throw new BadGatewayException('Missing firm');
  if (['SUSPENDED', 'CANCELLED'].includes(String(data.branding?.status).toUpperCase())) {
    throw new ForbiddenException('Firm unavailable');
  }
  return data;
}

export function resolveBookingClient(tenantId: string, lead: { email: string; fullName: string; phone?: string | null }) {
  const base = process.env.USER_SERVICE_URL || 'http://127.0.0.1:3001';
  return callService<{ id: string; fullName: string }>(base + '/internal/clients/resolve', {
    method: 'POST',
    headers: { 'x-service-key': bookingKey(), 'content-type': 'application/json', 'x-tenant-id': tenantId },
    body: JSON.stringify({ email: lead.email, full_name: lead.fullName, phone: lead.phone }),
  });
}
