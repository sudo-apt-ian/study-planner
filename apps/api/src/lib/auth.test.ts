import { describe, expect, it } from 'vitest';
import {
  hashPassword,
  parseCookieHeader,
  signAccessToken,
  verifyAccessToken,
  verifyPassword,
} from './auth.js';

describe('auth utilities', () => {
  it('hashes and verifies passwords with unique random salts', async () => {
    const hash1 = await hashPassword('CorrectHorseBatteryStaple!');
    const hash2 = await hashPassword('CorrectHorseBatteryStaple!');

    expect(hash1).not.toBe(hash2);
    expect(await verifyPassword('CorrectHorseBatteryStaple!', hash1)).toBe(true);
    expect(await verifyPassword('wrong-password', hash1)).toBe(false);
    expect(await verifyPassword('anything', 'malformed-hash')).toBe(false);
  });

  it('signs and verifies HS256 JWT tokens and rejects tampering', () => {
    const token = signAccessToken('user-123', 'ian@example.com');
    const payload = verifyAccessToken(token);

    expect(payload).not.toBeNull();
    expect(payload?.sub).toBe('user-123');
    expect(payload?.email).toBe('ian@example.com');

    const tampered = `${token.slice(0, -4)}AAAA`;
    expect(verifyAccessToken(tampered)).toBeNull();
    expect(verifyAccessToken('not.a.jwt')).toBeNull();
  });

  it('parses Cookie headers safely', () => {
    const cookies = parseCookieHeader('theme=light; sp_token=abc.def.ghi; empty=');
    expect(cookies.theme).toBe('light');
    expect(cookies.sp_token).toBe('abc.def.ghi');
    expect(cookies.empty).toBe('');
    expect(parseCookieHeader(undefined)).toEqual({});
  });
});
