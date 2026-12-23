import { z } from 'zod';

export const registerSchema = z.object({
  name: z.string().trim().min(1, 'Name is required').max(120),
  email: z.string().trim().email('Valid email is required').toLowerCase(),
  password: z.string().min(8, 'Password must be at least 8 characters').max(128),
});

export const loginSchema = z.object({
  email: z.string().trim().email('Valid email is required').toLowerCase(),
  password: z.string().min(1, 'Password is required'),
});

export const updateUserRoleSchema = z.object({
  role: z.enum(['member', 'admin']),
});

export const hexColorSchema = z
  .string()
  .regex(/^#[0-9A-Fa-f]{6}$/, 'Color must be a 6-digit hex code (e.g., #1B6B52)');

export const createDeckSchema = z.object({
  name: z.string().trim().min(1, 'Deck name is required').max(120),
  description: z.string().trim().max(500).optional().nullable(),
  color: hexColorSchema.default('#1B6B52'),
});

export const updateDeckSchema = createDeckSchema.partial().refine(
  (data) => Object.keys(data).length > 0,
  { message: 'At least one field must be provided' },
);

export const tagsSchema = z
  .array(z.string().trim().min(1).max(40))
  .max(10)
  .transform((tags) => [...new Set(tags.map((t) => t.toLowerCase()))]);

export const createCardSchema = z.object({
  deckId: z.string().uuid('Valid deckId is required'),
  front: z.string().trim().min(1, 'Front text is required').max(4000),
  back: z.string().trim().min(1, 'Back text is required').max(4000),
  tags: tagsSchema.default([]),
});

export const updateCardSchema = z
  .object({
    deckId: z.string().uuid().optional(),
    front: z.string().trim().min(1).max(4000).optional(),
    back: z.string().trim().min(1).max(4000).optional(),
    tags: tagsSchema.optional(),
  })
  .refine((data) => Object.keys(data).length > 0, {
    message: 'At least one field must be provided',
  });

export const bulkImportCardsSchema = z.object({
  deckId: z.string().uuid('Valid deckId is required'),
  cards: z
    .array(
      z.object({
        front: z.string().trim().min(1).max(4000),
        back: z.string().trim().min(1).max(4000),
        tags: tagsSchema.default([]),
      }),
    )
    .min(1, 'At least one card is required')
    .max(500, 'Maximum 500 cards per import'),
});

export const generatedDocumentCardsSchema = z.object({
  cards: z
    .array(
      z.object({
        front: z.string().trim().min(1).max(4000),
        back: z.string().trim().min(1).max(4000),
        tags: tagsSchema.default([]),
      }),
    )
    .min(1, 'At least one card is required')
    .max(500, 'Maximum 500 cards'),
});

export type GeneratedDocumentCards = z.infer<typeof generatedDocumentCardsSchema>;

export interface DocumentImportResult {
  importedCount: number;
  provider: 'ai' | 'local';
  textChars: number;
  pages?: number;
  summaryChars?: number;
  summaryProvider?: 'ai' | 'extractive' | 'none';
  summarized: boolean;
  note?: string;
  cards: Array<{ front: string; back: string; tags: string[] }>;
}

export const submitReviewSchema = z.object({
  cardId: z.string().uuid('Valid cardId is required'),
  rating: z.union([z.literal(1), z.literal(2), z.literal(3), z.literal(4)]),
});

export const createStudySessionSchema = z.object({
  deckId: z.string().uuid().nullable().optional(),
  startedAt: z.string().datetime({ offset: true }),
  durationSeconds: z.number().int().min(1).max(14400),
  mode: z.enum(['focus', 'short_break', 'long_break']).default('focus'),
});

export type RegisterInput = z.infer<typeof registerSchema>;
export type LoginInput = z.infer<typeof loginSchema>;
export type CreateDeckInput = z.infer<typeof createDeckSchema>;
export type UpdateDeckInput = z.infer<typeof updateDeckSchema>;
export type CreateCardInput = z.infer<typeof createCardSchema>;
export type UpdateCardInput = z.infer<typeof updateCardSchema>;
export type BulkImportCardsInput = z.infer<typeof bulkImportCardsSchema>;
export type SubmitReviewInput = z.infer<typeof submitReviewSchema>;
export type CreateStudySessionInput = z.infer<typeof createStudySessionSchema>;
