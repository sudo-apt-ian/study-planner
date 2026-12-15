import {
  createStudySessionSchema,
  type CreateStudySessionInput,
  type StudySession,
} from '@study-planner/shared';
import { Router } from 'express';
import { query } from '../db/pool.js';
import { requireAuth } from '../middleware/auth.js';
import { AppError } from '../middleware/errorHandler.js';
import { validateBody } from '../middleware/validate.js';

interface StudySessionRow {
  id: string;
  user_id: string;
  deck_id: string | null;
  started_at: Date;
  duration_seconds: number;
  mode: 'focus' | 'short_break' | 'long_break';
  created_at: Date;
}

function mapSession(row: StudySessionRow): StudySession {
  return {
    id: row.id,
    userId: row.user_id,
    deckId: row.deck_id,
    startedAt: row.started_at.toISOString(),
    durationSeconds: row.duration_seconds,
    mode: row.mode,
    createdAt: row.created_at.toISOString(),
  };
}

export const sessionsRouter = Router();
sessionsRouter.use(requireAuth);

sessionsRouter.get('/', async (req, res) => {
  const limit = Math.min(Math.max(Number(req.query.limit) || 50, 1), 200);
  const { rows } = await query<StudySessionRow>(
    `SELECT id, user_id, deck_id, started_at, duration_seconds, mode, created_at
     FROM study_sessions
     WHERE user_id = $1
     ORDER BY started_at DESC
     LIMIT $2`,
    [req.user!.id, limit],
  );

  res.json({ sessions: rows.map(mapSession) });
});

sessionsRouter.post('/', validateBody(createStudySessionSchema), async (req, res) => {
  const { deckId, startedAt, durationSeconds, mode } = req.body as CreateStudySessionInput;

  if (deckId) {
    const owned = await query<{ id: string }>(
      'SELECT id FROM decks WHERE id = $1 AND user_id = $2',
      [deckId, req.user!.id],
    );
    if (owned.rows.length === 0) {
      throw new AppError(404, 'DECK_NOT_FOUND', 'Deck not found');
    }
  }

  const { rows } = await query<StudySessionRow>(
    `INSERT INTO study_sessions (user_id, deck_id, started_at, duration_seconds, mode)
     VALUES ($1, $2, $3, $4, $5)
     RETURNING id, user_id, deck_id, started_at, duration_seconds, mode, created_at`,
    [req.user!.id, deckId ?? null, startedAt, durationSeconds, mode],
  );

  res.status(201).json({ session: mapSession(rows[0]!) });
});
