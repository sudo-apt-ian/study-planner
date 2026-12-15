import { Pause, Play, RotateCcw, Settings2, SkipForward } from 'lucide-react';
import { useMemo, useState } from 'react';
import { useDecks } from '@/features/decks/decksApi';
import { useLogStudySession, useStudySessions } from './pomodoroApi';
import {
  playCompletionChime,
  notifyCompletion,
  requestNotificationPermission,
  unlockAudio,
} from './pomodoroAlerts';
import { usePomodoroPrefs, type PomodoroSettings } from './pomodoroSettings';
import { usePomodoroTimer, type FocusMode, type TimerCompleteDetails } from './pomodoroTimer';
import { PomodoroSettingsModal } from './PomodoroSettingsModal';

const MODE_LABELS: Record<FocusMode, string> = {
  focus: 'Focus',
  short_break: 'Short break',
  long_break: 'Long break',
};

const MODES: FocusMode[] = ['focus', 'short_break', 'long_break'];

const RING_RADIUS = 104;
const RING_CIRCUMFERENCE = 2 * Math.PI * RING_RADIUS;

function formatTime(ms: number): string {
  const totalSeconds = Math.ceil(ms / 1000);
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;
  const pad = (value: number) => String(value).padStart(2, '0');

  return hours > 0
    ? `${hours}:${pad(minutes)}:${pad(seconds)}`
    : `${pad(minutes)}:${pad(seconds)}`;
}

function formatDuration(totalSeconds: number): string {
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.round((totalSeconds % 3600) / 60);

  if (hours > 0) return minutes > 0 ? `${hours}h ${minutes}m` : `${hours}h`;
  return `${minutes}m`;
}

function Timer({
  settings,
  deckId,
  deckName,
  onComplete,
}: {
  settings: PomodoroSettings;
  deckId: string | null;
  deckName: string;
  onComplete: (details: TimerCompleteDetails) => void;
}) {
  const timer = usePomodoroTimer(settings, deckId, onComplete);
  const progress = timer.totalMs === 0 ? 0 : 1 - timer.remainingMs / timer.totalMs;
  const modeLabel = MODE_LABELS[timer.mode];

  const handleStartPause = () => {
    unlockAudio();
    if (timer.isRunning) {
      timer.pause();
      return;
    }
    void requestNotificationPermission();
    timer.start();
  };

  return (
    <div className="mx-auto max-w-xl text-center">
      <div className="inline-flex flex-wrap justify-center gap-1 rounded-full bg-[var(--color-surface-subtle)] p-1">
        {MODES.map((mode) => (
          <button
            key={mode}
            type="button"
            onClick={() => timer.selectMode(mode)}
            aria-pressed={timer.mode === mode}
            className={`rounded-full px-3.5 py-1.5 text-xs font-medium cursor-pointer transition-colors ${
              timer.mode === mode
                ? 'bg-[var(--color-surface-elevated)] text-[var(--color-ink)] shadow-sm'
                : 'text-[var(--color-ink-muted)] hover:text-[var(--color-ink)]'
            }`}
          >
            {MODE_LABELS[mode]}
          </button>
        ))}
      </div>

      <div className="relative mx-auto mt-6 h-56 w-56 md:h-72 md:w-72">
        <svg viewBox="0 0 240 240" className="h-full w-full -rotate-90" aria-hidden="true">
          <circle
            cx="120"
            cy="120"
            r={RING_RADIUS}
            fill="none"
            stroke="var(--color-surface-subtle)"
            strokeWidth="10"
          />
          <circle
            cx="120"
            cy="120"
            r={RING_RADIUS}
            fill="none"
            stroke="var(--color-accent)"
            strokeWidth="10"
            strokeLinecap="round"
            strokeDasharray={RING_CIRCUMFERENCE}
            strokeDashoffset={RING_CIRCUMFERENCE * (1 - progress)}
            style={{ transition: 'stroke-dashoffset 250ms linear' }}
          />
        </svg>

        <div
          role="timer"
          aria-label={`${modeLabel}, ${formatTime(timer.remainingMs)}`}
          className="absolute inset-0 flex flex-col items-center justify-center gap-1"
        >
          <span className="text-xs font-semibold uppercase tracking-wider text-[var(--color-ink-muted)]">
            {modeLabel}
          </span>
          <span className="font-mono-tabular text-5xl font-medium text-[var(--color-ink)] md:text-6xl">
            {formatTime(timer.remainingMs)}
          </span>
          <span className="max-w-[10rem] truncate text-xs text-[var(--color-ink-muted)]">{deckName}</span>
        </div>
      </div>

      <p className="mt-4 min-h-[1.25rem] text-sm text-[var(--color-ink-muted)]">
        {timer.isRunning
          ? 'Running in the background. The countdown stays exact.'
          : timer.remainingMs < timer.totalMs && timer.remainingMs > 0
            ? 'Paused. Resume when ready.'
            : timer.mode === 'focus'
              ? 'Ready when you are.'
              : 'Break time. Start when ready.'}
      </p>

      <div className="mt-5 flex flex-wrap items-center justify-center gap-2">
        <button
          type="button"
          onClick={handleStartPause}
          className="inline-flex items-center gap-2 rounded-lg bg-[var(--color-accent)] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[var(--color-accent-hover)] cursor-pointer"
        >
          {timer.isRunning ? <Pause className="w-4 h-4" aria-hidden="true" /> : <Play className="w-4 h-4" aria-hidden="true" />}
          {timer.isRunning ? 'Pause' : timer.remainingMs < timer.totalMs ? 'Resume' : 'Start'}
        </button>
        <button
          type="button"
          onClick={timer.reset}
          className="inline-flex items-center gap-2 rounded-lg border border-[var(--color-border)] px-4 py-2.5 text-sm font-medium text-[var(--color-ink)] hover:bg-[var(--color-surface-subtle)] cursor-pointer"
        >
          <RotateCcw className="w-4 h-4" aria-hidden="true" />
          Reset
        </button>
        <button
          type="button"
          onClick={timer.skip}
          className="inline-flex items-center gap-2 rounded-lg border border-[var(--color-border)] px-4 py-2.5 text-sm font-medium text-[var(--color-ink)] hover:bg-[var(--color-surface-subtle)] cursor-pointer"
        >
          <SkipForward className="w-4 h-4" aria-hidden="true" />
          Skip
        </button>
      </div>

      <div
        className="mt-6 flex items-center justify-center gap-2"
        aria-label={`Completed rounds: ${timer.completedRounds} of ${timer.rounds}`}
      >
        {Array.from({ length: timer.rounds }, (_, index) => {
          const isComplete = index < timer.completedRounds;
          const isCurrent = !isComplete && timer.mode === 'focus' && index === timer.completedRounds;
          return (
            <span
              key={index}
              className={`h-2 w-2 rounded-full ${
                isComplete
                  ? 'bg-[var(--color-accent)]'
                  : isCurrent
                    ? 'bg-[var(--color-accent)]/40'
                    : 'bg-[var(--color-border)]'
              }`}
            />
          );
        })}
      </div>
    </div>
  );
}

