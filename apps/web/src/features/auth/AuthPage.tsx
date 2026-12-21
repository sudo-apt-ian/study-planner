import { useQuery } from '@tanstack/react-query';
import { Eye, EyeOff, Moon, Sun } from 'lucide-react';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { LiripLogo } from '@/components/LiripLogo';
import { useTheme } from '@/components/ThemeProvider';
import { apiFetch, ApiClientError } from '@/lib/api';
import { gsap, MOTION_CONDITIONS, useGSAP } from '@/lib/gsap';
import { useAuth } from './AuthProvider';

const API_BASE = import.meta.env.VITE_API_URL ?? '/api';

const OAUTH_ERROR_MESSAGES: Record<string, string> = {
  google_cancelled: 'Google sign-in was cancelled.',
  google_invalid_state: 'Sign-in session expired. Please try continuing with Google again.',
  google_unverified_email: 'Your Google account email must be verified to sign in.',
  google_not_configured: 'Google sign-in is not configured on this server yet.',
  google_failed: 'Could not complete Google sign-in. Please try again.',
  registration_closed: 'Registration is closed. Please sign in or contact an administrator.',
};

interface RegistrationPolicy {
  mode: 'open' | 'closed';
  allowRegistration: boolean;
}

function GoogleMark() {
  return (
    <svg viewBox="0 0 24 24" className="h-4 w-4 shrink-0" aria-hidden="true">
      <path
        fill="#4285F4"
        d="M23.49 12.27c0-.79-.07-1.54-.2-2.27H12v4.3h6.45a5.52 5.52 0 0 1-2.39 3.62v3h3.87c2.26-2.08 3.56-5.15 3.56-8.65z"
      />
      <path
        fill="#34A853"
        d="M12 24c3.24 0 5.95-1.07 7.93-2.91l-3.87-3a7.17 7.17 0 0 1-10.67-3.77H1.39v3.09A12 12 0 0 0 12 24z"
      />
      <path
        fill="#FBBC05"
        d="M5.39 14.32A7.22 7.22 0 0 1 5.01 12c0-.81.14-1.6.38-2.32V6.59H1.39a12 12 0 0 0 0 10.82l4-3.09z"
      />
      <path
        fill="#EA4335"
        d="M12 4.75c1.76 0 3.34.61 4.59 1.8l3.44-3.44C17.95 1.19 15.24 0 12 0A12 12 0 0 0 1.39 6.59l4 3.09A7.16 7.16 0 0 1 12 4.75z"
      />
    </svg>
  );
}

