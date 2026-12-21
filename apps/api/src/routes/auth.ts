import { loginSchema, registerSchema } from '@study-planner/shared';
import { Router, type Response } from 'express';
import { env } from '../config/env.js';
import { query } from '../db/pool.js';
import {
  AUTH_COOKIE_NAME,
  hashPassword,
  parseCookieHeader,
  signAccessToken,
  verifyPassword,
} from '../lib/auth.js';
import {
  OAUTH_STATE_COOKIE_NAME,
  buildGoogleAuthUrl,
  createOAuthState,
  exchangeGoogleCode,
  fetchGoogleUserProfile,
  resolveGoogleRedirectUri,
  verifyOAuthState,
} from '../lib/googleOAuth.js';
import { requireAuth } from '../middleware/auth.js';
import { checkRegistrationAllowed } from '../lib/registrationPolicy.js';
import {
  clearCsrfCookie,
  issueCsrfCookie,
} from '../middleware/csrf.js';
import { AppError } from '../middleware/errorHandler.js';
import { validateBody } from '../middleware/validate.js';

interface UserRow {
  id: string;
  email: string;
  name: string;
  password_hash: string | null;
  avatar_url: string | null;
  role: 'member' | 'admin';
  created_at: Date;
}

type PublicUserRow = Omit<UserRow, 'password_hash'>;

