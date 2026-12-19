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