export function AuthPage() {
  const { login, register } = useAuth();
  const { theme, toggleTheme } = useTheme();
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const pageRef = useRef<HTMLDivElement>(null);

  useGSAP(
    () => {
      const mm = gsap.matchMedia();
      mm.add(MOTION_CONDITIONS, (ctx) => {
        if (ctx.conditions?.reduceMotion) return;
        const tl = gsap.timeline({ defaults: { duration: 0.36, ease: 'power3.out' } });
        tl.from('.auth-card', {
          y: 16,
          opacity: 0,
          scale: 0.985,
          clearProps: 'transform,opacity',
        }).from(
          '.auth-stagger',
          {
            y: 10,
            opacity: 0,
            stagger: 0.045,
            duration: 0.28,
            clearProps: 'transform,opacity',
          },
          '<0.08',
        );
      });
    },
    { scope: pageRef },
  );

  const providersQuery = useQuery({
    queryKey: ['auth', 'providers'],
    queryFn: () => apiFetch<{ google: boolean }>('/auth/providers'),
    staleTime: 5 * 60_000,
    retry: false,
  });

  const registrationPolicyQuery = useQuery({
    queryKey: ['auth', 'registration-policy'],
    queryFn: () => apiFetch<RegistrationPolicy>('/auth/registration-policy'),
    staleTime: 5 * 60_000,
    retry: false,
  });

  const policyLoaded = !registrationPolicyQuery.isLoading && !registrationPolicyQuery.isError;
  const registrationOpen = policyLoaded && registrationPolicyQuery.data?.allowRegistration === true;

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const authError = params.get('authError');
    if (authError) {
      setError(OAUTH_ERROR_MESSAGES[authError] ?? 'Could not complete sign-in. Please try again.');
      params.delete('authError');
      const nextUrl = `${window.location.pathname}${params.toString() ? `?${params.toString()}` : ''}`;
      window.history.replaceState({}, '', nextUrl);
    }
  }, []);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);

    if (mode === 'register' && !registrationOpen) {
      setError('Registration is closed. Please sign in or contact an administrator.');
      return;
    }
    if (mode === 'register' && !name.trim()) {
      setError('Please enter your name.');
      return;
    }
    if (!email.trim() || !email.includes('@')) {
      setError('Please enter a valid email address.');
      return;
    }
    if (password.length < (mode === 'register' ? 8 : 1)) {
      setError(
        mode === 'register'
          ? 'Password must be at least 8 characters.'
          : 'Please enter your password.',
      );
      return;
    }

    setSubmitting(true);

    try {
      if (mode === 'login') {
        await login({ email: email.trim(), password });
      } else {
        await register({ name: name.trim(), email: email.trim(), password });
      }
    } catch (err) {
      if (err instanceof ApiClientError) {
        setError(err.message);
      } else {
        setError('Unable to reach the server. Please check your connection and try again.');
      }
    } finally {
      setSubmitting(false);
    }
  }

  const googleEnabled = providersQuery.data?.google === true;

  return (
    <div
      ref={pageRef}
      className="relative min-h-screen flex items-center justify-center px-4 py-12 bg-[var(--color-surface)]"
    >
      <button
        type="button"
        onClick={toggleTheme}
        aria-label={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
        className="fixed right-4 top-4 flex h-11 w-11 items-center justify-center rounded-xl border border-[var(--color-border)] bg-[var(--color-surface-elevated)] text-[var(--color-ink)] hover:bg-[var(--color-surface-subtle)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-accent)] cursor-pointer"
      >
        {theme === 'dark' ? (
          <Sun className="h-4 w-4" aria-hidden="true" />
        ) : (
          <Moon className="h-4 w-4" aria-hidden="true" />
        )}
      </button>

      <div className="auth-card w-full max-w-md rounded-2xl border border-[var(--color-border)] bg-[var(--color-surface-elevated)] p-7 sm:p-8 shadow-sm space-y-6">
        <div className="auth-stagger space-y-2">
          <div className="flex items-center gap-3">
            <LiripLogo className="w-11 h-11 shrink-0" />
            <div>
              <h1 className="font-serif-display text-4xl leading-none text-[var(--color-ink)]">
                Lirip
              </h1>
              <p className="mt-1 text-xs font-medium text-[var(--color-accent)]">
                Spaced repetition &amp; focus notebook
              </p>
            </div>
          </div>
          <p className="text-sm text-[var(--color-ink-muted)] pt-1">
            {mode === 'login'
              ? 'Sign in to access your decks, daily review queue, and focus stats.'
              : 'Create an account to start building your personal study decks.'}
          </p>
        </div>

        {googleEnabled && (
          <div className="auth-stagger space-y-4">
            <a
              href={`${API_BASE}/auth/google`}
              className="flex min-h-[44px] w-full items-center justify-center gap-2.5 rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)] px-4 py-2.5 text-sm font-semibold text-[var(--color-ink)] transition-colors hover:bg-[var(--color-surface-subtle)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-accent)]"
            >
              <GoogleMark />
              Continue with Google
            </a>

            <div className="relative flex items-center" aria-hidden="true">
              <div className="flex-1 border-t border-[var(--color-border)]" />
              <span className="px-3 text-xs text-[var(--color-ink-muted)]">
                or continue with email
              </span>
              <div className="flex-1 border-t border-[var(--color-border)]" />
            </div>
          </div>
        )}

        <form onSubmit={handleSubmit} className="auth-stagger space-y-4" noValidate>
          {mode === 'register' && (
            <div className="space-y-1.5">
              <label
                htmlFor="auth-name"
                className="block text-sm font-medium text-[var(--color-ink)]"
              >
                Name
              </label>
              <input
                id="auth-name"
                type="text"
                required
                autoComplete="name"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Alex Rivera"
                aria-invalid={Boolean(error)}
                aria-describedby={error ? 'auth-error' : undefined}
                className="min-h-[44px] w-full rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)] px-3.5 py-2.5 text-sm text-[var(--color-ink)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-accent)]"
              />
            </div>
          )}

          <div className="space-y-1.5">
            <label
              htmlFor="auth-email"
              className="block text-sm font-medium text-[var(--color-ink)]"
            >
              Email
            </label>
            <input
              id="auth-email"
              type="email"
              required
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@example.com"
              aria-invalid={Boolean(error)}
              aria-describedby={error ? 'auth-error' : undefined}
              className="min-h-[44px] w-full rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)] px-3.5 py-2.5 text-sm text-[var(--color-ink)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-accent)]"
            />
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="auth-password"
              className="block text-sm font-medium text-[var(--color-ink)]"
            >
              Password
            </label>
            <div className="relative">
              <input
                id="auth-password"
                type={showPassword ? 'text' : 'password'}
                required
                minLength={8}
                autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="At least 8 characters"
                aria-invalid={Boolean(error)}
                aria-describedby={error ? 'auth-error' : undefined}
                className="min-h-[44px] w-full rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)] pl-3.5 pr-12 py-2.5 text-sm text-[var(--color-ink)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-accent)]"
              />
              <button
                type="button"
                onClick={() => setShowPassword((prev) => !prev)}
                aria-label={showPassword ? 'Hide password' : 'Show password'}
                className="absolute right-0 top-1/2 -translate-y-1/2 flex h-11 w-11 items-center justify-center rounded-lg text-[var(--color-ink-muted)] hover:text-[var(--color-ink)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-accent)] cursor-pointer"
              >
                {showPassword ? (
                  <EyeOff className="h-4 w-4" aria-hidden="true" />
                ) : (
                  <Eye className="h-4 w-4" aria-hidden="true" />
                )}
              </button>
            </div>
          </div>

          {error && (
            <div
              id="auth-error"
              role="alert"
              className="rounded-lg border border-[var(--color-danger-border)] bg-[var(--color-danger-soft)] px-3.5 py-2.5 text-sm text-[var(--color-danger)]"
            >
              {error}
            </div>
          )}

          <button
            type="submit"
            disabled={submitting}
            className="min-h-[44px] w-full rounded-lg bg-[var(--color-accent)] px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[var(--color-accent-hover)] disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-accent)] cursor-pointer"
          >
            {submitting
              ? mode === 'login'
                ? 'Signing in...'
                : 'Creating account...'
              : mode === 'login'
                ? 'Sign in'
                : 'Create account'}
          </button>
        </form>

        <div className="auth-stagger pt-2 border-t border-[var(--color-border)] text-center text-sm text-[var(--color-ink-muted)]">
          {mode === 'login' ? (
            <>
              New here?{' '}
              {policyLoaded ? (
                registrationOpen ? (
                  <button
                    type="button"
                    onClick={() => {
                      setMode('register');
                      setError(null);
                    }}
                    className="inline-flex min-h-[44px] items-center px-1 font-semibold text-[var(--color-accent)] hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-accent)] rounded cursor-pointer"
                  >
                    Create an account
                  </button>
                ) : (
                  <span>Registration is closed.</span>
                )
              ) : (
                <span>Checking registration...</span>
              )}
            </>
          ) : (
            <>
              Already have an account?{' '}
              <button
                type="button"
                onClick={() => {
                  setMode('login');
                  setError(null);
                }}
                className="inline-flex min-h-[44px] items-center px-1 font-semibold text-[var(--color-accent)] hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-accent)] rounded cursor-pointer"
              >
                Sign in
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
