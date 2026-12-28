import { apiClient } from '@/shared/api';
import type { TenantData } from '../model/tenant';

type TenantPayload = Omit<TenantData, 'branding'> & { branding?: TenantData['branding'] | string };

export function normalizeTenant(response: TenantPayload, expectedId?: string | null): TenantData {
  if (!response?.id || !response.name || (expectedId && response.id !== expectedId)) {
    throw new Error('Unexpected tenant response');
  }
  let { branding } = response;
  if (typeof branding === 'string') {
    try {
      branding = JSON.parse(branding);
    } catch {
      branding = null;
    }
  }
  return { ...response, branding: branding && typeof branding === 'object' ? branding : null };
}

export async function getTenant(id: string | null, slug: string, signal: AbortSignal) {
  const response = await apiClient.get<TenantPayload>('/tenants/current', undefined, {
    signal,
    access: id ? 'portal' : 'public',
    headers: id ? { 'x-tenant-id': id } : { 'x-tenant-slug': slug },
  });
  return normalizeTenant(response, id);
}

export async function updateTenant(id: string | null, settings: Partial<TenantData>) {
  if (!id) throw new Error('A verified firm is required');
  const response = await apiClient.put<TenantPayload>('/tenants/current', settings);
  return normalizeTenant(response, id);
}
