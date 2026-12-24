import {
  createDeckSchema,
  updateDeckSchema,
  type CreateDeckInput,
  type DeckWithCounts,
  type UpdateDeckInput,
} from '@study-planner/shared';
import { Router, type NextFunction, type Request, type Response } from 'express';
import multer from 'multer';
import { env } from '../config/env.js';
import { query, withTransaction } from '../db/pool.js';
import {
  generateDocumentCards,
  summarizeDocumentText,
  SlidingWindowRateLimiter,
} from '../lib/aiClient.js';
import { detectDocument, extractDocumentText } from '../lib/documentParser.js';
import { generateLocalCards } from '../lib/localDocumentCards.js';
import { createExtractiveSummary } from '../lib/summarizeDocument.js';
import { requireAuth } from '../middleware/auth.js';
import { AppError } from '../middleware/errorHandler.js';
import { validateBody } from '../middleware/validate.js';

const documentUploadLimiter = new SlidingWindowRateLimiter(10, 60 * 60_000);
// Vercel Functions support up to 20 MiB with VERCEL_SUPPORT_LARGE_REQUEST_BODY=1.
const MAX_DOCUMENT_BYTES = 10 * 1024 * 1024;
const MAX_INSERTED_CARDS = 200;
const MIN_PDF_SUMMARY_CHARS = 10_000;

const documentUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_DOCUMENT_BYTES, files: 1 },
  fileFilter: (_req, file, callback) => {
    const detection = detectDocument(file.originalname, file.mimetype);
    if (detection.kind === 'unsupported') {
      callback(new AppError(415, 'UNSUPPORTED_FILE_TYPE', detection.message));
      return;
    }
    callback(null, true);
  },
});

interface PdfSummary {
  text: string;
  summarized: boolean;
  summaryChars: number;
  summaryProvider: 'ai' | 'extractive' | 'none';
  note?: string;
}

async function summarizePdfText(
  text: string,
  language: 'en' | 'tl',
  documentName: string,
): Promise<PdfSummary> {
  if (text.length <= MIN_PDF_SUMMARY_CHARS) {
    return {
      text,
      summarized: false,
      summaryChars: text.length,
      summaryProvider: 'none',
    };
  }

  if (env.AI_ENABLED) {
    try {
      const result = await summarizeDocumentText(
        { text, language, documentName },
        {
          geminiApiKey: env.GEMINI_API_KEY,
          geminiModel: env.GEMINI_MODEL,
          groqApiKey: env.GROQ_API_KEY,
          groqModel: env.GROQ_MODEL,
        },
      );
      const summary = result.summary.trim();
      if (summary.length >= 500 && summary.length < text.length) {
        return {
          text: summary,
          summarized: true,
          summaryChars: summary.length,
          summaryProvider: 'ai',
        };
      }
      console.warn(
        `AI document summary was unusable (chars=${summary.length}, source=${text.length}); using extractive summary`,
      );
    } catch (error) {
      console.error('Document AI summarization error, falling back to extractive:', error);
    }
  }

  const summary = createExtractiveSummary(text, MIN_PDF_SUMMARY_CHARS);
  return {
    text: summary,
    summarized: summary !== text,
    summaryChars: summary.length,
    summaryProvider: 'extractive',
    note:
      env.AI_ENABLED && summary !== text
        ? 'Used an extractive summary because AI summarization was unavailable.'
        : 'Used an extractive summary because AI is not configured.',
  };
}

interface DeckRow {
  id: string;
  user_id: string;
  name: string;
  description: string | null;
  color: string;
  created_at: Date;
  updated_at: Date;
  new_count?: string;
  learning_count?: string;
  due_count?: string;
  total_cards?: string;
}

function mapDeck(row: DeckRow): DeckWithCounts {
  return {
    id: row.id,
    userId: row.user_id,
    name: row.name,
    description: row.description,
    color: row.color,
    createdAt: row.created_at.toISOString(),
    updatedAt: row.updated_at.toISOString(),
    newCount: Number(row.new_count ?? 0),
    learningCount: Number(row.learning_count ?? 0),
    dueCount: Number(row.due_count ?? 0),
    totalCards: Number(row.total_cards ?? 0),
  };
}

export const decksRouter = Router();
decksRouter.use(requireAuth);

