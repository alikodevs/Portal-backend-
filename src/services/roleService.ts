import httpClient from './apiClient';
import type { PermissionKey } from '@/lib/permissions';

export interface CustomRole {
  id: string;
  tenant_id?: string | null;
  key: string;
  name: string;
  description?: string | null;
  permissions: PermissionKey[];
  color: string;
  created_at?: string;
  updated_at?: string;
}

export const roleService = {
  getAll: () =>
    httpClient.get<CustomRole[]>('/roles').then((r) => (Array.isArray(r) ? r : [])),

  create: (payload: {
    name: string;
    description?: string;
    permissions: PermissionKey[];
    color?: string;
  }) => httpClient.post<CustomRole>('/roles', payload),

  update: (
    id: string,
    payload: {
      name?: string;
      description?: string;
      permissions?: PermissionKey[];
      color?: string;
      sync_members?: boolean;
    }
  ) => httpClient.put<CustomRole>(`/roles/${id}`, payload),

  delete: (id: string) => httpClient.delete<{ success: boolean }>(`/roles/${id}`),
};

export default roleService;
