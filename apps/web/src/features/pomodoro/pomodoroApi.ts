import type { CreateStudySessionInput, StudySession } from '@study-planner/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { apiFetch } from '@/lib/api';

export function useStudySessions(limit = 50) {
  return useQuery({
    queryKey: ['sessions', limit],
    queryFn: async () => {
      const response = await apiFetch<{ sessions: StudySession[] }>(`/sessions?limit=${limit}`);
      return response.sessions;
    },
  });
}

export function useLogStudySession() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (input: CreateStudySessionInput) =>
      apiFetch<{ session: StudySession }>('/sessions', {
        method: 'POST',
        body: JSON.stringify(input),
      }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['sessions'] }),
  });
}