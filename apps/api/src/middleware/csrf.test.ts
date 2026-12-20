import { describe, expect, it } from 'vitest';
import { csrfTokensMatch } from './csrf.js';

describe('csrfTokensMatch', () => {
  it('accepts identical tokens', () => {
    expect(csrfTokensMatch('token-123', 'token-123')).toBe(true);
  });

  it('rejects missing tokens', () => {
    expect(csrfTokensMatch(undefined, 'token-123')).toBe(false);
    expect(csrfTokensMatch('token-123', undefined)).toBe(false);
    expect(csrfTokensMatch(undefined, undefined)).toBe(false);
  });

  it('rejects mismatched tokens and different lengths', () => {
    expect(csrfTokensMatch('token-123', 'token-321')).toBe(false);
    expect(csrfTokensMatch('short', 'much-longer-token')).toBe(false);
  });
});