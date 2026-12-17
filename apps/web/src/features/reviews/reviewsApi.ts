import type {
  ReviewCard,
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
      void queryClient.invalidateQueries({ queryKey: ['decks'] });
      void queryClient.invalidateQueries({ queryKey: ['stats'] });
    },
  });
}

export function useUndoReview() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (reviewId: string) =>
      apiFetch<{ card: ReviewCard }>(`/reviews/${reviewId}`, {
        method: 'DELETE',
      }),
    onSuccess: ({ card }) => {
      queryClient.setQueriesData<ReviewQueueResponse>(
        { queryKey: ['review-queue'] },
        (current) => {
          if (!current) return current;
          const withoutDup = current.cards.filter((c) => c.id !== card.id);
          return {
            cards: [card, ...withoutDup],
            dueCount: current.dueCount + 1,
          };
        },
      );
      void queryClient.invalidateQueries({ queryKey: ['decks'] });
      void queryClient.invalidateQueries({ queryKey: ['stats'] });
    },
  });
}
