import {
  bulkImportCardsSchema,
  createCardSchema,
  updateCardSchema,
  type BulkImportCardsInput,
  type Card,
  type CreateCardInput,
  type UpdateCardInput,
} from '@study-planner/shared';
import { Router } from 'express';
import { query, withTransaction } from '../db/pool.js';
import { requireAuth } from '../middleware/auth.js';
import { AppError } from '../middleware/errorHandler.js';
import { validateBody } from '../middleware/validate.js';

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

async function assertDeckOwnership(deckId: string, userId: string): Promise<void> {
  const { rows } = await query<{ id: string }>(
    'SELECT id FROM decks WHERE id = $1 AND user_id = $2',
    [deckId, userId],
  );
  if (rows.length === 0) {
    throw new AppError(404, 'DECK_NOT_FOUND', 'Deck not found');
  }
}

export const cardsRouter = Router();
cardsRouter.use(requireAuth);

cardsRouter.get('/', async (req, res) => {
  const deckId = typeof req.query.deckId === 'string' ? req.query.deckId : undefined;
  const tag = typeof req.query.tag === 'string' ? req.query.tag.trim().toLowerCase() : undefined;
  const search = typeof req.query.q === 'string' ? req.query.q.trim() : undefined;

  const conditions: string[] = ['d.user_id = $1'];
  const params: unknown[] = [req.user!.id];

  if (deckId) {
    params.push(deckId);
    conditions.push(`c.deck_id = $${params.length}`);
  }
  if (tag) {
    params.push(tag);
    conditions.push(`$${params.length} = ANY(c.tags)`);
  }
  if (search) {
    params.push(`%${search}%`);
    conditions.push(`(c.front ILIKE $${params.length} OR c.back ILIKE $${params.length})`);
  }

  const { rows } = await query<CardRow>(
    `SELECT c.id, c.deck_id, c.front, c.back, c.tags, c.interval_days, c.ease_factor,
            c.repetitions, c.due_date, c.created_at, c.updated_at
     FROM cards c
     JOIN decks d ON d.id = c.deck_id
     WHERE ${conditions.join(' AND ')}
     ORDER BY c.created_at DESC`,
    params,
  );

  res.json({ cards: rows.map(mapCard) });
});

cardsRouter.post('/', validateBody(createCardSchema), async (req, res) => {
  const { deckId, front, back, tags } = req.body as CreateCardInput;
  await assertDeckOwnership(deckId, req.user!.id);

  const { rows } = await query<CardRow>(
    `INSERT INTO cards (deck_id, front, back, tags)
     VALUES ($1, $2, $3, $4)
     RETURNING id, deck_id, front, back, tags, interval_days, ease_factor,
               repetitions, due_date, created_at, updated_at`,
    [deckId, front, back, tags],
  );

  res.status(201).json({ card: mapCard(rows[0]!) });
});

cardsRouter.post('/import', validateBody(bulkImportCardsSchema), async (req, res) => {
  const { deckId, cards } = req.body as BulkImportCardsInput;
  await assertDeckOwnership(deckId, req.user!.id);

  const inserted = await withTransaction(async (client) => {
    const results: CardRow[] = [];
    for (const card of cards) {
      const { rows } = await client.query<CardRow>(
        `INSERT INTO cards (deck_id, front, back, tags)
         VALUES ($1, $2, $3, $4)
         RETURNING id, deck_id, front, back, tags, interval_days, ease_factor,
                   repetitions, due_date, created_at, updated_at`,
        [deckId, card.front, card.back, card.tags],
      );
      results.push(rows[0]!);
    }
    return results;
  });

  res.status(201).json({
    importedCount: inserted.length,
    cards: inserted.map(mapCard),
  });
});

cardsRouter.patch('/:id', validateBody(updateCardSchema), async (req, res) => {
  const updates = req.body as UpdateCardInput;

  if (updates.deckId) {
    await assertDeckOwnership(updates.deckId, req.user!.id);
  }

  const fields: string[] = [];
  const values: unknown[] = [];

  if (updates.deckId !== undefined) {
    values.push(updates.deckId);
    fields.push(`deck_id = $${values.length}`);
  }
  if (updates.front !== undefined) {
    values.push(updates.front);
    fields.push(`front = $${values.length}`);
  }
  if (updates.back !== undefined) {
    values.push(updates.back);
    fields.push(`back = $${values.length}`);
  }
  if (updates.tags !== undefined) {
    values.push(updates.tags);
    fields.push(`tags = $${values.length}`);
  }

  values.push(req.params.id, req.user!.id);

  const { rows } = await query<CardRow>(
    `UPDATE cards c
     SET ${fields.join(', ')}
     FROM decks d
     WHERE c.id = $${values.length - 1}
       AND c.deck_id = d.id
       AND d.user_id = $${values.length}
     RETURNING c.id, c.deck_id, c.front, c.back, c.tags, c.interval_days, c.ease_factor,
               c.repetitions, c.due_date, c.created_at, c.updated_at`,
    values,
  );

  const card = rows[0];
  if (!card) {
    throw new AppError(404, 'CARD_NOT_FOUND', 'Card not found');
  }

  res.json({ card: mapCard(card) });
});

cardsRouter.delete('/:id', async (req, res) => {
  const result = await query(
    `DELETE FROM cards c
     USING decks d
     WHERE c.id = $1 AND c.deck_id = d.id AND d.user_id = $2`,
    [req.params.id, req.user!.id],
  );

  if (result.rowCount === 0) {
    throw new AppError(404, 'CARD_NOT_FOUND', 'Card not found');
  }

  res.status(204).send();
});