// Single-query aggregate using PostgreSQL FILTER clauses (avoids N+1 queries)
decksRouter.get('/', async (req, res) => {
  const { rows } = await query<DeckRow>(
    `SELECT
       d.id, d.user_id, d.name, d.description, d.color, d.created_at, d.updated_at,
       COUNT(c.id) AS total_cards,
       COUNT(c.id) FILTER (WHERE c.repetitions = 0 AND c.interval_days = 0) AS new_count,
       COUNT(c.id) FILTER (WHERE c.repetitions > 0 AND c.interval_days < 7) AS learning_count,
       COUNT(c.id) FILTER (WHERE c.due_date <= NOW()) AS due_count
     FROM decks d
     LEFT JOIN cards c ON c.deck_id = d.id
     WHERE d.user_id = $1
     GROUP BY d.id
     ORDER BY d.updated_at DESC`,
    [req.user!.id],
  );

  res.json({ decks: rows.map(mapDeck) });
});

decksRouter.post('/', validateBody(createDeckSchema), async (req, res) => {
  const { name, description, color } = req.body as CreateDeckInput;
  const { rows } = await query<DeckRow>(
    `INSERT INTO decks (user_id, name, description, color)
     VALUES ($1, $2, $3, $4)
     RETURNING id, user_id, name, description, color, created_at, updated_at`,
    [req.user!.id, name, description ?? null, color],
  );

  res.status(201).json({ deck: mapDeck(rows[0]!) });
});

decksRouter.get('/:id', async (req, res) => {
  const { rows } = await query<DeckRow>(
    `SELECT
       d.id, d.user_id, d.name, d.description, d.color, d.created_at, d.updated_at,
       COUNT(c.id) AS total_cards,
       COUNT(c.id) FILTER (WHERE c.repetitions = 0 AND c.interval_days = 0) AS new_count,
       COUNT(c.id) FILTER (WHERE c.repetitions > 0 AND c.interval_days < 7) AS learning_count,
       COUNT(c.id) FILTER (WHERE c.due_date <= NOW()) AS due_count
     FROM decks d
     LEFT JOIN cards c ON c.deck_id = d.id
     WHERE d.id = $1 AND d.user_id = $2
     GROUP BY d.id`,
    [req.params.id, req.user!.id],
  );

  const deck = rows[0];
  if (!deck) {
    throw new AppError(404, 'DECK_NOT_FOUND', 'Deck not found');
  }

  res.json({ deck: mapDeck(deck) });
});

decksRouter.patch('/:id', validateBody(updateDeckSchema), async (req, res) => {
  const updates = req.body as UpdateDeckInput;
  const fields: string[] = [];
  const values: unknown[] = [];

  if (updates.name !== undefined) {
    values.push(updates.name);
    fields.push(`name = $${values.length}`);
  }
  if (updates.description !== undefined) {
    values.push(updates.description);
    fields.push(`description = $${values.length}`);
  }
  if (updates.color !== undefined) {
    values.push(updates.color);
    fields.push(`color = $${values.length}`);
  }

  values.push(req.params.id, req.user!.id);

  const { rows } = await query<DeckRow>(
    `UPDATE decks
     SET ${fields.join(', ')}
     WHERE id = $${values.length - 1} AND user_id = $${values.length}
     RETURNING id, user_id, name, description, color, created_at, updated_at`,
    values,
  );

  const deck = rows[0];
  if (!deck) {
    throw new AppError(404, 'DECK_NOT_FOUND', 'Deck not found');
  }

  res.json({ deck: mapDeck(deck) });
});

interface InsertedCardRow {
  id: string;
  front: string;
  back: string;
  tags: string[];
}

function parseCardCount(value: unknown): number {
  const parsed = Number.parseInt(String(value ?? '20'), 10);
  if (!Number.isFinite(parsed)) return 20;
  return Math.min(MAX_INSERTED_CARDS, Math.max(5, parsed));
}

function normalizeCardText(value: string): string {
  return value.trim().toLowerCase().replace(/\s+/g, ' ');
}

const uploadDocument = (req: Request, res: Response, next: NextFunction) => {
  documentUpload.single('file')(req, res, (error) => {
    if (!error) {
      next();
      return;
    }
    if (error instanceof AppError) {
      next(error);
      return;
    }
    const multerError = error as Error & { code?: string };
    if (multerError.code === 'LIMIT_FILE_SIZE') {
      next(
        new AppError(
          413,
          'FILE_TOO_LARGE',
          `That file is too large. Maximum upload size is ${MAX_DOCUMENT_BYTES / (1024 * 1024)} MB.`,
        ),
      );
      return;
    }
    next(new AppError(400, 'INVALID_FILE', 'Could not read that file.'));
  });
};

