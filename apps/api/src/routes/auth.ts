import { loginSchema, registerSchema } from '@study-planner/shared';
import { Router, type Response } from 'express';
import { env } from '../config/env.js';
import { query } from '../db/pool.js';
import { AUTH_COOKIE_NAME, hashPassword, signAccessToken, verifyPassword } from '../lib/auth.js';
import { requireAuth } from '../middleware/auth.js';
import { AppError } from '../middleware/errorHandler.js';
import { validateBody } from '../middleware/validate.js';

interface UserRow {
  id: string;
  email: string;
  name: string;
  password_hash: string;
  created_at: Date;
}

function getCookieOptions() {
  return {
    httpOnly: true,
    sameSite: (env.NODE_ENV === 'production' && !env.IS_SERVERLESS ? 'none' : 'lax') as
      | 'none'
      | 'lax',
    secure: env.NODE_ENV === 'production',
    path: '/',
  };
}

function setAuthCookie(res: Response, token: string): void {
  res.cookie(AUTH_COOKIE_NAME, token, {
    ...getCookieOptions(),
    maxAge: 1000 * 60 * 60 * 24 * 7,
  });
}

export const authRouter = Router();

authRouter.post('/register', validateBody(registerSchema), async (req, res) => {
  const { name, email, password } = req.body as { name: string; email: string; password: string };

  const existing = await query<{ id: string }>('SELECT id FROM users WHERE lower(email) = lower($1)', [email]);
  if (existing.rows.length > 0) {
    throw new AppError(409, 'EMAIL_EXISTS', 'An account with this email already exists');
  }

  const passwordHash = await hashPassword(password);
  const { rows } = await query<Omit<UserRow, 'password_hash'>>(
    `INSERT INTO users (email, name, password_hash)
     VALUES ($1, $2, $3)
     RETURNING id, email, name, created_at`,
    [email, name, passwordHash],
  );

  const user = rows[0]!;
  const token = signAccessToken(user.id, user.email);
  setAuthCookie(res, token);

  res.status(201).json({
    user: {
      id: user.id,
      email: user.email,
      name: user.name,
      createdAt: user.created_at.toISOString(),
    },
  });
});

authRouter.post('/login', validateBody(loginSchema), async (req, res) => {
  const { email, password } = req.body as { email: string; password: string };

  const { rows } = await query<UserRow>(
    'SELECT id, email, name, password_hash, created_at FROM users WHERE lower(email) = lower($1)',
    [email],
  );

  const user = rows[0];
  if (!user || !(await verifyPassword(password, user.password_hash))) {
    throw new AppError(401, 'INVALID_CREDENTIALS', 'Invalid email or password');
  }

  const token = signAccessToken(user.id, user.email);
  setAuthCookie(res, token);

  res.json({
    user: {
      id: user.id,
      email: user.email,
      name: user.name,
      createdAt: user.created_at.toISOString(),
    },
  });
});

authRouter.post('/logout', (_req, res) => {
  res.clearCookie(AUTH_COOKIE_NAME, getCookieOptions());
  res.status(204).send();
});

authRouter.get('/me', requireAuth, async (req, res) => {
  const { rows } = await query<Omit<UserRow, 'password_hash'>>(
    'SELECT id, email, name, created_at FROM users WHERE id = $1',
    [req.user!.id],
  );

  const user = rows[0];
  if (!user) {
    throw new AppError(404, 'USER_NOT_FOUND', 'User not found');
  }

  res.json({
    user: {
      id: user.id,
      email: user.email,
      name: user.name,
      createdAt: user.created_at.toISOString(),
    },
  });
});
