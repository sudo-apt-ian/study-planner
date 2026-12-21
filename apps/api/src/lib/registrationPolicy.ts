export type RegistrationMode = 'open' | 'closed';

export type RegistrationGuard =
  | { allowed: true }
  | { allowed: false; code: 'REGISTRATION_CLOSED'; message: string };

export function checkRegistrationAllowed(mode: RegistrationMode): RegistrationGuard {
  if (mode === 'closed') {
    return {
      allowed: false,
      code: 'REGISTRATION_CLOSED',
      message: 'Registration is closed. Please sign in or contact an administrator.',
    };
  }

  return { allowed: true };
}