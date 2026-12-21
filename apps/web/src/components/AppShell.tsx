import { useQuery } from '@tanstack/react-query';
import {
  BarChart3,
  BookOpen,
  Clock,
  GraduationCap,
  HelpCircle,
  Layers,
  LogOut,
  Moon,
  Pause,
  Play,
  Search,
  Shield,
  Sun,
  Users,
  Volume2,
  WifiOff,
  Zap,
} from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { Link, NavLink, Outlet } from 'react-router-dom';
import { CommandPalette } from '@/components/CommandPalette';
import { DailyGoalWidget } from '@/components/DailyGoalWidget';
import { LiripLogo } from '@/components/LiripLogo';
import { NotificationsBell } from '@/components/NotificationsBell';
import { ShortcutsModal } from '@/components/ShortcutsModal';
import { useTheme } from '@/components/ThemeProvider';
import { useAuth } from '@/features/auth/AuthProvider';
import { formatTimerClock, usePomodoro } from '@/features/pomodoro/PomodoroProvider';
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
  { to: '/cram', label: 'Cram', icon: Zap },
  { to: '/feynman', label: 'Feynman', icon: GraduationCap },
  { to: '/pomodoro', label: 'Pomodoro', icon: Clock },
  { to: '/stats', label: 'Stats', icon: BarChart3 },
] as const;

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'U';
  if (parts.length === 1) return parts[0]!.slice(0, 2).toUpperCase();
  return `${parts[0]![0] ?? ''}${parts[parts.length - 1]![0] ?? ''}`.toUpperCase();
}