export function PomodoroPage() {
  const { prefs, updateSettings, setDeckId } = usePomodoroPrefs();
  const decksQuery = useDecks();
  const sessionsQuery = useStudySessions(50);
  const logSession = useLogStudySession();

  const [settingsOpen, setSettingsOpen] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);

  const decks = decksQuery.data ?? [];
  const deckId =
    prefs.deckId !== null && decks.some((deck) => deck.id === prefs.deckId) ? prefs.deckId : null;
  const activeDeckName = deckId
    ? decks.find((deck) => deck.id === deckId)?.name ?? 'Unknown deck'
    : 'No deck linked';

  const deckNameFor = (id: string | null) =>
    id ? decks.find((deck) => deck.id === id)?.name ?? 'Unknown deck' : 'No deck';

  const handleComplete = (details: TimerCompleteDetails) => {
    playCompletionChime();
    notifyCompletion(
      details.finishedMode === 'focus' ? 'Focus complete' : 'Break over',
      'Your next session is ready.',
    );

    setSaveError(null);
    logSession.reset();
    logSession.mutate(
      {
        deckId: details.deckId,
        startedAt: details.startedAt ?? new Date().toISOString(),
        durationSeconds: details.durationSeconds,
        mode: details.finishedMode,
      },
      {
        onError: () => setSaveError('Could not save this session to your account.'),
      },
    );

    setNotice(
      details.finishedMode === 'focus'
        ? details.nextMode === 'long_break'
          ? 'Focus complete. You earned a long break.'
          : 'Focus complete. Take a short break.'
        : 'Break over. Ready to focus?',
    );
  };

  const timingKey = `${prefs.settings.focusMinutes}-${prefs.settings.shortBreakMinutes}-${prefs.settings.longBreakMinutes}-${prefs.settings.rounds}`;

  const todayStart = useMemo(() => {
    const start = new Date();
    start.setHours(0, 0, 0, 0);
    return start.getTime();
  }, []);

  const todaySessions = useMemo(
    () =>
      (sessionsQuery.data ?? [])
        .filter((session) => new Date(session.startedAt).getTime() >= todayStart)
        .slice(0, 8),
    [sessionsQuery.data, todayStart],
  );

  const todayFocusSeconds = todaySessions
    .filter((session) => session.mode === 'focus')
    .reduce((sum, session) => sum + session.durationSeconds, 0);

  return (
    <div className="space-y-6">
      <header>
        <p className="text-xs font-semibold uppercase tracking-wider text-[var(--color-accent)]">
          Focus tool
        </p>
        <h1 className="mt-1 text-3xl font-semibold tracking-tight text-[var(--color-ink)]">Pomodoro</h1>
        <p className="mt-1 max-w-2xl text-sm text-[var(--color-ink-muted)]">
          A focus timer with drift-free timing, optional deck linking, and automatic study-session
          logging.
        </p>
      </header>

      {notice && (
        <div
          role="status"
          className="rounded-xl border border-[var(--color-accent)]/25 bg-[var(--color-accent-soft)] px-4 py-3 text-sm text-[var(--color-accent)]"
        >
          {notice}
        </div>
      )}

      {saveError && (
        <div
          role="alert"
          className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-[var(--color-danger)]"
        >
          {saveError}
        </div>
      )}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,2fr)_minmax(280px,1fr)] lg:items-start">
        <section
          aria-label="Pomodoro timer"
          className="rounded-2xl border border-[var(--color-border)] bg-[var(--color-surface-elevated)] p-6 sm:p-10"
        >
          <Timer
            key={timingKey}
            settings={prefs.settings}
            deckId={deckId}
            deckName={activeDeckName}
            onComplete={handleComplete}
          />
        </section>

        <aside className="space-y-4">
          <div className="rounded-2xl border border-[var(--color-border)] bg-[var(--color-surface-elevated)] p-5">
            <h2 className="text-sm font-semibold text-[var(--color-ink)]">Session</h2>

            <label
              htmlFor="pomodoro-deck"
              className="mt-3 block text-xs font-medium text-[var(--color-ink-muted)]"
            >
              Linked deck
            </label>
            <select
              id="pomodoro-deck"
              value={deckId ?? ''}
              onChange={(event) => setDeckId(event.target.value || null)}
              className="mt-1 w-full rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)] px-3 py-2 text-sm text-[var(--color-ink)] focus:outline-none focus:ring-2 focus:ring-[var(--color-accent)]"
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
                  ? 'Open Decks to check the API connection.'
                  : 'Finished focus sessions are saved to this deck.'}
            </p>
          </div>

          <div className="rounded-2xl border border-[var(--color-border)] bg-[var(--color-surface-elevated)] p-5">
            <div className="flex items-center justify-between gap-3">
              <h2 className="text-sm font-semibold text-[var(--color-ink)]">Today</h2>
              <span className="text-xs text-[var(--color-ink-muted)]">
                {todaySessions.length} sessions
              </span>
            </div>

            <p className="mt-3 text-3xl font-semibold tracking-tight text-[var(--color-ink)]">
              {formatDuration(todayFocusSeconds)}
            </p>
            <p className="text-xs text-[var(--color-ink-muted)]">focus time today</p>

            {sessionsQuery.isLoading ? (
              <p className="mt-4 text-sm text-[var(--color-ink-muted)]">Loading sessions...</p>
            ) : todaySessions.length === 0 ? (
              <p className="mt-4 text-sm text-[var(--color-ink-muted)]">
                No focus sessions yet. Complete a session to see it here.
              </p>
            ) : (
              <ul className="mt-4 divide-y divide-[var(--color-border)]">
                {todaySessions.map((session) => (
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

          <div className="rounded-2xl border border-[var(--color-border)] bg-[var(--color-surface-elevated)] p-5">
            <div className="flex items-center justify-between gap-3">
              <h2 className="text-sm font-semibold text-[var(--color-ink)]">Timer</h2>
              <button
                type="button"
                onClick={() => setSettingsOpen(true)}
                id="pomodoro-settings-open"
                className="inline-flex items-center gap-1.5 rounded-lg px-2 py-1 text-xs font-semibold text-[var(--color-accent)] hover:bg-[var(--color-accent-soft)] cursor-pointer"
              >
                <Settings2 className="w-3.5 h-3.5" aria-hidden="true" />
                Settings
              </button>
            </div>

            <dl className="mt-3 space-y-1.5 text-sm">
              <div className="flex items-center justify-between gap-3">
                <dt className="text-[var(--color-ink-muted)]">Focus</dt>
                <dd className="font-mono-tabular text-[var(--color-ink)]">
                  {prefs.settings.focusMinutes} min
                </dd>
              </div>
              <div className="flex items-center justify-between gap-3">
                <dt className="text-[var(--color-ink-muted)]">Short break</dt>
                <dd className="font-mono-tabular text-[var(--color-ink)]">
                  {prefs.settings.shortBreakMinutes} min
                </dd>
              </div>
              <div className="flex items-center justify-between gap-3">
                <dt className="text-[var(--color-ink-muted)]">Long break</dt>
                <dd className="font-mono-tabular text-[var(--color-ink)]">
                  {prefs.settings.longBreakMinutes} min
                </dd>
              </div>
              <div className="flex items-center justify-between gap-3">
                <dt className="text-[var(--color-ink-muted)]">Rounds</dt>
                <dd className="font-mono-tabular text-[var(--color-ink)]">
                  {prefs.settings.rounds}
                </dd>
              </div>
            </dl>
          </div>
        </aside>
      </div>

      {settingsOpen && (
        <PomodoroSettingsModal
          settings={prefs.settings}
          onClose={() => setSettingsOpen(false)}
          onSave={(nextSettings) => {
            updateSettings(nextSettings);
            setSettingsOpen(false);
            setNotice('Timer settings saved and timer reset to focus.');
          }}
        />
      )}
    </div>
  );
}