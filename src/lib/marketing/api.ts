import { API_BASE_URL, ApiError, request } from '@/shared/api';

export { ApiError };
export const API_URL = (import.meta.env.VITE_API_URL || API_BASE_URL).replace(/\/$/, '');
export const PREVIEW = import.meta.env.VITE_PREVIEW === 'true';

export async function api<T = unknown>(path: string, init: { method?: string; body?: unknown } = {}): Promise<T> {
  if (PREVIEW) throw new ApiError('Sign-in is unavailable in the website preview.', 0);
  try {
    return await request<T>(path, {
      method: init.method ?? 'GET',
      data: init.body,
      access: 'public',
    }, API_URL);
  } catch (error) {
    if (error instanceof ApiError) throw error;
    throw new ApiError('We could not reach Practice Portal. Check your connection and try again.', 0);
  }
}
