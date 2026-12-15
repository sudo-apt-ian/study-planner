import { Router } from 'express';
import { requireAuth } from '../middleware/auth.js';
import { query } from '../db/pool.js';

interface NotificationRow {
  id: string;
  type: string;
  title: string;
  body: string;
  created_at: Date;
  read_at: Date | null;
}

function mapNotification(row: NotificationRow) {
  return {
    id: row.id,
    type: row.type,
    title: row.title,
    body: row.body,
    createdAt: row.created_at.toISOString(),
    readAt: row.read_at?.toISOString() ?? null,
  };
}

export const notificationsRouter = Router();

notificationsRouter.get('/', requireAuth, async (req, res) => {
  const { rows } = await query<NotificationRow>(
    `SELECT id, type, title, body, created_at, read_at
     FROM notifications
     WHERE user_id = $1
     ORDER BY created_at DESC
     LIMIT 30`,
    [req.user!.id],
  );
  const [{ rows: unreadRows }] = await Promise.all([
    query<{ count: number }>(
      `SELECT COUNT(*)::int AS count
       FROM notifications
       WHERE user_id = $1 AND read_at IS NULL`,
      [req.user!.id],
    ),
  ]);
  res.json({
    notifications: rows.map(mapNotification),
    unreadCount: unreadRows[0]?.count ?? 0,
  });
});

notificationsRouter.post('/read-all', requireAuth, async (req, res) => {
  await query(
    `UPDATE notifications
     SET read_at = NOW()
     WHERE user_id = $1 AND read_at IS NULL`,
    [req.user!.id],
  );
  res.json({ unreadCount: 0 });
});

notificationsRouter.post('/:id/read', requireAuth, async (req, res) => {
  const { rows } = await query<NotificationRow>(
    `UPDATE notifications
     SET read_at = COALESCE(read_at, NOW())
     WHERE id = $1 AND user_id = $2
     RETURNING id, type, title, body, created_at, read_at`,
    [req.params.id, req.user!.id],
  );
  const row = rows[0];
  if (!row) {
    res.status(404).json({ error: 'NOT_FOUND', message: 'Notification not found' });
    return;
  }
  res.json({ notification: mapNotification(row) });
});