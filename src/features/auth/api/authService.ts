import httpClient, { API_BASE_URL } from '@/shared/api';

export function resolveAvatarUrl(avatarUrl?: string | null): string | null {
  if (!avatarUrl) return null;
  if (/^(https?:\/\/|data:|blob:)/i.test(avatarUrl)) return avatarUrl;
  const origin = API_BASE_URL.replace(/\/api\/?$/, '');
  return `${origin}${avatarUrl.startsWith('/') ? '' : '/'}${avatarUrl}`;
}

export interface UserProfile {
  id: string;
  employee_id?: string | null;
  email: string;
  full_name?: string | null;
  phone?: string | null;
  address?: string | null;
  avatar_url?: string | null;
  email_notifications?: boolean;
  role?: string | null;
  permissions?: string[];
  department?: string | null;
  tenant_id?: string | null;
  user_type?: 'staff' | 'client';
  aal?: string;
  assurance_level?: string;
  mfa_enrolled?: boolean;
  mfa_challenge?: boolean;
  user_metadata?: { full_name?: string; [key: string]: unknown };
}

export interface AuthResponse {
  token: string;
  user: UserProfile;
}

export const authService = {
  login: (email: string, password?: string) =>
    httpClient.post<AuthResponse>('/auth/login', { email, password }, { access: 'public' }),

  register: (data: { email: string; password?: string; full_name?: string; role?: string; is_client?: boolean; tenant_id?: string }) =>
    httpClient.post<AuthResponse>('/auth/register', data, { access: 'public' }),

  getGoogleConfig: () =>
    httpClient.get<{
      configured: boolean;
      projectId: string;
      authDomain: string;
      apiKey: string;
      appId?: string;
      storageBucket?: string;
      messagingSenderId?: string;
    }>('/auth/google/config', undefined, { access: 'public' }),

  googleLogin: (idToken: string, portal: 'client' | 'staff' = 'client') =>
    httpClient.post<AuthResponse>('/auth/google', { idToken, portal }, { access: 'public' }),

  getMe: () =>
    httpClient.get<{ user: UserProfile }>('/auth/me'),

  enrollStaff: () =>
    httpClient.post<{ key: string }>('/auth/mfa/enroll', {}, { skipAuthRefresh: true }),

  verifyStaff: (code: string) =>
    httpClient.post<AuthResponse>('/auth/mfa/verify', { code }, { skipAuthRefresh: true }),

  logout: () =>
    httpClient.post<{ success: boolean }>('/auth/logout', {}, { skipAuthRefresh: true }),

  updateProfile: (data: Partial<UserProfile> & { password?: string }) =>
    httpClient.put<{ success?: boolean; user?: UserProfile } & UserProfile>('/auth/profile', data),

  uploadAvatar: (file: File) => {
    const formData = new FormData();
    formData.append('file', file);
    return httpClient.post<{ avatar_url: string; user: UserProfile }>('/auth/avatar', formData);
  },

  forgotPassword: (email: string, user_type?: 'staff' | 'client') =>
    httpClient.post<{ success: boolean; message: string; email?: string }>('/auth/forgot-password', { email, user_type }, { access: 'public' }),

  verifyResetCode: (email: string, code: string) =>
    httpClient.post<{ success: boolean; message: string }>('/auth/verify-reset-code', { email, code }, { access: 'public' }),

  resetPassword: (email: string, code: string, new_password: string) =>
    httpClient.post<{ success: boolean; message: string }>('/auth/reset-password', { email, code, new_password }, { access: 'public' }),
};

export default authService;
