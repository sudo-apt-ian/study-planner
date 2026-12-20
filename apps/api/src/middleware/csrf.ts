import { randomBytes, timingSafeEqual } from 'node:crypto';
import type { NextFunction, Request, Response } from 'express';
import { CSRF_COOKIE_NAME, CSRF_HEADER_NAME } from '@study-planner/shared';
import { env } from '../config/env.js';
import { parseCookieHeader } from '../lib/auth.js';
import { AppError } from './errorHandler.js';

const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);

export function csrfCookieOptions() {
  const isProduction = env.NODE_ENV === 'production';
  return {
    httpOnly: false,
    sameSite: isProduction && env.IS_SERVERLESS ? ('none' as const) : ('lax' as const),
    secure: isProduction,
    path: '/',
  };
}

export function issueCsrfCookie(res: Response): string {
  const token = randomBytes(32).toString('hex');
  res.cookie(CSRF_COOKIE_NAME, token, csrfCookieOptions());
  return token;
}

export function clearCsrfCookie(res: Response): void {
  res.clearCookie(CSRF_COOKIE_NAME, csrfCookieOptions());
}

export function csrfTokensMatch(
  cookieToken: string | undefined,
  headerToken: string | undefined,
): boolean {
  if (!cookieToken || !headerToken) return false;
  const cookieBuffer = Buffer.from(cookieToken);
  const headerBuffer = Buffer.from(headerToken);
  return (
    cookieBuffer.length === headerBuffer.length &&
    timingSafeEqual(cookieBuffer, headerBuffer)
  );
}

export function csrfProtection(
  req: Request,
  _res: Response,
  next: NextFunction,
): void {
  if (SAFE_METHODS.has(req.method)) {
    next();
    return;
  }

  // Bearer-token clients are not cookie-authenticated, so they are not
  // exposed to classic cross-site form CSRF.
  if (req.headers.authorization?.startsWith('Bearer ')) {
    next();
    return;
  }

  const cookies = parseCookieHeader(req.headers.cookie);
  const rawHeaderToken = req.get(CSRF_HEADER_NAME) ?? req.headers[CSRF_HEADER_NAME.toLowerCase()];
  const headerToken = Array.isArray(rawHeaderToken)
    ? rawHeaderToken[0]
    : rawHeaderToken;
  if (!csrfTokensMatch(cookies[CSRF_COOKIE_NAME], headerToken)) {
    next(
      new AppError(
        403,
        'CSRF_MISSING',
        'A valid CSRF token is required for this request',
      ),
    );
    return;
  }

  next();
}