function mapUser(user: PublicUserRow) {
  return {
    id: user.id,
    email: user.email,
    name: user.name,
    avatarUrl: user.avatar_url ?? null,
    role: user.role,
    createdAt: user.created_at.toISOString(),
  };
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

function getOAuthStateCookieOptions() {
  return {
    httpOnly: true,
    sameSite: 'lax' as const,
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

authRouter.get('/csrf', (_req, res) => {
  const csrfToken = issueCsrfCookie(res);
  res.json({ csrfToken });
});

authRouter.get('/providers', (_req, res) => {
  res.json({
    google: env.GOOGLE_OAUTH_ENABLED,
  });
});

authRouter.get('/registration-policy', (_req, res) => {
  res.json({
    mode: env.REGISTRATION_MODE,
    allowRegistration: env.REGISTRATION_MODE === 'open',
  });
});

authRouter.get('/google', (req, res) => {
  if (!env.GOOGLE_OAUTH_ENABLED || !env.GOOGLE_CLIENT_ID) {
    res.redirect('/?authError=google_not_configured');
    return;
  }

  const state = createOAuthState();
  const redirectUri = resolveGoogleRedirectUri(req, env.GOOGLE_REDIRECT_URI);

  res.cookie(OAUTH_STATE_COOKIE_NAME, state, {
    ...getOAuthStateCookieOptions(),
    maxAge: 1000 * 60 * 10,
  });

  const authUrl = buildGoogleAuthUrl({
    clientId: env.GOOGLE_CLIENT_ID,
    redirectUri,
    state,
  });

  res.redirect(authUrl);
});

authRouter.get('/google/callback', async (req, res) => {
  const cookies = parseCookieHeader(req.headers.cookie);
  const cookieState = cookies[OAUTH_STATE_COOKIE_NAME];
  res.clearCookie(OAUTH_STATE_COOKIE_NAME, getOAuthStateCookieOptions());

  if (!env.GOOGLE_OAUTH_ENABLED || !env.GOOGLE_CLIENT_ID || !env.GOOGLE_CLIENT_SECRET) {
    res.redirect('/?authError=google_not_configured');
    return;
  }

  if (typeof req.query.error === 'string') {
    res.redirect('/?authError=google_cancelled');
    return;
  }

  const code = typeof req.query.code === 'string' ? req.query.code : undefined;
  const queryState = typeof req.query.state === 'string' ? req.query.state : undefined;

  if (!code || !verifyOAuthState(cookieState, queryState)) {
    res.redirect('/?authError=google_invalid_state');
    return;
  }

  try {
    const redirectUri = resolveGoogleRedirectUri(req, env.GOOGLE_REDIRECT_URI);
    const { accessToken } = await exchangeGoogleCode({
      code,
      clientId: env.GOOGLE_CLIENT_ID,
      clientSecret: env.GOOGLE_CLIENT_SECRET,
      redirectUri,
    });

    const profile = await fetchGoogleUserProfile(accessToken);
    if (!profile.email_verified) {
      res.redirect('/?authError=google_unverified_email');
      return;
    }

    const displayName =
      profile.name?.trim().slice(0, 120) || profile.email.split('@')[0] || 'Student';

    let user: PublicUserRow | undefined;

    const byGoogleId = await query<PublicUserRow>(
      'SELECT id, email, name, avatar_url, created_at, role FROM users WHERE google_id = $1',
      [profile.sub],
    );
    user = byGoogleId.rows[0];

    if (user && profile.picture && user.avatar_url !== profile.picture) {
      const updated = await query<PublicUserRow>(
        'UPDATE users SET avatar_url = $1 WHERE id = $2 RETURNING id, email, name, avatar_url, created_at',
        [profile.picture, user.id],
      );
      user = updated.rows[0] ?? user;
    }

    if (!user) {
      const byEmail = await query<PublicUserRow>(
        'SELECT id, email, name, avatar_url, created_at, role FROM users WHERE lower(email) = lower($1)',
        [profile.email],
      );

      if (byEmail.rows[0]) {
        const linked = await query<PublicUserRow>(
          `UPDATE users
           SET google_id = $1, avatar_url = COALESCE(avatar_url, $2)
           WHERE id = $3
           RETURNING id, email, name, avatar_url, created_at`,
          [profile.sub, profile.picture ?? null, byEmail.rows[0].id],
        );
        user = linked.rows[0]!;
      } else {
        const registrationGuard = checkRegistrationAllowed(env.REGISTRATION_MODE);
        if (!registrationGuard.allowed) {
          res.redirect('/?authError=registration_closed');
          return;
        }

        const inserted = await query<PublicUserRow>(
          `INSERT INTO users (email, name, google_id, avatar_url, password_hash)
           VALUES ($1, $2, $3, $4, NULL)
           RETURNING id, email, name, avatar_url, created_at`,
          [profile.email, displayName, profile.sub, profile.picture ?? null],
        );
        user = inserted.rows[0]!;
      }
    }

    const token = signAccessToken(user.id, user.email);
      setAuthCookie(res, token);
      issueCsrfCookie(res);
      res.redirect('/decks');
  } catch (err) {
    console.error('Google OAuth callback error:', err);
    res.redirect('/?authError=google_failed');
  }
});

authRouter.post('/register', validateBody(registerSchema), async (req, res) => {
  const registrationGuard = checkRegistrationAllowed(env.REGISTRATION_MODE);
  if (!registrationGuard.allowed) {
    throw new AppError(403, registrationGuard.code, registrationGuard.message);
  }

  const { name, email, password } = req.body as { name: string; email: string; password: string };

  const existing = await query<{ id: string }>(
    'SELECT id FROM users WHERE lower(email) = lower($1)',
    [email],
  );
  if (existing.rows.length > 0) {
    throw new AppError(409, 'EMAIL_EXISTS', 'An account with this email already exists');
  }

  const passwordHash = await hashPassword(password);
  const { rows } = await query<PublicUserRow>(
    `INSERT INTO users (email, name, password_hash)
     VALUES ($1, $2, $3)
     RETURNING id, email, name, avatar_url, created_at`,
    [email, name, passwordHash],
  );

  const user = rows[0]!;
  const token = signAccessToken(user.id, user.email);
  setAuthCookie(res, token);
  issueCsrfCookie(res);

  res.status(201).json({ user: mapUser(user) });
});

authRouter.post('/login', validateBody(loginSchema), async (req, res) => {
  const { email, password } = req.body as { email: string; password: string };

  const { rows } = await query<UserRow>(
    'SELECT id, email, name, password_hash, avatar_url, created_at, role FROM users WHERE lower(email) = lower($1)',
    [email],
  );

  const user = rows[0];
  if (!user) {
    throw new AppError(401, 'INVALID_CREDENTIALS', 'Invalid email or password');
  }

  if (!user.password_hash) {
    throw new AppError(
      401,
      'OAUTH_ACCOUNT',
      'This account uses Google Sign-In. Please continue with Google.',
    );
  }

  if (!(await verifyPassword(password, user.password_hash))) {
    throw new AppError(401, 'INVALID_CREDENTIALS', 'Invalid email or password');
  }

  const token = signAccessToken(user.id, user.email);
  setAuthCookie(res, token);
  issueCsrfCookie(res);

  res.json({ user: mapUser(user) });
});

authRouter.post('/logout', (_req, res) => {
  res.clearCookie(AUTH_COOKIE_NAME, getCookieOptions());
  clearCsrfCookie(res);
  res.status(204).send();
});

authRouter.get('/me', requireAuth, async (req, res) => {
  const { rows } = await query<PublicUserRow>(
    'SELECT id, email, name, avatar_url, created_at, role FROM users WHERE id = $1',
    [req.user!.id],
  );

  const user = rows[0];
  if (!user) {
    throw new AppError(404, 'USER_NOT_FOUND', 'User not found');
  }

  res.json({ user: mapUser(user) });
});
