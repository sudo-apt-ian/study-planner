import crypto from 'node:crypto';
import type { Request } from 'express';

export const OAUTH_STATE_COOKIE_NAME = 'sp_oauth_state';

const GOOGLE_AUTH_ENDPOINT = 'https://accounts.google.com/o/oauth2/v2/auth';
const GOOGLE_TOKEN_ENDPOINT = 'https://oauth2.googleapis.com/token';
const GOOGLE_USERINFO_ENDPOINT = 'https://openidconnect.googleapis.com/v1/userinfo';

export interface GoogleUserProfile {
  sub: string;
  email: string;
  email_verified: boolean;
  name?: string;
  picture?: string;
}

export function createOAuthState(): string {
  return crypto.randomBytes(24).toString('hex');
}

export function verifyOAuthState(
  cookieState: string | undefined,
  queryState: string | undefined,
): boolean {
  if (!cookieState || !queryState) return false;
  const a = Buffer.from(cookieState);
  const b = Buffer.from(queryState);
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

export function resolveRequestOrigin(req: Pick<Request, 'headers' | 'protocol'>): string {
  const forwardedProto = req.headers['x-forwarded-proto'];
  const proto =
    typeof forwardedProto === 'string' && forwardedProto.length > 0
      ? forwardedProto.split(',')[0]!.trim()
      : req.protocol || 'http';

  const forwardedHost = req.headers['x-forwarded-host'];
  const host =
    typeof forwardedHost === 'string' && forwardedHost.length > 0
      ? forwardedHost.split(',')[0]!.trim()
      : req.headers.host || 'localhost:5173';

  return `${proto}://${host}`;
}

export function resolveGoogleRedirectUri(
  req: Pick<Request, 'headers' | 'protocol'>,
  configuredUri?: string,
): string {
  if (configuredUri) return configuredUri;
  return `${resolveRequestOrigin(req)}/api/auth/google/callback`;
}

export function buildGoogleAuthUrl(params: {
  clientId: string;
  redirectUri: string;
  state: string;
}): string {
  const url = new URL(GOOGLE_AUTH_ENDPOINT);
  url.searchParams.set('client_id', params.clientId);
  url.searchParams.set('redirect_uri', params.redirectUri);
  url.searchParams.set('response_type', 'code');
  url.searchParams.set('scope', 'openid email profile');
  url.searchParams.set('state', params.state);
  url.searchParams.set('prompt', 'select_account');
  return url.toString();
}

export async function exchangeGoogleCode(params: {
  code: string;
  clientId: string;
  clientSecret: string;
  redirectUri: string;
}): Promise<{ accessToken: string }> {
  const body = new URLSearchParams({
    code: params.code,
    client_id: params.clientId,
    client_secret: params.clientSecret,
    redirect_uri: params.redirectUri,
    grant_type: 'authorization_code',
  });

  const response = await fetch(GOOGLE_TOKEN_ENDPOINT, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body,
  });

  if (!response.ok) {
    throw new Error(`Google token exchange failed (${response.status})`);
  }

  const data = (await response.json()) as { access_token?: string };
  if (!data.access_token) {
    throw new Error('Google token response missing access_token');
  }

  return { accessToken: data.access_token };
}

export async function fetchGoogleUserProfile(accessToken: string): Promise<GoogleUserProfile> {
  const response = await fetch(GOOGLE_USERINFO_ENDPOINT, {
    headers: { Authorization: `Bearer ${accessToken}` },
  });

  if (!response.ok) {
    throw new Error(`Google userinfo request failed (${response.status})`);
  }

  const profile = (await response.json()) as Partial<GoogleUserProfile>;
  if (!profile.sub || !profile.email) {
    throw new Error('Google user profile missing required fields');
  }

  return {
    sub: profile.sub,
    email: profile.email.toLowerCase(),
    email_verified: Boolean(profile.email_verified),
    name: profile.name,
    picture: profile.picture,
  };
}