async function insertDocumentCards(deckId: string, cards: Array<{ front: string; back: string; tags: string[] }>) {
  return withTransaction(async (client) => {
    const rows: InsertedCardRow[] = [];
    for (const card of cards) {
      const { rows: inserted } = await client.query<InsertedCardRow>(
        `INSERT INTO cards (deck_id, front, back, tags)
         VALUES ($1, $2, $3, $4)
         RETURNING id, front, back, tags`,
        [deckId, card.front, card.back, card.tags],
      );
      rows.push(inserted[0]!);
    }
    return rows;
  });
}

decksRouter.post(
  '/:deckId/documents',
  uploadDocument,
  async (req, res) => {
    const limit = documentUploadLimiter.consume(req.user!.id);
    if (!limit.allowed) {
      res.setHeader('Retry-After', String(limit.retryAfterSeconds));
      throw new AppError(
        429,
        'RATE_LIMITED',
        `Document upload limit reached. Try again in ${limit.retryAfterSeconds}s.`,
      );
    }

    const { rows } = await query<{ id: string }>(
      'SELECT id FROM decks WHERE id = $1 AND user_id = $2',
      [req.params.deckId, req.user!.id],
    );
    if (rows.length === 0) {
      throw new AppError(404, 'DECK_NOT_FOUND', 'Deck not found');
    }

    const file = req.file;
    if (!file) {
      throw new AppError(400, 'FILE_REQUIRED', 'Choose a PDF, .docx, or .pptx file to upload.');
    }

    const cardCount = parseCardCount(req.body.cardCount);
    const language = req.body.language === 'tl' ? 'tl' : 'en';

    const extracted = await extractDocumentText(file.buffer, file.originalname, file.mimetype);
    const text = extracted.text.slice(0, 120_000);
    const pdfSummary =
      extracted.kind === 'pdf'
        ? await summarizePdfText(text, language, file.originalname)
        : undefined;
    const sourceText = pdfSummary?.text ?? text;

    let cards: Array<{ front: string; back: string; tags: string[] }>;
    let provider: 'ai' | 'local';
    const notes: string[] = [];
    if (pdfSummary?.note) notes.push(pdfSummary.note);

    if (env.AI_ENABLED) {
      try {
        const result = await generateDocumentCards(
          {
            text: sourceText,
            cardCount,
            language,
            documentName: file.originalname,
          },
          {
            geminiApiKey: env.GEMINI_API_KEY,
            geminiModel: env.GEMINI_MODEL,
            groqApiKey: env.GROQ_API_KEY,
            groqModel: env.GROQ_MODEL,
          },
        );
        cards = result.cards;
        provider = 'ai';
      } catch (error) {
        console.error('Document AI generation error, falling back to local:', error);
        cards = generateLocalCards(sourceText, cardCount);
        provider = 'local';
        notes.push('AI generation failed; basic cards were used.');
      }
    } else {
      cards = generateLocalCards(sourceText, cardCount);
      provider = 'local';
    }

    const { rows: existing } = await query<{ front: string; back: string }>(
      'SELECT front, back FROM cards WHERE deck_id = $1',
      [req.params.deckId],
    );
    const existingKeys = new Set(
      existing.map((card) => `${normalizeCardText(card.front)}\u0000${normalizeCardText(card.back)}`),
    );

    const uniqueCards = cards.filter((card) => {
      const key = `${normalizeCardText(card.front)}\u0000${normalizeCardText(card.back)}`;
      return !existingKeys.has(key);
    });

    if (uniqueCards.length === 0) {
      throw new AppError(
        422,
        'ALL_CARDS_DUPLICATE',
        'Every card generated from this document already exists in this deck.',
      );
    }

    const inserted = await insertDocumentCards(req.params.deckId, uniqueCards.slice(0, MAX_INSERTED_CARDS));

    res.status(201).json({
      importedCount: inserted.length,
      provider,
      textChars: extracted.text.length,
      summaryChars: pdfSummary?.summaryChars,
      summaryProvider: pdfSummary?.summaryProvider ?? 'none',
      summarized: pdfSummary?.summarized ?? false,
      pages: extracted.pages,
      note: notes.join(' ') || undefined,
      cards: inserted.slice(0, 5).map((card) => ({
        front: card.front,
        back: card.back,
        tags: card.tags,
      })),
    });
  },
);

decksRouter.delete('/:id', async (req, res) => {
  const result = await query('DELETE FROM decks WHERE id = $1 AND user_id = $2', [
    req.params.id,
    req.user!.id,
  ]);

  if (result.rowCount === 0) {
    throw new AppError(404, 'DECK_NOT_FOUND', 'Deck not found');
  }

  res.status(204).send();
});
