import {
  useMutation,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query';
import type {
  GroupDetail,
  GroupQuestionBankItem,
  GroupQuiz,
  GroupSummary,
  QuizAnswer,
  AddMissedResult,
  QuizLeaderboardEntry,
  QuizState,
  QuizTemplate,
  QuizSettings,
  QuizResults,
} from '@study-planner/shared';
import { apiFetch } from '@/lib/api';

export const groupKeys = {
  all: ['groups'] as const,
  lists: () => [...groupKeys.all, 'list'] as const,
  detail: (groupId: string) => [...groupKeys.all, 'detail', groupId] as const,
  quizzes: (groupId: string) => [...groupKeys.all, 'quizzes', groupId] as const,
  quiz: (groupId: string, quizId: string) =>
    [...groupKeys.all, 'quiz', groupId, quizId] as const,
  templates: (groupId: string) => [...groupKeys.all, 'templates', groupId] as const,
  questionBank: (groupId: string) => [...groupKeys.all, 'question-bank', groupId] as const,
};

export function useGroups() {
  return useQuery({
    queryKey: groupKeys.lists(),
    queryFn: async () => {
      const res = await apiFetch<{ groups: GroupSummary[] }>('/groups');
      return res.groups;
    },
  });
}

export function useCreateGroup() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (name: string) =>
      apiFetch<GroupDetail>('/groups', {
        method: 'POST',
        body: JSON.stringify({ name }),
      }),
    onSuccess: () => qc.invalidateQueries({ queryKey: groupKeys.lists() }),
  });
}

export function useJoinGroup() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (inviteCode: string) =>
      apiFetch<GroupDetail>('/groups/join', {
        method: 'POST',
        body: JSON.stringify({ inviteCode }),
      }),
    onSuccess: () => qc.invalidateQueries({ queryKey: groupKeys.lists() }),
  });
}

export function useGroup(groupId: string | undefined) {
  return useQuery({
    queryKey: groupKeys.detail(groupId ?? 'none'),
    queryFn: async () => {
      const res = await apiFetch<GroupDetail>(`/groups/${groupId}`);
      return res;
    },
    enabled: Boolean(groupId),
  });
}

export function useGroupQuizzes(groupId: string | undefined) {
  return useQuery({
    queryKey: groupKeys.quizzes(groupId ?? 'none'),
    queryFn: async () => {
      const res = await apiFetch<{ quizzes: GroupQuiz[] }>(
        `/groups/${groupId}/quizzes`,
      );
      return res.quizzes;
    },
    enabled: Boolean(groupId),
  });
}

export function useReplayQuiz(groupId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (quizId: string) => {
      const res = await apiFetch<{ quiz: GroupQuiz }>(
        `/groups/${groupId}/quizzes/${quizId}/replay`,
        { method: 'POST' },
      );
      return res;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: groupKeys.quizzes(groupId) });
    },
  });
}

export function useQuizState(groupId: string, quizId: string, enabled = true) {
  return useQuery({
    queryKey: groupKeys.quiz(groupId, quizId),
    queryFn: async () => {
      return apiFetch<QuizState>(`/groups/${groupId}/quizzes/${quizId}`);
    },
    enabled: enabled && Boolean(groupId && quizId),
    staleTime: 1_000,
    refetchIntervalInBackground: false,
    refetchInterval: (query) => {
      if (document.visibilityState !== 'visible') return false;
      const status = query.state.data?.quiz.status;
      if (status === 'active') return 2_000;
      if (status === 'lobby') return 3_000;
      return false;
    },
  });
}

export function useQuizResults(
  groupId: string,
  quizId: string,
  enabled = true,
) {
  return useQuery({
    queryKey: [...groupKeys.all, 'results', groupId, quizId] as const,
    queryFn: async () => {
      const res = await apiFetch<QuizResults>(
        `/groups/${groupId}/quizzes/${quizId}/results`,
      );
      return res;
    },
    enabled: enabled && Boolean(groupId && quizId),
    staleTime: 30_000,
  });
}

export interface CreateQuizInput {
  deckId?: string;
  customQuestions?: Array<{
    prompt: string;
    options: string[];
    correctOption: number;
  }>;
  bankQuestionIds?: string[];
  questionCount?: number;
  title?: string;
  settings?: QuizSettings;
}

export function useCreateQuiz(groupId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: CreateQuizInput) =>
      apiFetch<{ quiz: GroupQuiz }>(`/groups/${groupId}/quizzes`, {
        method: 'POST',
        body: JSON.stringify(input),
      }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: groupKeys.quizzes(groupId) });
    },
  });
}

export interface CustomQuizInput {
  customQuestions: Array<{
    prompt: string;
    options: string[];
    correctOption: number;
  }>;
  title?: string;
  settings?: QuizSettings;
}

export function useCreateCustomQuiz(groupId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: CreateQuizInput) =>
      apiFetch<{ quiz: GroupQuiz }>(`/groups/${groupId}/quizzes`, {
        method: 'POST',
        body: JSON.stringify(input),
      }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: groupKeys.quizzes(groupId) });
    },
  });
}

