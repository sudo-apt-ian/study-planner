import {
  createDeckSchema,
  updateDeckSchema,
  type CreateDeckInput,
  type DeckWithCounts,
  type UpdateDeckInput,
} from '@study-planner/shared';
import { Router } from 'express';
import { query } from '../db/pool.js';
import { requireAuth } from '../middleware/auth.js';
import { AppError } from '../middleware/errorHandler.js';
import { validateBody } from '../middleware/validate.js';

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
