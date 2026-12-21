import { describe, expect, it } from 'vitest';
import { checkRegistrationAllowed } from './registrationPolicy.js';

describe('registration policy', () => {
  it('allows registration in open mode', () => {
    expect(checkRegistrationAllowed('open')).toEqual({ allowed: true });
  });

  it('blocks registration in closed mode with a stable error code', () => {
    expect(checkRegistrationAllowed('closed')).toEqual({
      allowed: false,
      code: 'REGISTRATION_CLOSED',
      message: 'Registration is closed. Please sign in or contact an administrator.',
    });
  });
});