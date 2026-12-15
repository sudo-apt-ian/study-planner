import type { NextFunction, Request, Response } from 'express';
import { AUTH_COOKIE_NAME, parseCookieHeader, verifyAccessToken } from '../lib/auth.js';
import { AppError } from './errorHandler.js';

export interface AuthenticatedUser {
  id: string;
  email: string;
}

declare global {
  namespace Express {
    interface Request {
      user?: AuthenticatedUser;
    }
  }
}

export function requireAuth(req: Request, _res: Response, next: NextFunction): void {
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

  req.user = { id: payload.sub, email: payload.email };
  next();
}
