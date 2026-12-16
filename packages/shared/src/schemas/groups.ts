import { z } from 'zod';
import type { QuizSettings } from '../types/groups.js';

export const createGroupSchema = z.object({
  name: z.string().trim().min(1, 'Group name is required').max(120),
});

export const joinGroupSchema = z.object({
  inviteCode: z.string().trim().min(4).max(32).toUpperCase(),
});

export const customQuizQuestionSchema = z.object({
  prompt: z.string().trim().min(1, 'Question prompt is required').max(500),
  options: z
    .array(z.string().trim().min(1, 'Options are required').max(200))
    .length(4, 'Each question needs exactly four options'),
  correctOption: z.number().int().min(0).max(3),
}).refine(
  (question) => new Set(question.options.map((option) => option.toLowerCase())).size === 4,
  { message: 'Options must be unique' },
);

export const createQuestionBankSchema = customQuizQuestionSchema;

export const quizSettingsSchema = z.object({
  timerSeconds: z.number().int().min(0).max(600).nullable().optional(),
  shuffleQuestions: z.boolean().optional(),
  shuffleOptions: z.boolean().optional(),
  hideLeaderboard: z.boolean().optional(),
  teamsEnabled: z.boolean().optional(),
  teamSize: z.number().int().min(1).max(10).optional(),
  revealDelaySeconds: z.number().int().min(0).max(60).nullable().optional(),
});

export const defaultQuizSettings: QuizSettings = {
  timerSeconds: null,
  shuffleQuestions: false,
  shuffleOptions: false,
  hideLeaderboard: false,
  teamsEnabled: false,
  teamSize: 2,
  revealDelaySeconds: null,
};

export function normalizeQuizSettings(
  input?: Partial<QuizSettings> | null,
): QuizSettings {
  return {
    timerSeconds:
      input?.timerSeconds && input.timerSeconds > 0
        ? Math.min(600, input.timerSeconds)
        : null,
    shuffleQuestions: input?.shuffleQuestions ?? false,
    shuffleOptions: input?.shuffleOptions ?? false,
    hideLeaderboard: input?.hideLeaderboard ?? false,
    teamsEnabled: input?.teamsEnabled ?? false,
    teamSize: input?.teamSize && input.teamSize > 0 ? input.teamSize : 2,
    revealDelaySeconds:
      input?.revealDelaySeconds && input.revealDelaySeconds > 0
        ? Math.min(60, input.revealDelaySeconds)
        : null,
  };
}

export const createQuizSchema = z
  .object({
    deckId: z.string().uuid('Valid deckId is required').optional(),
    customQuestions: z.array(customQuizQuestionSchema).min(1).max(20).optional(),
    bankQuestionIds: z.array(z.string().uuid()).min(1).max(20).optional(),
    title: z.string().trim().min(1).max(120).optional(),
    questionCount: z.number().int().min(1).max(20).optional(),
    settings: quizSettingsSchema.optional(),
  })
  .refine(
    (data) =>
      Boolean(data.deckId) ||
      (data.customQuestions?.length ?? 0) > 0 ||
      (data.bankQuestionIds?.length ?? 0) > 0,
    { message: 'Provide a deck, custom questions, or bank questions', path: ['deckId'] },
  )
  .refine(
    (data) =>
      !data.bankQuestionIds ||
      (!data.deckId && !data.customQuestions),
    {
      message: 'Bank questions cannot be combined with a deck or custom questions',
      path: ['bankQuestionIds'],
    },
  )
  .refine(
    (data) => !data.deckId || !data.customQuestions || data.questionCount !== undefined,
    {
      message: 'Mixed deck + custom quizzes need a total question count',
      path: ['questionCount'],
    },
  );

export const createTemplateSchema = z.object({
  name: z.string().trim().min(1, 'Template name is required').max(120),
});

export const answerQuizSchema = z.object({
  questionId: z.string().uuid('Valid questionId is required'),
  selectedOption: z.number().int().min(0).max(3),
});