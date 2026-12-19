import type {
  AiExplainCardResponse,
  AiStatusResponse,
  ExplainCardInput,
  FeynmanReviewInput,
  FeynmanReviewResponse,
} from '@study-planner/shared';
import { useMutation, useQuery } from '@tanstack/react-query';
import { apiFetch } from '@/lib/api';

export function useAiStatus() {
  return useQuery({
    queryKey: ['ai', 'status'],
    queryFn: () => apiFetch<AiStatusResponse>('/ai/status'),
    staleTime: 5 * 60_000,
    retry: false,
  });
}

export function useExplainCard() {
  return useMutation({
    mutationFn: (payload: ExplainCardInput) =>
      apiFetch<AiExplainCardResponse>('/ai/explain-card', {
        method: 'POST',
        body: JSON.stringify(payload),
      }),
  });
}

export function useFeynmanReview() {
  return useMutation({
    mutationFn: (payload: FeynmanReviewInput) =>
      apiFetch<FeynmanReviewResponse>('/ai/feynman-review', {
        method: 'POST',
        body: JSON.stringify(payload),
      }),
  });
}
