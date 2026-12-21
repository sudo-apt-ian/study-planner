import type { NextFunction, Request, Response } from 'express';
import { AUTH_COOKIE_NAME, parseCookieHeader, verifyAccessToken } from '../lib/auth.js';
import { query } from '../db/pool.js';
import { AppError } from './errorHandler.js';

export interface AuthenticatedUser {
  id: string;
  email: string;
  role: 'member' | 'admin';
}

declare global {
  namespace Express {
    interface Request {
      user?: AuthenticatedUser;
    }
  }
}

export async function requireAuth(req: Request, _res: Response, next: NextFunction): Promise<void> {
  const cookies = parseCookieHeader(req.headers.cookie);
  let token = cookies[AUTH_COOKIE_NAME];

  if (!token && req.headers.authorization?.startsWith('Bearer ')) {
    token = req.headers.authorization.slice('Bearer '.length).trim();
  }

  if (!token) {
    next(new AppError(401, 'UNAUTHORIZED', 'Authentication required'));
    return;
  }

  const payload = verifyAccessToken(token);
  if (!payload) {
    next(new AppError(401, 'INVALID_TOKEN', 'Session expired or invalid'));
    return;
  }

  req.user = { id: payload.sub, email: payload.email, role: (await getUserRole(payload.sub)) ?? 'member' };
  next();
}

async function getUserRole(userId: string): Promise<'member' | 'admin' | null> {
  const { rows } = await query<{ role: 'member' | 'admin' }>(
    'SELECT role FROM users WHERE id = $1',
    [userId],
  );
  return rows[0]?.role ?? null;
}

export function requireRole(role: AuthenticatedUser['role']) {
  return (req: Request, _res: Response, next: NextFunction): void => {
    if (req.user?.role !== role) {
      next(new AppError(403, 'FORBIDDEN', 'You do not have permission to do that'));
      return;
    }
    next();
  };
}

export function requireAdmin(
  req: Request,
  res: Response,
  next: NextFunction,
): void {
  requireRole('admin')(req, res, next);
}
