import { updateUserRoleSchema } from '@study-planner/shared';
import { Router } from 'express';
import { z } from 'zod';
import { query } from '../db/pool.js';
import { requireAdmin, requireAuth } from '../middleware/auth.js';
import { AppError } from '../middleware/errorHandler.js';
import { validateBody } from '../middleware/validate.js';

interface AdminUserRow {
  id: string;
  email: string;
  name: string;
  role: 'member' | 'admin';
  created_at: Date;
}

function mapAdminUser(user: AdminUserRow) {
  return {
    id: user.id,
    email: user.email,
    name: user.name,
    role: user.role,
    createdAt: user.created_at.toISOString(),
  };
}

export const adminRouter = Router();

adminRouter.use(requireAuth, requireAdmin);

adminRouter.get('/users', async (_req, res) => {
  const { rows } = await query<AdminUserRow>(
    'SELECT id, email, name, role, created_at FROM users ORDER BY created_at DESC',
  );
  res.json({ users: rows.map(mapAdminUser) });
});

adminRouter.patch(
  '/users/:id/role',
  validateBody(updateUserRoleSchema),
  async (req, res) => {
    const targetId = req.params.id;
    if (!z.string().uuid().safeParse(targetId).success) {
      throw new AppError(400, 'INVALID_ID', 'Valid user id is required');
    }

    const { rows } = await query<AdminUserRow>(
      'SELECT id, email, name, role, created_at FROM users WHERE id = $1',
      [targetId],
    );
    const target = rows[0];
    if (!target) {
      throw new AppError(404, 'USER_NOT_FOUND', 'User not found');
    }

    const nextRole = req.body.role as 'member' | 'admin';
    if (target.role === 'admin' && nextRole === 'member') {
      const { rows: adminRows } = await query<{ count: number }>(
        'SELECT COUNT(*)::int AS count FROM users WHERE role = $1',
        ['admin'],
      );
      if ((adminRows[0]?.count ?? 0) <= 1) {
        throw new AppError(409, 'LAST_ADMIN', 'Cannot remove the last admin');
      }
    }

    const { rows: updatedRows } = await query<AdminUserRow>(
      'UPDATE users SET role = $1 WHERE id = $2 RETURNING id, email, name, role, created_at',
      [nextRole, targetId],
    );
    const updated = updatedRows[0];
    if (!updated) {
      throw new AppError(404, 'USER_NOT_FOUND', 'User not found');
    }
    res.json({ user: mapAdminUser(updated) });
  },
);

adminRouter.delete('/users/:id', async (req, res) => {
  const targetId = req.params.id;
  if (!z.string().uuid().safeParse(targetId).success) {
    throw new AppError(400, 'INVALID_ID', 'Valid user id is required');
  }

  const { rows } = await query<AdminUserRow>(
    'SELECT id, email, name, role, created_at FROM users WHERE id = $1',
    [targetId],
  );
  const target = rows[0];
  if (!target) {
    throw new AppError(404, 'USER_NOT_FOUND', 'User not found');
  }

  if (target.id === req.user!.id) {
    throw new AppError(409, 'SELF_DELETE', 'You cannot delete your own account');
  }

  if (target.role === 'admin') {
    const { rows: adminRows } = await query<{ count: number }>(
      'SELECT COUNT(*)::int AS count FROM users WHERE role = $1',
      ['admin'],
    );
    if ((adminRows[0]?.count ?? 0) <= 1) {
      throw new AppError(409, 'LAST_ADMIN', 'Cannot remove the last admin');
    }
  }

  const { rows: deletedRows } = await query<AdminUserRow>(
    'DELETE FROM users WHERE id = $1 RETURNING id, email, name, role, created_at',
    [targetId],
  );
  const deleted = deletedRows[0];
  if (!deleted) {
    throw new AppError(404, 'USER_NOT_FOUND', 'User not found');
  }
  res.json({ deleted: mapAdminUser(deleted) });
});