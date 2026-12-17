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

reviewsRouter.delete('/:id', async (req, res) => {
  const reviewId = req.params.id;
  if (!reviewId || z.string().uuid().safeParse(reviewId).success === false) {
    throw new AppError(400, 'INVALID_REVIEW_ID', 'Valid review ID is required');
  }

  const restored = await withTransaction(async (client): Promise<ReviewCard> => {
    const existing = await client.query<ReviewRow>(
      `SELECT id, card_id, rating, previous_interval, new_interval, previous_ease, new_ease, reviewed_at
       FROM reviews
       WHERE id = $1 AND user_id = $2
       FOR UPDATE`,
      [reviewId, req.user!.id],
    );

    const review = existing.rows[0];
    if (!review) {
      throw new AppError(404, 'REVIEW_NOT_FOUND', 'Review not found');
    }

    const updated = await client.query<CardRow>(
      `UPDATE cards
       SET interval_days = $1,
           ease_factor = $2,
           repetitions = CASE
             WHEN $1 = 0 THEN 0
             WHEN $3 = 1 THEN GREATEST(1, repetitions)
             ELSE GREATEST(0, repetitions - 1)
           END,
           due_date = NOW()
       WHERE id = $4
       RETURNING ${CARD_COLUMNS}`,
      [review.previous_interval, review.previous_ease, review.rating, review.card_id],
    );

    const cardRow = updated.rows[0];
    if (!cardRow) {
      throw new AppError(404, 'CARD_NOT_FOUND', 'Card not found');
    }

    await client.query('DELETE FROM reviews WHERE id = $1 AND user_id = $2', [
      reviewId,
      req.user!.id,
    ]);

    const deckResult = await client.query<{ name: string; color: string }>(
      'SELECT name, color FROM decks WHERE id = $1',
      [cardRow.deck_id],
    );

    return {
      ...mapCard(cardRow),
      deckName: deckResult.rows[0]?.name ?? 'Deck',
      deckColor: deckResult.rows[0]?.color ?? '#1B6B52',
    };
  });

  res.json({ card: restored });
});