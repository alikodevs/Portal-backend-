import { useEffect, useState, type ReactNode } from 'react';
import { QueryClientProvider } from '@tanstack/react-query';
import { useLocation } from 'react-router-dom';
import { createQueryClient } from '../queryClient';
import { useAuthStore } from '@/stores/authStore';
import { publicTenantSlug } from '@/shared/api/config';

function SessionQueries({ children }: { children: ReactNode }) {
  const [client] = useState(createQueryClient);
  useEffect(() => () => client.clear(), [client]);
  return <QueryClientProvider client={client}>{children}</QueryClientProvider>;
}

export function ScopedQueries({ children }: { children: ReactNode }) {
  const { pathname } = useLocation();
  const user = useAuthStore((state) => state.user);
  const portal = pathname.match(/^\/(app|client|platform)(?:\/|$)/)?.[1] ?? "public";
  const scope = portal === 'platform' ? portal : portal === 'public'
    ? JSON.stringify([portal, publicTenantSlug()])
    : JSON.stringify([portal, user?.tenant_id, user?.id]);
  return <SessionQueries key={scope}>{children}</SessionQueries>;
}
