import { useQuery } from '@tanstack/react-query';
import { dashboardService } from '@/services/dashboardService';
import { useAuthStore } from '@/stores/authStore';

export function useDashboardOverview(timeframe = '30d') {
  const enabled = useAuthStore((state) => state.staffVerified);
  return useQuery({
    queryKey: ['dashboard-overview', timeframe],
    queryFn: ({ signal }) => dashboardService.getOverview(timeframe, signal),
    staleTime: 30_000,
    enabled,
  });
}

export function useDashboardStats() {
  const enabled = useAuthStore((state) => state.staffVerified);
  return useQuery({
    queryKey: ['dashboard-stats'],
    queryFn: ({ signal }) => dashboardService.getStats(signal),
    staleTime: 30_000,
    enabled,
  });
}
