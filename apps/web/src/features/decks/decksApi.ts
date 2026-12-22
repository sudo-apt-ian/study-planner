import type {
  BulkImportCardsInput,
  Card,
  CreateCardInput,
  CreateDeckInput,
  DeckWithCounts,
  DocumentImportResult,
  UpdateCardInput,
  UpdateDeckInput,
} from '@study-planner/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { apiFetch } from '@/lib/api';

export function useDecks() {
  return useQuery({
    queryKey: ['decks'],
    queryFn: async () => {
      const res = await apiFetch<{ decks: DeckWithCounts[] }>('/decks');
      return res.decks;
    },
  });
}

export function useCreateDeck() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: CreateDeckInput) =>
      apiFetch<{ deck: DeckWithCounts }>('/decks', {
        method: 'POST',
        body: JSON.stringify(input),
      }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['decks'] }),
  });
}

export function useUpdateDeck() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, data }: { id: string; data: UpdateDeckInput }) =>
      apiFetch<{ deck: DeckWithCounts }>(`/decks/${id}`, {
        method: 'PATCH',
        body: JSON.stringify(data),
      }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['decks'] }),
  });
}

export function useDeleteDeck() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => apiFetch<void>(`/decks/${id}`, { method: 'DELETE' }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['decks'] });
      qc.invalidateQueries({ queryKey: ['cards'] });
    },
  });
}

export function useCards(filters: { deckId?: string; tag?: string; q?: string }) {
  const params = new URLSearchParams();
  if (filters.deckId) params.set('deckId', filters.deckId);
  if (filters.tag) params.set('tag', filters.tag);
  if (filters.q) params.set('q', filters.q);
  const qs = params.toString();

  return useQuery({
    queryKey: ['cards', filters],
    queryFn: async () => {
      const res = await apiFetch<{ cards: Card[] }>(`/cards${qs ? `?${qs}` : ''}`);
      return res.cards;
    },
  });
}

export function useCreateCard() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: CreateCardInput) =>
      apiFetch<{ card: Card }>('/cards', {
        method: 'POST',
        body: JSON.stringify(input),
      }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['cards'] });
      qc.invalidateQueries({ queryKey: ['decks'] });
    },
  });
}

export function useUpdateCard() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, data }: { id: string; data: UpdateCardInput }) =>
      apiFetch<{ card: Card }>(`/cards/${id}`, {
        method: 'PATCH',
        body: JSON.stringify(data),
      }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['cards'] });
      qc.invalidateQueries({ queryKey: ['decks'] });
    },
  });
}

export function useDeleteCard() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => apiFetch<void>(`/cards/${id}`, { method: 'DELETE' }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['cards'] });
      qc.invalidateQueries({ queryKey: ['decks'] });
    },
  });
}

export function useBulkImportCards() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: BulkImportCardsInput) =>
      apiFetch<{ importedCount: number; cards: Card[] }>('/cards/import', {
        method: 'POST',
        body: JSON.stringify(input),
      }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['cards'] });
      qc.invalidateQueries({ queryKey: ['decks'] });
    },
  });
}

export interface ImportDocumentInput {
  deckId: string;
  file: File;
  cardCount: number;
  language: 'en' | 'tl';
}

export function useImportDocument() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (input: ImportDocumentInput) => {
      const { deckId, file, cardCount, language } = input;
      const form = new FormData();
      form.append('file', file);
      form.append('cardCount', String(cardCount));
      form.append('language', language);
      return apiFetch<DocumentImportResult>(`/decks/${deckId}/documents`, {
        method: 'POST',
        body: form,
        multipart: true,
      });
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['cards'] });
      qc.invalidateQueries({ queryKey: ['decks'] });
    },
  });
}
