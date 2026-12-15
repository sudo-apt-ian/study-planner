import type {
  ReviewQueueResponse,
  ReviewResult,
  SubmitReviewInput,
} from '@study-planner/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { apiFetch } from '@/lib/api';

export function useReviewQueue(deckId?: string | null) {
  const params = new URLSearchParams();
  if (deckId) params.set('deckId', deckId);
  const queryString = params.toString();

  return useQuery({
    queryKey: ['review-queue', deckId ?? 'all'],
    queryFn: async () => {
      const response = await apiFetch<ReviewQueueResponse>(
        `/reviews/queue${queryString ? `?${queryString}` : ''}`,
      );
      return response;
    },
  });
}

export function useSubmitReview() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (input: SubmitReviewInput) =>
      apiFetch<ReviewResult>('/reviews', {
        method: 'POST',
        body: JSON.stringify(input),
      }),
    onSuccess: (_result, variables) => {
      // Remove the reviewed card so the session advances without a refetch.
      // The server moves the card to its next due date, so it will not reappear.
      queryClient.setQueriesData<ReviewQueueResponse>(
        { queryKey: ['review-queue'] },
        (current) => {
          if (!current) return current;
          return {
            cards: current.cards.filter((card) => card.id !== variables.cardId),
            dueCount: Math.max(0, current.dueCount - 1),
          };
        },
      );
    },
  });
}