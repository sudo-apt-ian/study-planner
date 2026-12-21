import type { ContributionYearData, StatsOverview } from '@study-planner/shared';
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

export function useContributions(year: number) {
  return useQuery({
    queryKey: ['stats-contributions', year],
    queryFn: async () => {
      return apiFetch<ContributionYearData>(`/stats/contributions?year=${year}`);
    },
  });
}