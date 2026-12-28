import type { UserProfile } from '../api/authService';
import { portalForUser, type PortalKind } from '@/lib/portalSession';

export function matchesPortal(user: UserProfile | null, portal: PortalKind): boolean {
  if (!user?.id || !user.tenant_id || portalForUser(user) !== portal) return false;
  return portal === 'client' || (user.user_type === 'staff' && Boolean(user.role));
}

// Only call with the identity returned by /auth/me. The server enforces access on each request.
export function hasStaffAssurance(user: UserProfile): boolean {
  return matchesPortal(user, 'firm') && (user.aal ?? user.assurance_level) === 'aal2';
}
