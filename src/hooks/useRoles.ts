import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { roleService, type CustomRole } from '@/services/roleService';
import type { PermissionKey } from '@/lib/permissions';

export type { CustomRole };

export function useCustomRoles() {
  return useQuery({
    queryKey: ['custom-roles'],
    queryFn: () => roleService.getAll(),
  });
}

export function useCreateCustomRole() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (payload: {
      name: string;
      description?: string;
      permissions: PermissionKey[];
      color?: string;
    }) => roleService.create(payload),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['custom-roles'] });
    },
  });
}

export function useUpdateCustomRole() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({
      id,
      ...payload
    }: {
      id: string;
      name?: string;
      description?: string;
      permissions?: PermissionKey[];
      color?: string;
      sync_members?: boolean;
    }) => roleService.update(id, payload),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['custom-roles'] });
      qc.invalidateQueries({ queryKey: ['employees'] });
    },
  });
}

export function useDeleteCustomRole() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => roleService.delete(id),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['custom-roles'] });
    },
  });
}
