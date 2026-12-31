import { create } from 'zustand';
import { authService, type UserProfile, type AuthResponse } from '../api/authService';
import { hasStaffAssurance, matchesPortal } from './access';
import { signInWithGooglePopup, handleGoogleRedirectResult } from '@/lib/firebase';
import {
  clearPortalSession,
  getActivePortal,
  getPortalToken,
  persistPortalSession,
  portalForUser,
  updatePortalStoredUser,
} from '@/lib/portalSession';
import { expireSession } from '@/lib/sessionCoordinator';

export type User = UserProfile;
export type AuthStatus = 'unknown' | 'checking' | 'authenticated' | 'signed_out' | 'error';

interface AuthState {
  user: User | null;
  token: string | null;
  loading: boolean;
  status: AuthStatus;
  staffVerified: boolean;
  verifyStaff: (code: string) => Promise<void>;
  isStaff: boolean;
  isClient: boolean;
  signIn: (email: string, password?: string) => Promise<{ error: Error | null }>;
  signUp: (email: string, password?: string, fullName?: string, role?: string) => Promise<{ error: Error | null }>;
  signInWithGoogle: (portal?: 'client' | 'staff') => Promise<{ error: Error | null }>;
  signOut: () => Promise<void>;
  clearSession: () => void;
  cancelPending: () => void;
  setUser: (user: User | null) => void;
  initAuth: () => Promise<void>;
}

function anonymous(status: Exclude<AuthStatus, 'authenticated'>) {
  return {
    user: null, token: null, status, isStaff: false, isClient: false, staffVerified: false,
    loading: status === 'unknown' || status === 'checking',
  };
}

export const useAuthStore = create<AuthState>((set, get) => {
  let revision = 0;

  function authenticated({ token, user }: AuthResponse, verified: boolean) {
    const portal = portalForUser(user);
    if (!token || !matchesPortal(user, portal)) throw new Error('Incomplete portal identity');
    persistPortalSession(token, user);
    set({
      user, token, loading: false, status: 'authenticated',
      isStaff: portal === 'firm', isClient: portal === 'client',
      staffVerified: verified && hasStaffAssurance(user),
    });
  }

  async function authenticate(login: () => Promise<AuthResponse>) {
    const attempt = ++revision;
    set(anonymous('checking'));
    try {
      const result = await login();
      if (attempt !== revision) throw new Error('Sign-in was superseded');
      authenticated(result, false);
      return { error: null };
    } catch (error) {
      if (attempt === revision) set(anonymous('error'));
      return { error: error instanceof Error ? error : new Error('Sign-in failed') };
    }
  }

  return {
    ...anonymous('unknown'),

    setUser: (updated) => {
      if (!updated) return get().clearSession();
      const { user } = get();
      if (!user || updated.id !== user.id || updated.tenant_id !== user.tenant_id) return;
      // Profile forms can edit display fields only. Never grant roles or assurance through a form.
      const next = { ...user, full_name: updated.full_name, phone: updated.phone, address: updated.address,
        avatar_url: updated.avatar_url, email_notifications: updated.email_notifications };
      updatePortalStoredUser(next);
      set({ user: next });
    },

    cancelPending: () => { revision++; },
    clearSession: () => {
      revision++;
      set(anonymous('signed_out'));
    },

    initAuth: async () => {
      const attempt = ++revision;
      const portal = getActivePortal();
      const token = getPortalToken(portal);
      const stale = () => attempt !== revision || portal !== getActivePortal() || getPortalToken(portal) !== token;
      set(anonymous('checking'));
      try {
        if (!token) {
          const redirect = await handleGoogleRedirectResult();
          if (stale()) return;
          if (!redirect) return set(anonymous('signed_out'));
          const result = await authService.googleLogin(redirect.idToken, 'client');
          if (!stale()) authenticated(result, false);
          return;
        }

        const { user } = await authService.getMe();
        if (stale()) return;
        if (!matchesPortal(user, portal)) {
          clearPortalSession(portal);
          return set(anonymous('signed_out'));
        }
        authenticated({ user, token }, true);
      } catch {
        if (attempt !== revision || portal !== getActivePortal()) return;
        set(anonymous(getPortalToken(portal) ? 'error' : 'signed_out'));
      }
    },

    verifyStaff: async (code) => {
      const { token, user } = get();
      const attempt = revision;
      if (!token || !user?.mfa_challenge || !get().isStaff) throw new Error('Sign in again to continue.');
      const verified = await authService.verifyStaff(code);
      if (attempt !== revision || getActivePortal() !== 'firm' || token !== getPortalToken('firm')) return;
      if (!verified.token || verified.user?.id !== user.id || verified.user?.tenant_id !== user.tenant_id ||
          !hasStaffAssurance(verified.user)) throw new Error('The server could not confirm this staff session.');
      persistPortalSession(verified.token, verified.user);
      await get().initAuth();
    },

    signIn: (email, password) => authenticate(() => authService.login(email, password)),
    signUp: (email, password, fullName) =>
      authenticate(() => authService.register({ email, password, full_name: fullName })),
    signInWithGoogle: (portal = 'client') => authenticate(async () => {
      const { idToken } = await signInWithGooglePopup();
      return authService.googleLogin(idToken, portal);
    }),

    signOut: async () => {
      const portal = portalForUser(get().user);
      const token = getPortalToken(portal);
      // Snapshot the bearer before clearing local access. A slow logout must never erase a newer session.
      const logout = token && portal === getActivePortal() ? authService.logout() : undefined;
      get().clearSession();
      expireSession(portal);
      await logout?.catch(() => undefined);
    },
  };
});

export default useAuthStore;
