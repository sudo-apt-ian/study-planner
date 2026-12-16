import { useQuery } from '@tanstack/react-query';
import { BarChart3, BookOpen, Clock, Layers, LogOut, Users } from 'lucide-react';
import { NavLink, Outlet } from 'react-router-dom';
import { useAuth } from '@/features/auth/AuthProvider';
import { NotificationsBell } from '@/components/NotificationsBell';
import { KwadernoLogo } from '@/components/KwadernoLogo';
import { apiFetch, ApiClientError } from '@/lib/api';

interface HealthResponse {
  status: string;
  service: string;
  database?: string;
  timestamp: string;
}

const NAV_ITEMS = [
  { to: '/decks', label: 'Decks', icon: Layers },
  { to: '/groups', label: 'Groups', icon: Users },
  { to: '/review', label: 'Review', icon: BookOpen },
  { to: '/pomodoro', label: 'Pomodoro', icon: Clock },
  { to: '/stats', label: 'Stats', icon: BarChart3 },
] as const;

export function AppShell() {
  const { user, logout } = useAuth();
  const healthQuery = useQuery({
    queryKey: ['health'],
    queryFn: () => apiFetch<HealthResponse>('/health/db'),
    retry: 1,
    staleTime: 30_000,
  });

  const databaseOffline =
    healthQuery.error instanceof ApiClientError && healthQuery.error.status === 503;

  return (
    <div className="min-h-screen flex flex-col md:flex-row">
      <aside
        aria-label="Primary navigation"
        className="w-full md:w-64 md:shrink-0 border-b md:border-b-0 md:border-r border-[var(--color-border)] bg-[var(--color-surface-elevated)] px-5 py-6 flex flex-col justify-between"
      >
        <div>
          <div className="flex items-center gap-2.5 mb-8">
            <KwadernoLogo className="w-8 h-8 shrink-0" />
            <div className="flex items-baseline gap-2">
              <span
                className="text-2xl tracking-tight text-[var(--color-ink)]"
                style={{ fontFamily: 'var(--font-serif)' }}
              >
                Kwaderno
              </span>
              <span className="text-xs font-medium text-[var(--color-accent)] bg-[var(--color-accent-soft)] px-2 py-0.5 rounded-full">
                SM-2
              </span>
            </div>
          </div>

          <nav className="flex md:flex-col gap-1.5 overflow-x-auto">
            {NAV_ITEMS.map(({ to, label, icon: Icon }) => (
              <NavLink
                key={to}
                to={to}
                className={({ isActive }) =>
                  [
                    'flex items-center gap-3 px-3.5 py-2.5 rounded-lg text-sm font-medium transition-colors whitespace-nowrap',
                    isActive
                      ? 'bg-[var(--color-accent-soft)] text-[var(--color-accent)]'
                      : 'text-[var(--color-ink-muted)] hover:bg-[var(--color-surface-subtle)] hover:text-[var(--color-ink)]',
                  ].join(' ')
                }
              >
                <Icon className="w-4 h-4 shrink-0" aria-hidden="true" />
                {label}
              </NavLink>
            ))}
          </nav>

          <div className="mt-4">
            <NotificationsBell />
          </div>
        </div>

        <div className="hidden md:flex flex-col gap-3 pt-6 border-t border-[var(--color-border)]">
          {user && (
            <div className="flex items-center justify-between gap-2">
              <div className="min-w-0">
                <p className="text-sm font-medium text-[var(--color-ink)] truncate">{user.name}</p>
                <p className="text-xs text-[var(--color-ink-muted)] truncate">{user.email}</p>
              </div>
              <button
                type="button"
                onClick={() => void logout()}
                aria-label="Sign out"
                title="Sign out"
                className="rounded-lg p-1.5 text-[var(--color-ink-muted)] hover:bg-[var(--color-surface-subtle)] hover:text-[var(--color-ink)] cursor-pointer"
              >
                <LogOut className="w-4 h-4" />
              </button>
            </div>
          )}

          <div className="flex items-center gap-2 text-xs text-[var(--color-ink-muted)]">
            <span
              className={`w-2 h-2 rounded-full ${
                healthQuery.isSuccess
                  ? 'bg-[var(--color-accent)]'
                  : healthQuery.isLoading
                    ? 'bg-[var(--color-focus-amber)]'
                    : 'bg-[var(--color-danger)]'
              }`}
              aria-hidden="true"
            />
            <span>
              {healthQuery.isSuccess
                ? 'API + DB connected'
                : databaseOffline
                  ? 'Database unavailable'
                  : healthQuery.isLoading
                    ? 'Checking API...'
                    : 'API offline'}
            </span>
          </div>
        </div>
      </aside>

      <main className="flex-1 min-w-0 p-6 md:p-10 max-w-6xl w-full mx-auto">
        <Outlet />
      </main>
    </div>
  );
}
