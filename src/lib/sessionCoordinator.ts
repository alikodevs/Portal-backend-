import {
  clearPortalSession,
  getActivePortal,
  getPortalToken,
  getPortalTenantId,
  getPortalUserRaw,
  getPortalTenantSlug,
  persistPortalSession,
  portalForUser,
  type PortalKind,
} from '@/lib/portalSession';
import { API_BASE_URL } from '@/shared/api/config';

export const SESSION_EXPIRED_EVENT = 'serawit:session-expired';
export const SESSION_CHANGED_EVENT = 'serawit:session-changed';

type RefreshResponse = {
  token?: string;
  user?: Record<string, unknown>;
  data?: {
    token?: string;
    user?: Record<string, unknown>;
  };
};

const pending = new Map<PortalKind, { token: string; promise: Promise<boolean> }>();

function currentUserId(portal: PortalKind): string | undefined {
  try {
    return JSON.parse(getPortalUserRaw(portal) ?? 'null')?.id;
  } catch {
    return undefined;
  }
}

function refreshEnabled() {
  return import.meta.env.VITE_ENABLE_SESSION_REFRESH === 'true';
}

function notify(name: string, portal: PortalKind) {
  if (typeof window === 'undefined') return;
  window.dispatchEvent(new CustomEvent(name, { detail: { portal } }));
}

export async function refreshSession(portal: PortalKind = getActivePortal()): Promise<boolean> {
  if (!refreshEnabled()) return false;
  const tokenBefore = getPortalToken(portal);
  if (!tokenBefore) return false;
  const existing = pending.get(portal);
  if (existing?.token === tokenBefore) return existing.promise;
  const tenantId = getPortalTenantId(portal);
  const userId = currentUserId(portal);
  if (!tenantId || !userId) return false;

  const promise = (async () => {
    try {
      const tenantSlug = getPortalTenantSlug(portal);
      const response = await fetch(`${API_BASE_URL}/auth/refresh`, {
        method: 'POST',
        credentials: 'include',
        headers: tenantSlug ? { 'x-tenant-slug': tenantSlug } : undefined,
      });

      if (!response.ok) return false;
      const payload = (await response.json()) as RefreshResponse;
      const token = payload.token ?? payload.data?.token;
      const user = payload.user ?? payload.data?.user;
      if (!token || user?.id !== userId || user.tenant_id !== tenantId || portalForUser(user) !== portal) return false;
      if (getPortalToken(portal) !== tokenBefore || getPortalTenantId(portal) !== tenantId) return false;

      persistPortalSession(token, user);
      notify(SESSION_CHANGED_EVENT, portal);
      return true;
    } catch {
      return false;
    }
  })();

  pending.set(portal, { token: tokenBefore, promise });
  try {
    return await promise;
  } finally {
    if (pending.get(portal)?.promise === promise) pending.delete(portal);
  }
}

export function expireSession(portal: PortalKind = getActivePortal()) {
  clearPortalSession(portal);
  notify(SESSION_EXPIRED_EVENT, portal);
}
