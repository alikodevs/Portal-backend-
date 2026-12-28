import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { httpClient } from '@/services';

export interface Notification {
  id: string;
  type: string;
  title: string;
  description?: string | null;
  link?: string | null;
  read_at?: string | null;
  read: boolean;
  timestamp: Date;
  created_at?: string;
}

export function useRealtimeNotifications(userId?: string, _userType: 'staff' | 'client' = 'client') {
  const qc = useQueryClient();

  const { data: rows = [] } = useQuery({
    queryKey: ['notifications', userId],
    queryFn: () => httpClient.get<any[]>('/notifications'),
    enabled: !!userId,
    refetchInterval: 15000,
  });

  const notifications: Notification[] = (Array.isArray(rows) ? rows : []).map((r: any) => ({
    id: r.id,
    type: r.type || 'status',
    title: r.title,
    description: r.description || '',
    link: r.link || undefined,
    read_at: r.read_at || null,
    read: Boolean(r.read_at),
    created_at: r.created_at,
    timestamp: new Date(r.created_at || Date.now()),
  }));

  const unreadCount = notifications.filter((n) => !n.read).length;

  const markReadMut = useMutation({
    mutationFn: (id: string) => httpClient.patch(`/notifications/${id}/read`),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['notifications', userId] }),
  });

  const markAllMut = useMutation({
    mutationFn: () => httpClient.patch('/notifications/read-all'),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['notifications', userId] }),
  });

  return {
    notifications,
    unreadCount,
    markAsRead: (id: string) => markReadMut.mutate(id),
    markAllAsRead: () => markAllMut.mutate(),
  };
}

export default useRealtimeNotifications;
