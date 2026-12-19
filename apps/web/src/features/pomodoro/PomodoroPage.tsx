import {
  BookOpen,
  CloudRain,
  Coffee,
  Pause,
  Play,
  RotateCcw,
  Settings2,
  SkipForward,
  Volume2,
  VolumeX,
  Waves,
} from 'lucide-react';
import { useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { useDecks } from '@/features/decks/decksApi';
import { gsap, MOTION_CONDITIONS, useGSAP } from '@/lib/gsap';
import type { AmbientSoundId } from './ambientAudio';
import { useStudySessions } from './pomodoroApi';
import { formatTimerClock, usePomodoro } from './PomodoroProvider';
import { PomodoroSettingsModal } from './PomodoroSettingsModal';
import type { FocusMode } from './pomodoroTimer';

const MODE_LABELS: Record<FocusMode, string> = {
  focus: 'Focus',
  short_break: 'Short break',
  long_break: 'Long break',
};

const MODES: FocusMode[] = ['focus', 'short_break', 'long_break'];

const RING_RADIUS = 104;
const RING_CIRCUMFERENCE = 2 * Math.PI * RING_RADIUS;

function formatDuration(totalSeconds: number): string {
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.round((totalSeconds % 3600) / 60);

  if (hours > 0) return minutes > 0 ? `${hours}h ${minutes}m` : `${hours}h`;
  return `${minutes}m`;
}

export function PomodoroPage() {
  const timer = usePomodoro();
  const decksQuery = useDecks();
  const sessionsQuery = useStudySessions(50);

  const [settingsOpen, setSettingsOpen] = useState(false);
  const pageRef = useRef<HTMLDivElement>(null);
  const ringProgressRef = useRef<SVGCircleElement>(null);
  const initialModeRef = useRef(timer.mode);

  const decks = decksQuery.data ?? [];
  const validDeckId =
    timer.deckId !== null && decks.some((deck) => deck.id === timer.deckId) ? timer.deckId : null;
  const activeDeckName = validDeckId
    ? decks.find((deck) => deck.id === validDeckId)?.name ?? 'Unknown deck'
    : 'No deck linked';

  const deckNameFor = (id: string | null) =>
    id ? decks.find((deck) => deck.id === id)?.name ?? 'Unknown deck' : 'No deck';

  const todayStart = useMemo(() => {
    const start = new Date();
    start.setHours(0, 0, 0, 0);
    return start.getTime();
  }, []);

  // Calculate today's totals on the FULL list before slicing for display.
  const allTodaySessions = useMemo(
    () =>
      (sessionsQuery.data ?? []).filter(
        (session) => new Date(session.startedAt).getTime() >= todayStart,
      ),
    [sessionsQuery.data, todayStart],
  );

  const todayFocusSessionsCount = allTodaySessions.filter((s) => s.mode === 'focus').length;
  const todayFocusSeconds = allTodaySessions
    .filter((session) => session.mode === 'focus')
    .reduce((sum, session) => sum + session.durationSeconds, 0);
  const recentTodaySessions = allTodaySessions.slice(0, 8);

  const progress = timer.totalMs === 0 ? 0 : 1 - timer.remainingMs / timer.totalMs;
  const modeLabel = MODE_LABELS[timer.mode];
  const isBreak = timer.mode !== 'focus';
  const ringStroke = isBreak ? 'var(--color-focus-amber)' : 'var(--color-accent)';

  // Initial card entrance choreography
  useGSAP(
    () => {
      const mm = gsap.matchMedia();
      mm.add(MOTION_CONDITIONS, (ctx) => {
        if (ctx.conditions?.reduceMotion) return;
        gsap.from('.pomo-card', {
          y: 14,
          opacity: 0,
          duration: 0.34,
          stagger: 0.055,
          ease: 'power2.out',
          clearProps: 'transform,opacity',
        });
      });
    },
    { scope: pageRef },
  );

  // Smooth GSAP progress ring update
  useGSAP(
    () => {
      if (!ringProgressRef.current) return;
      const targetOffset = RING_CIRCUMFERENCE * (1 - progress);
      const mm = gsap.matchMedia();
      mm.add(MOTION_CONDITIONS, (ctx) => {
        gsap.to(ringProgressRef.current, {
          strokeDashoffset: targetOffset,
          duration: ctx.conditions?.reduceMotion ? 0 : 0.35,
          ease: 'power2.out',
          overwrite: 'auto',
        });
      });
    },
    { scope: pageRef, dependencies: [progress] },
  );

  // Ambient breathing aura pulse while timer is actively running
  useGSAP(
    () => {
      const mm = gsap.matchMedia();
      mm.add(MOTION_CONDITIONS, (ctx) => {
        if (!timer.isRunning || ctx.conditions?.reduceMotion) {
          gsap.set('.timer-aura', { opacity: 0, scale: 1, svgOrigin: '120 120' });
          return;
        }
        gsap.fromTo(
          '.timer-aura',
          { opacity: 0.14, scale: 0.99, svgOrigin: '120 120' },
          {
            opacity: 0.34,
            scale: 1.045,
            svgOrigin: '120 120',
            duration: 2.2,
            repeat: -1,
            yoyo: true,
            ease: 'sine.inOut',
          },
        );
      });
    },
    { scope: pageRef, dependencies: [timer.isRunning, timer.mode], revertOnUpdate: true },
  );

  // Subtle readout settle on mode switch (Focus / Short break / Long break)
  useGSAP(
    () => {
      if (initialModeRef.current === timer.mode) return;
      initialModeRef.current = timer.mode;
      const mm = gsap.matchMedia();
      mm.add(MOTION_CONDITIONS, (ctx) => {
        if (ctx.conditions?.reduceMotion) return;
        gsap.fromTo(
          '.timer-readout',
          { y: 7, opacity: 0.5 },
          { y: 0, opacity: 1, duration: 0.26, ease: 'power2.out', clearProps: 'transform,opacity' },
        );
      });
    },
    { scope: pageRef, dependencies: [timer.mode] },
  );

  return (
    <div ref={pageRef} className="space-y-6">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-serif-display text-4xl text-[var(--color-ink)]">Pomodoro</h1>
          <p className="mt-1 max-w-2xl text-sm text-[var(--color-ink-muted)]">
            Stays running while you review flashcards across tabs, linked directly to your study
            decks.
          </p>
        </div>

        {validDeckId && (
          <Link
            to={`/review?deckId=${validDeckId}`}
            className="inline-flex min-h-[44px] items-center gap-2 rounded-lg border border-[var(--color-border)] bg-[var(--color-surface-elevated)] px-4 py-2 text-sm font-medium text-[var(--color-accent)] hover:bg-[var(--color-accent-soft)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-accent)]"
          >
            <BookOpen className="h-4 w-4" aria-hidden="true" />
            Review {activeDeckName}
          </Link>
        )}
      </header>

      {timer.saveError && (
        <div
          role="alert"
          className="rounded-xl border border-[var(--color-danger-border)] bg-[var(--color-danger-soft)] px-4 py-3 text-sm text-[var(--color-danger)]"
        >
          {timer.saveError}
        </div>
      )}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,2fr)_minmax(280px,1fr)] lg:items-start">
        <section
          aria-label="Pomodoro timer"
          className="pomo-card rounded-2xl border border-[var(--color-border)] bg-[var(--color-surface-elevated)] p-6 sm:p-10"
        >
          <div className="mx-auto max-w-xl text-center">
            <div className="inline-flex flex-wrap justify-center gap-1 rounded-full bg-[var(--color-surface-subtle)] p-1">
              {MODES.map((mode) => {
                const active = timer.mode === mode;
                const modeIsBreak = mode !== 'focus';
                return (
                  <button
                    key={mode}
                    type="button"
                    onClick={() => timer.selectMode(mode)}
                    aria-pressed={active}
                    className={`min-h-[40px] rounded-full px-4 py-1.5 text-xs font-semibold cursor-pointer transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-accent)] ${
                      active
                        ? modeIsBreak
                          ? 'bg-[var(--color-focus-amber-soft)] text-[var(--color-focus-amber)] shadow-sm'
                          : 'bg-[var(--color-surface-elevated)] text-[var(--color-ink)] shadow-sm'
                        : 'text-[var(--color-ink-muted)] hover:text-[var(--color-ink)]'
                    }`}
                  >
                    {MODE_LABELS[mode]}
                  </button>
                );
              })}
            </div>

            <div className="relative mx-auto mt-6 h-56 w-56 md:h-72 md:w-72">
              <svg viewBox="0 0 240 240" className="h-full w-full -rotate-90 overflow-visible" aria-hidden="true">
                <circle
                  className="timer-aura"
                  cx="120"
                  cy="120"
                  r={RING_RADIUS + 5}
                  fill="none"
                  stroke={ringStroke}
                  strokeWidth="6"
                  opacity="0"
                />
                <circle
                  cx="120"
                  cy="120"
                  r={RING_RADIUS}
                  fill="none"
                  stroke="var(--color-surface-subtle)"
                  strokeWidth="10"
                />
                <circle
                  ref={ringProgressRef}
                  cx="120"
                  cy="120"
                  r={RING_RADIUS}
                  fill="none"
                  stroke={ringStroke}
                  strokeWidth="10"
                  strokeLinecap="round"
                  strokeDasharray={RING_CIRCUMFERENCE}
                  strokeDashoffset={RING_CIRCUMFERENCE * (1 - progress)}
                  style={{ transition: 'stroke 200ms ease' }}
                />
              </svg>

              <div
                role="timer"
                aria-label={`${modeLabel}, ${formatTimerClock(timer.remainingMs)}`}
                className="timer-readout absolute inset-0 flex flex-col items-center justify-center gap-1"
              >
                <span
                  className={`text-xs font-semibold uppercase tracking-wider ${
                    isBreak ? 'text-[var(--color-focus-amber)]' : 'text-[var(--color-accent)]'
                  }`}
                >
                  {modeLabel}
                </span>
                <span className="font-mono-tabular text-5xl font-medium text-[var(--color-ink)] md:text-6xl">
                  {formatTimerClock(timer.remainingMs)}
                </span>
                <span className="max-w-[10rem] truncate text-xs text-[var(--color-ink-muted)]">
                  {activeDeckName}
                </span>
              </div>
            </div>

            <p className="mt-4 min-h-[1.25rem] text-sm text-[var(--color-ink-muted)]">
              {timer.isRunning
                ? 'Running across tabs. Switch to Review anytime — your countdown stays exact.'
                : timer.isActiveSession
                  ? 'Paused. Resume when ready.'
                  : timer.mode === 'focus'
                    ? 'Ready when you are.'
                    : 'Break time. Step away and recharge.'}
            </p>

            <div className="mt-5 grid grid-cols-3 gap-2 sm:flex sm:items-center sm:justify-center">
              <button
                type="button"
                onClick={timer.toggleStartPause}
                className={`col-span-3 inline-flex min-h-[44px] items-center justify-center gap-2 rounded-lg px-5 py-2.5 text-sm font-semibold text-white cursor-pointer focus-visible:outline-none focus-visible:ring-2 sm:col-span-1 ${
                  isBreak
                    ? 'bg-[var(--color-focus-amber)] hover:opacity-90 focus-visible:ring-[var(--color-focus-amber)]'
                    : 'bg-[var(--color-accent)] hover:bg-[var(--color-accent-hover)] focus-visible:ring-[var(--color-accent)]'
                }`}
              >
                {timer.isRunning ? (
                  <Pause className="h-4 w-4" aria-hidden="true" />
                ) : (
                  <Play className="h-4 w-4" aria-hidden="true" />
                )}
                {timer.isRunning
                  ? 'Pause'
                  : timer.isActiveSession
                    ? 'Resume'
                    : 'Start'}
              </button>
              <button
                type="button"
                onClick={timer.reset}
                className="col-span-1 col-start-1 inline-flex min-h-[44px] items-center justify-center gap-2 rounded-lg border border-[var(--color-border)] px-4 py-2.5 text-sm font-medium text-[var(--color-ink)] hover:bg-[var(--color-surface-subtle)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-accent)] cursor-pointer sm:col-auto"
              >
                <RotateCcw className="h-4 w-4" aria-hidden="true" />
                Reset
              </button>
              <button
                type="button"
                onClick={timer.skip}
                className="col-span-2 inline-flex min-h-[44px] items-center justify-center gap-2 rounded-lg border border-[var(--color-border)] px-4 py-2.5 text-sm font-medium text-[var(--color-ink)] hover:bg-[var(--color-surface-subtle)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-accent)] cursor-pointer sm:col-auto"
              >
                <SkipForward className="h-4 w-4" aria-hidden="true" />
                Skip
              </button>
            </div>

            <div
              className="mt-6 flex items-center justify-center gap-2"
              aria-label={`Completed rounds: ${timer.completedRounds} of ${timer.rounds}`}
            >
              {Array.from({ length: timer.rounds }, (_, index) => {
                const cycleCount = timer.completedRounds % timer.rounds;
                const isComplete =
                  timer.completedRounds > 0 &&
                  (cycleCount === 0 ? timer.mode === 'long_break' : index < cycleCount);
                const isCurrent = !isComplete && timer.mode === 'focus' && index === cycleCount;
                return (
                  <span
                    key={index}
                    className={`h-2.5 w-2.5 rounded-full transition-colors ${
                      isComplete
                        ? 'bg-[var(--color-accent)]'
                        : isCurrent
                          ? 'bg-[var(--color-accent)]/40 ring-2 ring-[var(--color-accent)]/20'
                          : 'bg-[var(--color-border)]'
                    }`}
                  />
                );
              })}
            </div>
          </div>
        </section>

        <aside className="space-y-4">
          <div className="pomo-card rounded-2xl border border-[var(--color-border)] bg-[var(--color-surface-elevated)] p-5">
            <h2 className="text-sm font-semibold text-[var(--color-ink)]">Session</h2>

            <label
              htmlFor="pomodoro-deck"
              className="mt-3 block text-xs font-medium text-[var(--color-ink-muted)]"
            >
              Linked deck
            </label>
            <select
              id="pomodoro-deck"
              value={validDeckId ?? ''}
              onChange={(event) => timer.setDeckId(event.target.value || null)}
              className="mt-1.5 min-h-[44px] w-full rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)] px-3 py-2 text-sm text-[var(--color-ink)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-accent)]"
            >
              <option value="">No deck linked</option>
              {decks.map((deck) => (
                <option key={deck.id} value={deck.id}>
                  {deck.name}
                </option>
              ))}
            </select>

            <p className="mt-2 text-xs text-[var(--color-ink-muted)]">
              {decksQuery.isLoading
                ? 'Loading decks...'
                : decksQuery.isError
                  ? 'Could not load decks right now.'
                  : 'Finished focus sessions are saved to this deck.'}
            </p>
          </div>

          <div className="pomo-card rounded-2xl border border-[var(--color-border)] bg-[var(--color-surface-elevated)] p-5">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-sm font-semibold text-[var(--color-ink)]">Ambient sound</h2>
              {timer.ambientSound !== 'off' && (
                <button
                  type="button"
                  onClick={() => timer.setAmbientSound('off')}
                  className="inline-flex min-h-[32px] items-center gap-1 rounded-md px-2 text-xs font-medium text-[var(--color-ink-muted)] hover:bg-[var(--color-surface-subtle)] hover:text-[var(--color-ink)] cursor-pointer"
                >
                  <VolumeX className="h-3.5 w-3.5" aria-hidden="true" />
                  Mute
                </button>
              )}
            </div>

            <div className="mt-3 grid grid-cols-3 gap-2">
              {(
                [
                  { id: 'rain', label: 'Rain', icon: CloudRain },
                  { id: 'brown', label: 'Brown', icon: Waves },
                  { id: 'cafe', label: 'Cafe', icon: Coffee },
                ] as Array<{ id: AmbientSoundId; label: string; icon: typeof CloudRain }>
              ).map(({ id, label, icon: Icon }) => {
                const active = timer.ambientSound === id;
                return (
                  <button
                    key={id}
                    type="button"
                    aria-pressed={active}
                    onClick={() => timer.setAmbientSound(active ? 'off' : id)}
                    className={`flex min-h-[44px] flex-col items-center justify-center gap-1 rounded-xl border px-2 py-2 text-xs font-medium transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-accent)] ${
                      active
                        ? 'border-[var(--color-accent)] bg-[var(--color-accent-soft)] text-[var(--color-accent)] font-semibold'
                        : 'border-[var(--color-border)] bg-[var(--color-surface)] text-[var(--color-ink-muted)] hover:text-[var(--color-ink)]'
                    }`}
                  >
                    <Icon className="h-4 w-4" aria-hidden="true" />
                    {label}
                  </button>
                );
              })}
            </div>

            {timer.ambientSound !== 'off' && (
              <label className="mt-3 flex items-center gap-2.5 text-xs text-[var(--color-ink-muted)]">
                <Volume2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <input
                  type="range"
                  min={0.05}
                  max={1}
                  step={0.05}
                  value={timer.ambientVolume}
                  onChange={(e) => timer.setAmbientVolume(Number(e.target.value))}
                  aria-label="Ambient sound volume"
                  className="w-full accent-[var(--color-accent)] cursor-pointer"
                />
              </label>
            )}
          </div>

          <div className="pomo-card rounded-2xl border border-[var(--color-border)] bg-[var(--color-surface-elevated)] p-5">
            <div className="flex items-center justify-between gap-3">
              <h2 className="text-sm font-semibold text-[var(--color-ink)]">Today</h2>
              <span className="font-mono-tabular text-xs text-[var(--color-ink-muted)]">
                {todayFocusSessionsCount} focus {todayFocusSessionsCount === 1 ? 'session' : 'sessions'}
              </span>
            </div>

            <p className="mt-3 font-mono-tabular text-3xl font-semibold tracking-tight text-[var(--color-ink)]">
              {formatDuration(todayFocusSeconds)}
            </p>
            <p className="text-xs text-[var(--color-ink-muted)]">focus time today</p>

            {sessionsQuery.isLoading ? (
              <p className="mt-4 text-sm text-[var(--color-ink-muted)]">Loading sessions...</p>
            ) : recentTodaySessions.length === 0 ? (
              <p className="mt-4 text-sm text-[var(--color-ink-muted)]">
                No focus sessions yet. Complete a session to see it here.
              </p>
            ) : (
              <ul className="mt-4 divide-y divide-[var(--color-border)]">
                {recentTodaySessions.map((session) => (
                  <li key={session.id} className="flex items-center justify-between gap-3 py-2.5">
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium text-[var(--color-ink)]">
                        {deckNameFor(session.deckId)}
                      </p>
                      <p className="text-xs text-[var(--color-ink-muted)]">
                        {session.mode === 'focus' ? 'Focus' : 'Break'} ·{' '}
                        {new Date(session.startedAt).toLocaleTimeString([], {
                          hour: '2-digit',
                          minute: '2-digit',
                        })}
                      </p>
                    </div>
                    <span className="font-mono-tabular text-xs text-[var(--color-ink-muted)]">
                      {formatDuration(session.durationSeconds)}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </div>

          <div className="pomo-card rounded-2xl border border-[var(--color-border)] bg-[var(--color-surface-elevated)] p-5">
            <div className="flex items-center justify-between gap-3">
              <h2 className="text-sm font-semibold text-[var(--color-ink)]">Timer</h2>
              <button
                type="button"
                onClick={() => setSettingsOpen(true)}
                id="pomodoro-settings-open"
                className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold text-[var(--color-accent)] hover:bg-[var(--color-accent-soft)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-accent)] cursor-pointer"
              >
                <Settings2 className="h-3.5 w-3.5" aria-hidden="true" />
                Settings
              </button>
            </div>

            <dl className="mt-3 space-y-1.5 text-sm">
              <div className="flex items-center justify-between gap-3">
                <dt className="text-[var(--color-ink-muted)]">Focus</dt>
                <dd className="font-mono-tabular text-[var(--color-ink)]">
                  {timer.settings.focusMinutes} min
                </dd>
              </div>
              <div className="flex items-center justify-between gap-3">
                <dt className="text-[var(--color-ink-muted)]">Short break</dt>
                <dd className="font-mono-tabular text-[var(--color-ink)]">
                  {timer.settings.shortBreakMinutes} min
                </dd>
              </div>
              <div className="flex items-center justify-between gap-3">
                <dt className="text-[var(--color-ink-muted)]">Long break</dt>
                <dd className="font-mono-tabular text-[var(--color-ink)]">
                  {timer.settings.longBreakMinutes} min
                </dd>
              </div>
              <div className="flex items-center justify-between gap-3">
                <dt className="text-[var(--color-ink-muted)]">Rounds</dt>
                <dd className="font-mono-tabular text-[var(--color-ink)]">
                  {timer.settings.rounds}
                </dd>
              </div>
            </dl>
          </div>
        </aside>
      </div>

      {settingsOpen && (
        <PomodoroSettingsModal
          settings={timer.settings}
          onClose={() => setSettingsOpen(false)}
          onSave={(nextSettings) => {
            timer.updateSettings(nextSettings);
            setSettingsOpen(false);
          }}
        />
      )}
    </div>
  );
}
