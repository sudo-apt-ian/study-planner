import {
  evaluateReview,
  submitReviewSchema,
  type Card,
  type Review,
  type ReviewCard,
  type ReviewQueueResponse,
  type ReviewResult,
  type ReviewRating,
  type SubmitReviewInput,
} from '@study-planner/shared';
import { Router } from 'express';
import { z } from 'zod';
import { query, withTransaction } from '../db/pool.js';
import { requireAuth } from '../middleware/auth.js';
import { AppError } from '../middleware/errorHandler.js';
import { validateBody } from '../middleware/validate.js';

const CARD_COLUMNS =
  'id, deck_id, front, back, tags, interval_days, ease_factor, repetitions, due_date, created_at, updated_at';

const CARD_SELECT_COLUMNS = CARD_COLUMNS.split(', ')
  .map((column) => `c.${column}`)
  .join(', ');

interface CardRow {
  id: string;
  deck_id: string;
  front: string;
  back: string;
  tags: string[];
  interval_days: number;
  ease_factor: number;
  repetitions: number;
  due_date: Date;
  created_at: Date;
  updated_at: Date;
}

interface ReviewCardRow extends CardRow {
  deck_name: string;
  deck_color: string;
  total_due: number;
}

interface ReviewRow {
  id: string;
  card_id: string;
  rating: number;
  previous_interval: number;
  new_interval: number;
  previous_ease: number;
  new_ease: number;
  reviewed_at: Date;
}

function mapCard(row: CardRow): Card {
  return {
    id: row.id,
    deckId: row.deck_id,
    front: row.front,
    back: row.back,
    tags: row.tags,
    interval: row.interval_days,
    easeFactor: Number(row.ease_factor),
    repetitions: row.repetitions,
    dueDate: row.due_date.toISOString(),
    createdAt: row.created_at.toISOString(),
    updatedAt: row.updated_at.toISOString(),
  };
}

function mapReviewCard(row: ReviewCardRow): ReviewCard {
  return {
    ...mapCard(row),
    deckName: row.deck_name,
    deckColor: row.deck_color,
  };
}

function mapReview(row: ReviewRow): Review {
  return {
    id: row.id,
    cardId: row.card_id,
    rating: row.rating as ReviewRating,
    previousInterval: row.previous_interval,
    newInterval: row.new_interval,
    previousEaseFactor: Number(row.previous_ease),
    newEaseFactor: Number(row.new_ease),
    reviewedAt: row.reviewed_at.toISOString(),
  };
}

export const reviewsRouter = Router();
reviewsRouter.use(requireAuth);

reviewsRouter.get('/queue', async (req, res) => {
  const rawDeckId = req.query.deckId;

  if (rawDeckId !== undefined && typeof rawDeckId !== 'string') {
    throw new AppError(400, 'INVALID_DECK_ID', 'deckId must be a single UUID');
  }

  const deckId = rawDeckId && rawDeckId.length > 0 ? rawDeckId : undefined;

  if (deckId && z.string().uuid().safeParse(deckId).success === false) {
    throw new AppError(400, 'INVALID_DECK_ID', 'Valid deckId is required');
  }

  const { rows } = await query<ReviewCardRow>(
    `SELECT ${CARD_SELECT_COLUMNS},
            d.name AS deck_name,
            d.color AS deck_color,
            COUNT(*) OVER ()::int AS total_due
     FROM cards c
     JOIN decks d ON d.id = c.deck_id AND d.user_id = $1
     WHERE c.due_date <= NOW()
       AND ($2::uuid IS NULL OR c.deck_id = $2)
     ORDER BY c.due_date ASC, c.repetitions ASC, c.created_at ASC
     LIMIT 200`,
    [req.user!.id, deckId ?? null],
  );

  const payload: ReviewQueueResponse = {
    cards: rows.map(mapReviewCard),
    // COUNT(*) OVER () is evaluated before LIMIT, so this is the full match count.
    dueCount: rows[0]?.total_due ?? 0,
  };

  res.json(payload);
});

reviewsRouter.post('/', validateBody(submitReviewSchema), async (req, res) => {
  const { cardId, rating } = req.body as SubmitReviewInput;

  const result = await withTransaction(async (client): Promise<ReviewResult> => {
    const { rows } = await client.query<CardRow>(
      `SELECT ${CARD_SELECT_COLUMNS}
       FROM cards c
       JOIN decks d ON d.id = c.deck_id AND d.user_id = $2
       WHERE c.id = $1
       FOR UPDATE OF c`,
      [cardId, req.user!.id],
    );

    const current = rows[0];
    if (!current) {
      throw new AppError(404, 'CARD_NOT_FOUND', 'Card not found');
    }

    const currentCard = mapCard(current);
    const next = evaluateReview(currentCard, rating);

    const updated = await client.query<CardRow>(
      `UPDATE cards
       SET interval_days = $1,
           ease_factor = $2,
           repetitions = $3,
           due_date = NOW() + ($4 * INTERVAL '1 day')
       WHERE id = $5
       RETURNING ${CARD_COLUMNS}`,
      [next.interval, next.easeFactor, next.repetitions, next.interval, cardId],
    );

    const updatedCard = updated.rows[0];
    if (!updatedCard) {
      throw new AppError(404, 'CARD_NOT_FOUND', 'Card not found');
    }

    const inserted = await client.query<ReviewRow>(
      `INSERT INTO reviews (card_id, user_id, rating, previous_interval, new_interval, previous_ease, new_ease)
       VALUES ($1, $2, $3, $4, $5, $6, $7)
       RETURNING id, card_id, rating, previous_interval, new_interval, previous_ease, new_ease, reviewed_at`,
      [cardId, req.user!.id, rating, currentCard.interval, next.interval, currentCard.easeFactor, next.easeFactor],
    );

    const review = inserted.rows[0];
    if (!review) {
      throw new AppError(500, 'REVIEW_FAILED', 'Could not record review');
    }

    return { card: mapCard(updatedCard), review: mapReview(review) };
  });

  res.json(result);
});