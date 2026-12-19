import { z } from 'zod';

export const aiTutorModeSchema = z.enum(['explain', 'mnemonic', 'example']);
export type AiTutorMode = z.infer<typeof aiTutorModeSchema>;

export const aiTutorLanguageSchema = z.enum(['en', 'tl']);
export type AiTutorLanguage = z.infer<typeof aiTutorLanguageSchema>;

export const aiProviderSchema = z.enum(['gemini', 'groq']);
export type AiProvider = z.infer<typeof aiProviderSchema>;

export const explainCardSchema = z.object({
  cardId: z.string().uuid(),
  mode: aiTutorModeSchema.default('explain'),
  language: aiTutorLanguageSchema.default('en'),
});

export type ExplainCardInput = z.infer<typeof explainCardSchema>;

export interface AiStatusResponse {
  enabled: boolean;
  providers: AiProvider[];
}

export interface AiExplainCardResponse {
  cardId: string;
  mode: AiTutorMode;
  language: AiTutorLanguage;
  content: string;
  provider: AiProvider;
}

export const feynmanReviewSchema = z.object({
  topic: z.string().trim().min(2, 'Enter a topic or concept (at least 2 characters)').max(200),
  explanation: z
    .string()
    .trim()
    .min(15, 'Write at least a couple of sentences explaining the concept in your own words')
    .max(3000),
  cardId: z.string().uuid().optional(),
  referenceAnswer: z.string().trim().max(2000).optional(),
  language: aiTutorLanguageSchema.default('en'),
});

export type FeynmanReviewInput = z.infer<typeof feynmanReviewSchema>;

export const feynmanSuggestedCardSchema = z.object({
  front: z.string().trim().min(1).max(500),
  back: z.string().trim().min(1).max(1500),
  tags: z.array(z.string().trim().min(1).max(40)).max(5).default(['feynman']),
});

export type FeynmanSuggestedCard = z.infer<typeof feynmanSuggestedCardSchema>;

export const feynmanAiPayloadSchema = z.object({
  score: z.coerce.number().min(0).max(100),
  verdict: z.string().trim().min(1).max(160),
  strengths: z.array(z.string().trim().min(1).max(240)).max(4).default([]),
  gaps: z.array(z.string().trim().min(1).max(240)).max(4).default([]),
  jargonToSimplify: z.array(z.string().trim().min(1).max(80)).max(6).default([]),
  simplifiedVersion: z.string().trim().min(1).max(1500),
  suggestedCards: z.array(feynmanSuggestedCardSchema).max(3).default([]),
});

export type FeynmanAiPayload = z.infer<typeof feynmanAiPayloadSchema>;

export interface FeynmanReviewResponse extends FeynmanAiPayload {
  provider: AiProvider | 'local';
}
