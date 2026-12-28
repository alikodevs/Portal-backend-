import { useEffect } from 'react';
import { useLocation } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { getActivePortal, getPortalTenantId, getPortalTenantSlug, persistPortalTenant } from '@/lib/portalSession';
import { DEFAULT_TENANT_SLUG, normalizeTenantSlug, publicTenantSlug } from '@/shared/api/config';
import { useAuthStore } from '@/stores/authStore';
import { getTenant, updateTenant } from './api/tenantService';
import type { TenantData } from './model/tenant';

export function useTenantSettings() {
  const { pathname, search } = useLocation();
  const client = useQueryClient();
  const portal = getActivePortal();
  const protectedRoute = /^\/(app|client)(?:\/|$)/.test(pathname);
  const verifiedId = useAuthStore((state) =>
    state.isClient || state.staffVerified ? state.user?.tenant_id : null);
  const id = protectedRoute ? verifiedId ?? null : null;
  const slug = id ? normalizeTenantSlug(getPortalTenantSlug(portal) || DEFAULT_TENANT_SLUG) : publicTenantSlug();
  const publicRoute = !pathname.startsWith('/platform') && (
    /^\/(book|booking|contact|auth|f)(?:\/|$)/.test(pathname) ||
    new URLSearchParams(search).has('tenant') || slug !== DEFAULT_TENANT_SLUG
  );
  const enabled = protectedRoute ? Boolean(id) : publicRoute;
  const queryKey = ['tenant', portal, id ?? slug] as const;
  const query = useQuery({
    queryKey, enabled, staleTime: 300_000,
    queryFn: ({ signal }) => getTenant(id, slug, signal),
  });
  const update = useMutation({
    mutationFn: (data: Partial<TenantData>) => updateTenant(id, data),
    onSuccess: (updated) => client.setQueryData(queryKey, updated),
  });
  const tenant = enabled ? query.data ?? null : null;
  useEffect(() => {
    if (tenant && id && getPortalTenantId(portal) === id) {
      persistPortalTenant(portal, id, tenant.subdomain || slug);
    }
  }, [tenant, id, portal, slug]);

  return {
    tenant, activeSlug: tenant?.subdomain || slug,
    isLoading: enabled && query.isPending,
    isUpdating: update.isPending,
    error: query.error ?? update.error,
    refreshTenant: async () => { if (enabled) await query.refetch(); },
    updateFirmSettings: update.mutateAsync,
  };
}