export function useCreateMixedQuiz(groupId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: CreateQuizInput) =>
      apiFetch<{ quiz: GroupQuiz }>(`/groups/${groupId}/quizzes`, {
        method: 'POST',
        body: JSON.stringify(input),
      }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: groupKeys.quizzes(groupId) });
    },
  });
}

export function useGroupQuestionBank(groupId: string | undefined) {
  return useQuery({
    queryKey: groupKeys.questionBank(groupId ?? 'none'),
    queryFn: async () => {
      const res = await apiFetch<{ questions: GroupQuestionBankItem[] }>(
        `/groups/${groupId}/question-bank`,
      );
      return res.questions;
    },
    enabled: Boolean(groupId),
  });
}

export interface CreateQuestionBankInput {
  prompt: string;
  options: string[];
  correctOption: number;
}

export function useAddGroupQuestionBankItem(groupId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: CreateQuestionBankInput) =>
      apiFetch<{ question: GroupQuestionBankItem }>(
        `/groups/${groupId}/question-bank`,
        {
          method: 'POST',
          body: JSON.stringify(input),
        },
      ),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: groupKeys.questionBank(groupId) });
    },
  });
}

export function useDeleteGroupQuestionBankItem(groupId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (itemId: string) =>
      apiFetch<void>(`/groups/${groupId}/question-bank/${itemId}`, {
        method: 'DELETE',
      }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: groupKeys.questionBank(groupId) });
    },
  });
}

export function useGroupTemplates(groupId: string | undefined) {
  return useQuery({
    queryKey: groupKeys.templates(groupId ?? 'none'),
    queryFn: async () => {
      const res = await apiFetch<{ templates: QuizTemplate[] }>(
        `/groups/${groupId}/templates`,
      );
      return res.templates;
    },
    enabled: Boolean(groupId),
  });
}

export function useSaveTemplate(groupId: string, quizId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: { name: string }) =>
      apiFetch<{ template: QuizTemplate }>(
        `/groups/${groupId}/quizzes/${quizId}/template`,
        {
          method: 'POST',
          body: JSON.stringify(input),
        },
      ),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: groupKeys.templates(groupId) });
    },
  });
}

export function useSetQuizReady(groupId: string, quizId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (ready: boolean) =>
      apiFetch<{ ready: boolean; readyCount: number; memberCount: number }>(
        `/groups/${groupId}/quizzes/${quizId}/ready`,
        { method: ready ? 'POST' : 'DELETE' },
      ),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: groupKeys.quiz(groupId, quizId) });
      qc.invalidateQueries({ queryKey: groupKeys.detail(groupId) });
    },
  });
}

export function useUseTemplate(groupId: string, templateId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: () =>
      apiFetch<{ quiz: GroupQuiz }>(
        `/groups/${groupId}/templates/${templateId}/use`,
        { method: 'POST' },
      ),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: groupKeys.quizzes(groupId) });
    },
  });
}

export function useStartQuiz(groupId: string, quizId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: () =>
      apiFetch<QuizState>(`/groups/${groupId}/quizzes/${quizId}/start`, {
        method: 'POST',
      }),
    onSuccess: (state) => {
      qc.setQueryData(groupKeys.quiz(groupId, quizId), state);
      qc.invalidateQueries({ queryKey: groupKeys.quizzes(groupId) });
    },
  });
}

export function useAnswerQuiz(groupId: string, quizId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: { questionId: string; selectedOption: number }) =>
      apiFetch<{ answer: QuizAnswer; leaderboard: QuizLeaderboardEntry[] }>(
        `/groups/${groupId}/quizzes/${quizId}/answer`,
        {
          method: 'POST',
          body: JSON.stringify(input),
        },
      ),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: groupKeys.quiz(groupId, quizId) });
    },
  });
}

export function useNextQuiz(groupId: string, quizId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: () =>
      apiFetch<QuizState>(`/groups/${groupId}/quizzes/${quizId}/next`, {
        method: 'POST',
      }),
    onSuccess: (state) => {
      qc.setQueryData(groupKeys.quiz(groupId, quizId), state);
      qc.invalidateQueries({ queryKey: groupKeys.quizzes(groupId) });
    },
  });
}

export function useFinishQuiz(groupId: string, quizId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: () =>
      apiFetch<QuizState>(`/groups/${groupId}/quizzes/${quizId}/finish`, {
        method: 'POST',
      }),
    onSuccess: (state) => {
      qc.setQueryData(groupKeys.quiz(groupId, quizId), state);
      qc.invalidateQueries({ queryKey: groupKeys.quizzes(groupId) });
    },
  });
}

export function useAddMissed(groupId: string, quizId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: () =>
      apiFetch<AddMissedResult>(
        `/groups/${groupId}/quizzes/${quizId}/review/add-missed`,
        { method: 'POST' },
      ),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: groupKeys.quiz(groupId, quizId) });
    },
  });
}

export function useLeaveGroup(groupId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: () =>
      apiFetch<{ left: boolean }>(`/groups/${groupId}/leave`, {
        method: 'DELETE',
      }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: groupKeys.lists() });
      qc.removeQueries({ queryKey: groupKeys.detail(groupId) });
    },
  });
}