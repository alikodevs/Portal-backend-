import { useQuery } from '@tanstack/react-query';
import { practiceService } from '@/services';
import { useAuth } from '@/hooks/useAuth';
import { useTenant } from '@/contexts/TenantContext';

export function useSuiteConfiguration() {
  const { user } = useAuth();
  const { tenant } = useTenant();

  return useQuery({
    queryKey: ['suite-configuration', tenant?.id, user?.id],
    queryFn: async () => {
      return await practiceService.getConfiguration();
    },
  });
}

