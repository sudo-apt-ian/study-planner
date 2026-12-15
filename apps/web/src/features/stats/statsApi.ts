import type { StatsOverview } from '@study-planner/shared';
import { useQuery } from '@tanstack/react-query';
import { apiFetch } from '@/lib/api';

export function useStatsOverview() {
  return useQuery({
    queryKey: ['stats-overview'],
    queryFn: async () => {
      const response = await apiFetch<{ stats: StatsOverview }>('/stats/overview');
      return response.stats;
    },
  });
}