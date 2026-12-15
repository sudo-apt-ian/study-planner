import { z } from 'zod';

export const createGroupSchema = z.object({
  name: z.string().trim().min(1, 'Group name is required').max(120),
});

export const joinGroupSchema = z.object({
  inviteCode: z.string().trim().min(4).max(32).toUpperCase(),
});

export const createQuizSchema = z.object({
  deckId: z.string().uuid('Valid deckId is required'),
  title: z.string().trim().min(1).max(120).optional(),
  questionCount: z.number().int().min(1).max(20).default(5),
});

export const answerQuizSchema = z.object({
  questionId: z.string().uuid('Valid questionId is required'),
  selectedOption: z.number().int().min(0).max(3),
});