export function AppShell() {
  const { user, logout } = useAuth();
  const { theme, toggleTheme } = useTheme();
  const timer = usePomodoro();
  const [accountMenuOpen, setAccountMenuOpen] = useState(false);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [shortcutsOpen, setShortcutsOpen] = useState(false);
  const accountMenuRef = useRef<HTMLDivElement>(null);

  const healthQuery = useQuery({
    queryKey: ['health'],
    queryFn: () => apiFetch<HealthResponse>('/health/db'),
    retry: 1,
    staleTime: 30_000,
  });

  useEffect(() => {
    function onGlobalKeyDown(event: KeyboardEvent) {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault();
        setShortcutsOpen(false);
        setPaletteOpen((prev) => !prev);
        return;
      }
      if (event.key === '?' && !event.metaKey && !event.ctrlKey && !event.altKey) {
        const target = event.target as HTMLElement | null;
        if (
          target &&
          (target.tagName === 'INPUT' ||
            target.tagName === 'TEXTAREA' ||
            target.tagName === 'SELECT' ||
            target.isContentEditable)
        ) {
          return;
        }
        event.preventDefault();
        setPaletteOpen(false);
        setShortcutsOpen((prev) => !prev);
      }
    }
    window.addEventListener('keydown', onGlobalKeyDown);
    return () => window.removeEventListener('keydown', onGlobalKeyDown);
  }, []);

  useEffect(() => {
    if (!accountMenuOpen) return;
    function onPointerDown(event: PointerEvent) {
      if (accountMenuRef.current && !accountMenuRef.current.contains(event.target as Node)) {
        setAccountMenuOpen(false);
      }
    }
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') setAccountMenuOpen(false);
    }
    document.addEventListener('pointerdown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [accountMenuOpen]);

  const databaseOffline =
    healthQuery.error instanceof ApiClientError && healthQuery.error.status === 503;
  const connectionDegraded = healthQuery.isError;
  const isBreak = timer.mode !== 'focus';
  const navItems = [
    ...NAV_ITEMS,
    ...(user?.role === 'admin' ? [{ to: '/admin', label: 'Admin', icon: Shield }] : []),
  ];

  return (
    <div className="min-h-screen flex flex-col md:flex-row">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:min-h-[44px] focus:rounded-lg focus:bg-[var(--color-surface-elevated)] focus:px-4 focus:py-2 focus:text-sm focus:font-semibold focus:text-[var(--color-ink)] focus:ring-2 focus:ring-[var(--color-accent)]"
      >
        Skip to content
      </a>

      {/* Mobile sticky top bar */}
      <header className="sticky top-0 z-30 flex items-center justify-between gap-2 border-b border-[var(--color-border)] bg-[var(--color-surface-elevated)]/95 px-4 py-2.5 backdrop-blur-sm md:hidden">
        <Link to="/decks" className="flex min-h-[44px] items-center gap-2.5 min-w-0">
          <LiripLogo className="h-8 w-8 shrink-0" />
          <span className="font-serif-display text-2xl leading-none text-[var(--color-ink)]">
            Lirip
          </span>
        </Link>

        <div className="flex items-center gap-1.5">
          {timer.isActiveSession && (
            <Link
              to="/pomodoro"
              className={`inline-flex h-11 items-center gap-1.5 rounded-lg border px-2.5 font-mono-tabular text-xs font-semibold ${
                isBreak
                  ? 'border-[var(--color-focus-amber-border)] bg-[var(--color-focus-amber-soft)] text-[var(--color-focus-amber)]'
                  : 'border-[var(--color-accent)]/30 bg-[var(--color-accent-soft)] text-[var(--color-accent)]'
              }`}
              aria-label={`Active timer ${formatTimerClock(timer.remainingMs)}`}
            >
              <Clock className="h-3.5 w-3.5" aria-hidden="true" />
              {formatTimerClock(timer.remainingMs)}
            </Link>
          )}

          <button
            type="button"
            onClick={() => setPaletteOpen(true)}
            aria-label="Quick search and commands"
            className="flex h-11 w-11 items-center justify-center rounded-lg border border-[var(--color-border)] text-[var(--color-ink)] hover:bg-[var(--color-surface-subtle)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-accent)] cursor-pointer"
          >
            <Search className="h-4 w-4" aria-hidden="true" />
          </button>

          <NotificationsBell compact align="right" />

          <button
            type="button"
            onClick={toggleTheme}
            aria-label={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
            className="flex h-11 w-11 items-center justify-center rounded-lg border border-[var(--color-border)] text-[var(--color-ink)] hover:bg-[var(--color-surface-subtle)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-accent)] cursor-pointer"
          >
            {theme === 'dark' ? (
              <Sun className="h-4 w-4" aria-hidden="true" />
            ) : (
              <Moon className="h-4 w-4" aria-hidden="true" />
            )}
          </button>

          {user && (
            <div ref={accountMenuRef} className="relative">
              <button
                type="button"
                onClick={() => setAccountMenuOpen((v) => !v)}
                aria-label="Account menu"
                aria-expanded={accountMenuOpen}
                className="flex h-11 w-11 items-center justify-center overflow-hidden rounded-lg bg-[var(--color-accent-soft)] text-xs font-bold text-[var(--color-accent)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-accent)] cursor-pointer"
              >
                {user.avatarUrl ? (
                  <img
                    src={user.avatarUrl}
                    alt={user.name}
                    referrerPolicy="no-referrer"
                    className="h-full w-full object-cover"
                  />
                ) : (
                  getInitials(user.name)
                )}
              </button>

              {accountMenuOpen && (
                <div className="absolute right-0 top-full z-40 mt-2 w-60 rounded-2xl border border-[var(--color-border)] bg-[var(--color-surface-elevated)] p-3 shadow-xl space-y-3">
                  <div className="min-w-0 px-1">
                    <p className="truncate text-sm font-semibold text-[var(--color-ink)]">
                      {user.name}
                    </p>
                    <p className="truncate text-xs text-[var(--color-ink-muted)]">{user.email}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setAccountMenuOpen(false);
                      setShortcutsOpen(true);
                    }}
                    className="flex min-h-[44px] w-full items-center gap-2 rounded-lg border border-[var(--color-border)] px-3 py-2 text-sm font-medium text-[var(--color-ink)] hover:bg-[var(--color-surface-subtle)] cursor-pointer"
                  >
                    <HelpCircle className="h-4 w-4 text-[var(--color-ink-muted)]" aria-hidden="true" />
                    Shortcuts &amp; SM-2 guide
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setAccountMenuOpen(false);
                      void logout();
                    }}
                    className="flex min-h-[44px] w-full items-center gap-2 rounded-lg border border-[var(--color-border)] px-3 py-2 text-sm font-medium text-[var(--color-danger)] hover:bg-[var(--color-danger-soft)] cursor-pointer"
                  >
                    <LogOut className="h-4 w-4" aria-hidden="true" />
                    Sign out
                  </button>
                </div>
              )}
            </div>
          )}
        </div>
      </header>

      {/* Desktop sticky sidebar */}
      <aside
        aria-label="Primary navigation"
        className="hidden md:sticky md:top-0 md:z-20 md:flex md:h-screen md:w-64 md:shrink-0 md:flex-col md:justify-between border-r border-[var(--color-border)] bg-[var(--color-surface-elevated)] px-5 py-5"
      >
        <div className="space-y-4">
          <div className="flex items-center justify-between gap-1.5">
            <Link to="/decks" className="flex min-h-[44px] items-center gap-2.5 min-w-0">
              <LiripLogo className="h-8 w-8 shrink-0" />
              <span className="font-serif-display text-2xl leading-none text-[var(--color-ink)]">
                Lirip
              </span>
            </Link>
            <div className="flex items-center gap-0.5 shrink-0">
              {timer.ambientSound !== 'off' && (
                <button
                  type="button"
                  onClick={() => timer.setAmbientSound('off')}
                  aria-label={`Mute ${timer.ambientSound} ambient sound`}
                  title={`Playing ${timer.ambientSound} — click to mute`}
                  className="flex h-11 w-11 items-center justify-center rounded-lg bg-[var(--color-accent-soft)] text-[var(--color-accent)] hover:opacity-80 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-accent)] cursor-pointer"
                >
                  <Volume2 className="h-4 w-4" aria-hidden="true" />
                </button>
              )}
              <button
                type="button"
                onClick={() => setShortcutsOpen(true)}
                aria-label="Keyboard shortcuts and SM-2 guide"
                title="Shortcuts & SM-2 guide (?)"
                className="flex h-11 w-11 items-center justify-center rounded-lg text-[var(--color-ink-muted)] hover:bg-[var(--color-surface-subtle)] hover:text-[var(--color-ink)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-accent)] cursor-pointer"
              >
                <HelpCircle className="h-4 w-4" aria-hidden="true" />
              </button>
              <button
                type="button"
                onClick={toggleTheme}
                aria-label={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
                title={theme === 'dark' ? 'Light mode' : 'Dark study mode'}
                className="flex h-11 w-11 items-center justify-center rounded-lg text-[var(--color-ink-muted)] hover:bg-[var(--color-surface-subtle)] hover:text-[var(--color-ink)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-accent)] cursor-pointer"
              >
                {theme === 'dark' ? (
                  <Sun className="h-4 w-4" aria-hidden="true" />
                ) : (
                  <Moon className="h-4 w-4" aria-hidden="true" />
                )}
              </button>
            </div>
          </div>

          <button
            type="button"
            onClick={() => setPaletteOpen(true)}
            className="flex min-h-[44px] w-full items-center justify-between gap-2 rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)] px-3 py-1.5 text-xs text-[var(--color-ink-muted)] hover:border-[var(--color-ink-muted)]/40 hover:text-[var(--color-ink)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-accent)] cursor-pointer"
          >
            <span className="flex items-center gap-2 truncate">
              <Search className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              Quick jump...
            </span>
            <kbd className="rounded bg-[var(--color-surface-subtle)] px-1.5 py-0.5 font-mono text-[10px] font-medium">
              Ctrl K
            </kbd>
          </button>

          <nav className="flex flex-col gap-0.5">
            {navItems.map(({ to, label, icon: Icon }) => (
              <NavLink
                key={to}
                to={to}
                className={({ isActive }) =>
                  [
                    'flex min-h-[44px] items-center gap-3 rounded-lg px-3.5 py-2 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-accent)]',
                    isActive
                      ? 'bg-[var(--color-accent-soft)] text-[var(--color-accent)] font-semibold'
                      : 'text-[var(--color-ink-muted)] hover:bg-[var(--color-surface-subtle)] hover:text-[var(--color-ink)]',
                  ].join(' ')
                }
              >
                <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                {label}
              </NavLink>
            ))}

            <div className="mt-1.5 pt-1.5 border-t border-[var(--color-border)]">
              <NotificationsBell />
            </div>
          </nav>

          <DailyGoalWidget />

          {timer.isActiveSession && (
            <div
              className={`rounded-xl border p-3 ${
                isBreak
                  ? 'border-[var(--color-focus-amber-border)] bg-[var(--color-focus-amber-soft)]'
                  : 'border-[var(--color-accent)]/25 bg-[var(--color-accent-soft)]'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <Link
                  to="/pomodoro"
                  className="min-w-0 flex-1 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-accent)] rounded"
                >
                  <p
                    className={`text-[10px] font-semibold uppercase tracking-wider ${
                      isBreak ? 'text-[var(--color-focus-amber)]' : 'text-[var(--color-accent)]'
                    }`}
                  >
                    {timer.mode === 'focus'
                      ? 'Focus active'
                      : timer.mode === 'short_break'
                        ? 'Short break'
                        : 'Long break'}
                  </p>
                  <p className="font-mono-tabular text-lg font-semibold text-[var(--color-ink)]">
                    {formatTimerClock(timer.remainingMs)}
                  </p>
                </Link>
                <button
                  type="button"
                  onClick={timer.toggleStartPause}
                  aria-label={timer.isRunning ? 'Pause timer' : 'Resume timer'}
                  className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-lg text-white cursor-pointer ${
                    isBreak ? 'bg-[var(--color-focus-amber)]' : 'bg-[var(--color-accent)]'
                  }`}
                >
                  {timer.isRunning ? (
                    <Pause className="h-3.5 w-3.5" aria-hidden="true" />
                  ) : (
                    <Play className="h-3.5 w-3.5" aria-hidden="true" />
                  )}
                </button>
              </div>
            </div>
          )}
        </div>

        <div className="flex flex-col gap-3 pt-5 border-t border-[var(--color-border)]">
          {connectionDegraded && (
            <div
              role="status"
              className="flex items-center gap-2 rounded-lg border border-[var(--color-danger-border)] bg-[var(--color-danger-soft)] px-3 py-2 text-xs font-medium text-[var(--color-danger)]"
            >
              <WifiOff className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span>{databaseOffline ? 'Database unavailable' : 'Offline — changes may not save'}</span>
            </div>
          )}

          {user && (
            <div className="space-y-2.5">
              <div className="flex items-center gap-2.5 min-w-0">
                <span className="flex h-9 w-9 shrink-0 items-center justify-center overflow-hidden rounded-full bg-[var(--color-accent-soft)] text-xs font-bold text-[var(--color-accent)]">
                  {user.avatarUrl ? (
                    <img
                      src={user.avatarUrl}
                      alt={user.name}
                      referrerPolicy="no-referrer"
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    getInitials(user.name)
                  )}
                </span>
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium text-[var(--color-ink)]">
                    {user.name}
                  </p>
                  <p className="truncate text-xs text-[var(--color-ink-muted)]">{user.email}</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => void logout()}
                className="flex min-h-[44px] w-full items-center justify-center gap-2 rounded-lg border border-[var(--color-border)] px-3 py-1.5 text-xs font-semibold text-[var(--color-ink-muted)] hover:bg-[var(--color-surface-subtle)] hover:text-[var(--color-ink)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-accent)] cursor-pointer"
              >
                <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
                Sign out
              </button>
            </div>
          )}
        </div>
      </aside>

      <main
        id="main-content"
        tabIndex={-1}
        className="flex-1 min-w-0 px-4 pb-[calc(6rem+env(safe-area-inset-bottom,0px))] pt-6 md:p-10 md:pb-10 max-w-6xl w-full mx-auto"
      >
        {connectionDegraded && (
          <div
            role="status"
            className="mb-4 flex items-center gap-2 rounded-xl border border-[var(--color-danger-border)] bg-[var(--color-danger-soft)] px-4 py-2.5 text-xs font-medium text-[var(--color-danger)] md:hidden"
          >
            <WifiOff className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{databaseOffline ? 'Database unavailable' : 'Offline — changes may not save'}</span>
          </div>
        )}
        <Outlet />
      </main>

      {/* Mobile sticky bottom navigation bar */}
      <nav
        aria-label="Mobile navigation"
        className="fixed bottom-0 inset-x-0 z-30 grid grid-cols-6 border-t border-[var(--color-border)] bg-[var(--color-surface-elevated)]/95 backdrop-blur-sm pb-[env(safe-area-inset-bottom,0px)] md:hidden"
      >
        {navItems.map(({ to, label, icon: Icon }) => (
          <NavLink
            key={to}
            to={to}
            className={({ isActive }) =>
              [
                'flex min-h-[58px] flex-col items-center justify-center gap-1 px-1 py-2 text-[11px] font-medium transition-colors',
                isActive
                  ? 'text-[var(--color-accent)] font-semibold'
                  : 'text-[var(--color-ink-muted)]',
              ].join(' ')
            }
          >
            <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span className="truncate">{label}</span>
          </NavLink>
        ))}
      </nav>
      <CommandPalette
        open={paletteOpen}
        onClose={() => setPaletteOpen(false)}
        onOpenShortcuts={() => setShortcutsOpen(true)}
      />

      {shortcutsOpen && <ShortcutsModal onClose={() => setShortcutsOpen(false)} />}
    </div>
  );
}
