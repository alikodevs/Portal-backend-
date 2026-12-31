import { endConnectSession } from './connectSession';

export type PortalKind = 'client' | 'firm';

const KEYS: Record<PortalKind, { token: string; user: string; tenantId: string; tenantSlug: string }> = {
  client: {
    token: 'pp_client_token',
    user: 'pp_client_user',
    tenantId: 'pp_client_tenant_id',
    tenantSlug: 'pp_client_tenant_slug',
  },
  firm: {
    token: 'pp_firm_token',
    user: 'pp_firm_user',
    tenantId: 'pp_firm_tenant_id',
    tenantSlug: 'pp_firm_tenant_slug',
  },
};

export function getActivePortal(): PortalKind {
  if (typeof window === 'undefined') return 'firm';
  return /^\/client(?:\/|$)/.test(window.location.pathname) ? 'client' : 'firm';
}

export function portalForUser(user: { role?: string; user_type?: string } | null | undefined): PortalKind {
  if (!user) return getActivePortal();
  if (user.user_type === 'staff') return 'firm';
  return user.user_type === 'client' || user.role === 'CLIENT' ? 'client' : 'firm';
}

export function getPortalKeys(portal: PortalKind = getActivePortal()) {
  return KEYS[portal];
}

export function getPortalToken(portal: PortalKind = getActivePortal()): string | null {
  if (typeof window === 'undefined') return null;
  const k = KEYS[portal];
  const direct = localStorage.getItem(k.token);
  if (direct) return direct;
  // Migrate/read legacy serawit_token only if its stored user matches this portal
  const legacyToken = localStorage.getItem('serawit_token');
  const legacyUserRaw = localStorage.getItem('serawit_user');
  if (legacyToken && legacyUserRaw) {
    try {
      const u = JSON.parse(legacyUserRaw);
      if (portalForUser(u) === portal) return legacyToken;
    } catch {
      // ignore
    }
  }
  return null;
}

export function getPortalUserRaw(portal: PortalKind = getActivePortal()): string | null {
  if (typeof window === 'undefined') return null;
  const k = KEYS[portal];
  const direct = localStorage.getItem(k.user);
  if (direct) return direct;
  const legacyUserRaw = localStorage.getItem('serawit_user');
  if (legacyUserRaw) {
    try {
      const u = JSON.parse(legacyUserRaw);
      if (portalForUser(u) === portal) return legacyUserRaw;
    } catch {
      // ignore
    }
  }
  return null;
}

export function getPortalTenantId(portal: PortalKind = getActivePortal()): string | null {
  if (typeof window === 'undefined') return null;
  const k = KEYS[portal];
  return localStorage.getItem(k.tenantId) || null;
}

export function getPortalTenantSlug(portal: PortalKind = getActivePortal()): string | null {
  if (typeof window === 'undefined') return null;
  const k = KEYS[portal];
  return localStorage.getItem(k.tenantSlug) || null;
}

export function persistPortalTenant(portal: PortalKind, tenantId?: string | null, tenantSlug?: string | null) {
  if (typeof window === 'undefined') return;
  const keys = KEYS[portal];
  if (tenantId) localStorage.setItem(keys.tenantId, tenantId);
  if (tenantSlug) localStorage.setItem(keys.tenantSlug, tenantSlug);
}

export function persistPortalSession(token: string, user: object) {
  if (typeof window === 'undefined') return;
  const portalUser = user as { role?: string; user_type?: string; tenant_id?: string | null };
  const portal = portalForUser(portalUser);
  const k = KEYS[portal];
  if (portal === 'firm' && getPortalToken(portal) !== token && getPortalTenantId(portal) !== portalUser.tenant_id) {
    endConnectSession();
  }
  if (getPortalTenantId(portal) !== (portalUser.tenant_id ?? null)) {
    localStorage.removeItem(k.tenantId);
    localStorage.removeItem(k.tenantSlug);
  }
  localStorage.setItem(k.token, token);
  localStorage.setItem(k.user, JSON.stringify(user));
  if (portalUser.tenant_id) {
    localStorage.setItem(k.tenantId, portalUser.tenant_id);
  }
}

export function updatePortalStoredUser(user: object) {
  if (typeof window === 'undefined') return;
  const portal = portalForUser(user as { role?: string; user_type?: string });
  localStorage.setItem(KEYS[portal].user, JSON.stringify(user));
}

export function clearPortalSession(portal: PortalKind = getActivePortal()) {
  if (typeof window === 'undefined') return;
  if (portal === 'firm') endConnectSession();
  const k = KEYS[portal];
  localStorage.removeItem(k.token);
  localStorage.removeItem(k.user);
  localStorage.removeItem(k.tenantId);
  localStorage.removeItem(k.tenantSlug);
  const legacyUserRaw = localStorage.getItem('serawit_user');
  if (legacyUserRaw) {
    try {
      const u = JSON.parse(legacyUserRaw);
      if (portalForUser(u) === portal) {
        localStorage.removeItem('serawit_token');
        localStorage.removeItem('serawit_user');
      }
    } catch {
      localStorage.removeItem('serawit_token');
      localStorage.removeItem('serawit_user');
    }
  }
}
