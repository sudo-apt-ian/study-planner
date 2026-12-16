import { describe, expect, it } from 'vitest';
import {
  buildGoogleAuthUrl,
  createOAuthState,
  resolveGoogleRedirectUri,
  verifyOAuthState,
} from './googleOAuth.js';

describe('googleOAuth helpers', () => {
  it('generates and verifies CSRF state tokens in constant time', () => {
    const state = createOAuthState();
    expect(state).toHaveLength(48);
    expect(verifyOAuthState(state, state)).toBe(true);
    expect(verifyOAuthState(state, 'wrong-state')).toBe(false);
    expect(verifyOAuthState(undefined, state)).toBe(false);
    expect(verifyOAuthState(state, undefined)).toBe(false);
  });

  it('builds a valid Google OAuth authorization URL', () => {
    const url = new URL(
      buildGoogleAuthUrl({
        clientId: 'test-client-id.apps.googleusercontent.com',
        redirectUri: 'https://kwaderno.vercel.app/api/auth/google/callback',
        state: 'abc123',
      }),
    );

    expect(url.origin).toBe('https://accounts.google.com');
    expect(url.searchParams.get('client_id')).toBe('test-client-id.apps.googleusercontent.com');
    expect(url.searchParams.get('redirect_uri')).toBe(
      'https://kwaderno.vercel.app/api/auth/google/callback',
    );
    expect(url.searchParams.get('response_type')).toBe('code');
    expect(url.searchParams.get('scope')).toBe('openid email profile');
    expect(url.searchParams.get('state')).toBe('abc123');
  });

  it('resolves redirect URI from forwarded headers or explicit config', () => {
    expect(
      resolveGoogleRedirectUri(
        {
          headers: {
            'x-forwarded-proto': 'https',
            'x-forwarded-host': 'study-planner-three-delta.vercel.app',
          },
          protocol: 'http',
        },
        undefined,
      ),
    ).toBe('https://study-planner-three-delta.vercel.app/api/auth/google/callback');

    expect(
      resolveGoogleRedirectUri(
        { headers: { host: 'localhost:4000' }, protocol: 'http' },
        'https://custom.example.com/api/auth/google/callback',
      ),
    ).toBe('https://custom.example.com/api/auth/google/callback');
  });
});
