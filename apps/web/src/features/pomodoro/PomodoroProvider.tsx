import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { useToast } from '@/components/ToastProvider';
import { ambientAudio, type AmbientSoundId } from './ambientAudio';
import {
  notifyCompletion,
  playCompletionChime,
  requestNotificationPermission,
  unlockAudio,
} from './pomodoroAlerts';
import { useLogStudySession } from './pomodoroApi';
import { usePomodoroPrefs, type PomodoroSettings } from './pomodoroSettings';
import type { FocusMode } from './pomodoroTimer';

interface PersistedTimerState {
  mode: FocusMode;
  remainingMs: number;
  endTime: number | null;
  isRunning: boolean;
  completedRounds: number;
  sessionStartedAt: number | null;
}

const RUNTIME_STORAGE_KEY = 'kwaderno.pomodoro.runtime';
const BASE_TITLE = 'Kwaderno — Spaced Repetition & Focus';

const MODE_LABELS: Record<FocusMode, string> = {
  focus: 'Focus',
  short_break: 'Short break',
  long_break: 'Long break',
};

function durationFor(settings: PomodoroSettings, mode: FocusMode): number {
  if (mode === 'focus') return settings.focusMinutes * 60_000;
  if (mode === 'short_break') return settings.shortBreakMinutes * 60_000;
  return settings.longBreakMinutes * 60_000;
}

export function formatTimerClock(ms: number): string {
  const totalSeconds = Math.ceil(Math.max(0, ms) / 1000);
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;
  const pad = (value: number) => String(value).padStart(2, '0');

  return hours > 0
    ? `${hours}:${pad(minutes)}:${pad(seconds)}`
    : `${pad(minutes)}:${pad(seconds)}`;
}

function loadRuntimeState(settings: PomodoroSettings): PersistedTimerState {
  const fallback: PersistedTimerState = {
    mode: 'focus',
    remainingMs: durationFor(settings, 'focus'),
    endTime: null,
    isRunning: false,
    completedRounds: 0,
    sessionStartedAt: null,
  };

  if (typeof window === 'undefined') return fallback;

  try {
    const raw = window.localStorage.getItem(RUNTIME_STORAGE_KEY);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw) as Partial<PersistedTimerState>;
    const mode: FocusMode =
      parsed.mode === 'short_break' || parsed.mode === 'long_break' ? parsed.mode : 'focus';
    const completedRounds =
      typeof parsed.completedRounds === 'number' && parsed.completedRounds >= 0
        ? Math.floor(parsed.completedRounds)
        : 0;

    if (parsed.isRunning && typeof parsed.endTime === 'number') {
      const remaining = Math.max(0, parsed.endTime - Date.now());
      if (remaining > 0) {
        return {
          mode,
          remainingMs: remaining,
          endTime: parsed.endTime,
          isRunning: true,
          completedRounds,
          sessionStartedAt:
            typeof parsed.sessionStartedAt === 'number' ? parsed.sessionStartedAt : Date.now(),
        };
      }
    }

    const total = durationFor(settings, mode);
    const remaining =
      typeof parsed.remainingMs === 'number' && parsed.remainingMs > 0 && parsed.remainingMs <= total
        ? parsed.remainingMs
        : total;

    return {
      mode,
      remainingMs: remaining,
      endTime: null,
      isRunning: false,
      completedRounds,
      sessionStartedAt: typeof parsed.sessionStartedAt === 'number' ? parsed.sessionStartedAt : null,
    };
  } catch {
    return fallback;
  }
}

interface PomodoroContextValue {
  settings: PomodoroSettings;
  deckId: string | null;
  mode: FocusMode;
  remainingMs: number;
  totalMs: number;
  isRunning: boolean;
  isActiveSession: boolean;
  completedRounds: number;
  rounds: number;
  saveError: string | null;
  ambientSound: AmbientSoundId;
  ambientVolume: number;
  start: () => void;
  pause: () => void;
  toggleStartPause: () => void;
  startFocusForDeck: (deckId: string) => void;
  reset: () => void;
  skip: () => void;
  selectMode: (mode: FocusMode) => void;
  setDeckId: (deckId: string | null) => void;
  updateSettings: (nextSettings: PomodoroSettings) => void;
  setAmbientSound: (sound: AmbientSoundId) => void;
  setAmbientVolume: (volume: number) => void;
}

const PomodoroContext = createContext<PomodoroContextValue | null>(null);

export function PomodoroProvider({ children }: { children: ReactNode }) {
  const { prefs, updateSettings: savePrefsSettings, setDeckId } = usePomodoroPrefs();
  const logSession = useLogStudySession();
  const { toast } = useToast();

  const initial = useRef<PersistedTimerState | null>(null);
  if (initial.current === null) {
    initial.current = loadRuntimeState(prefs.settings);
  }

  const [mode, setMode] = useState<FocusMode>(initial.current.mode);
  const [remainingMs, setRemainingMs] = useState<number>(initial.current.remainingMs);
  const [isRunning, setIsRunning] = useState<boolean>(initial.current.isRunning);
  const [completedRounds, setCompletedRounds] = useState<number>(initial.current.completedRounds);
  const [sessionStartedAt, setSessionStartedAt] = useState<number | null>(
    initial.current.sessionStartedAt,
  );
  const [saveError, setSaveError] = useState<string | null>(null);
  const [ambientSound, setAmbientSoundState] = useState<AmbientSoundId>('off');
  const [ambientVolume, setAmbientVolumeState] = useState(0.3);

  useEffect(() => {
    return () => {
      ambientAudio.stop();
    };
  }, []);

  const setAmbientSound = useCallback(
    (sound: AmbientSoundId) => {
      setAmbientSoundState(sound);
      ambientAudio.play(sound, ambientVolume);
    },
    [ambientVolume],
  );

  const setAmbientVolume = useCallback((volume: number) => {
    setAmbientVolumeState(volume);
    ambientAudio.setVolume(volume);
  }, []);

  const endTimeRef = useRef<number | null>(initial.current.endTime);
  const completedRef = useRef(false);
  const settingsRef = useRef(prefs.settings);
  const deckIdRef = useRef(prefs.deckId);
  const sessionRef = useRef({ mode, completedRounds, sessionStartedAt });

  useEffect(() => {
    settingsRef.current = prefs.settings;
    deckIdRef.current = prefs.deckId;
  }, [prefs.settings, prefs.deckId]);

  useEffect(() => {
    sessionRef.current = { mode, completedRounds, sessionStartedAt };
  }, [mode, completedRounds, sessionStartedAt]);

  // Persist runtime state so route switches and reloads preserve the timer.
  useEffect(() => {
    try {
      const snapshot: PersistedTimerState = {
        mode,
        remainingMs,
        endTime: isRunning ? endTimeRef.current : null,
        isRunning,
        completedRounds,
        sessionStartedAt,
      };
      window.localStorage.setItem(RUNTIME_STORAGE_KEY, JSON.stringify(snapshot));
    } catch {
      // Ignore storage failures.
    }
  }, [mode, remainingMs, isRunning, completedRounds, sessionStartedAt]);

  // Keep tab title synced while timer is running.
  useEffect(() => {
    if (isRunning) {
      document.title = `${formatTimerClock(remainingMs)} · ${MODE_LABELS[mode]} — Kwaderno`;
    } else {
      document.title = BASE_TITLE;
    }
    return () => {
      document.title = BASE_TITLE;
    };
  }, [isRunning, remainingMs, mode]);

  const complete = useCallback(() => {
    const current = sessionRef.current;
    const settings = settingsRef.current;
    const finishedMode = current.mode;

    const durationSeconds =
      finishedMode === 'focus'
        ? settings.focusMinutes * 60
        : finishedMode === 'short_break'
          ? settings.shortBreakMinutes * 60
          : settings.longBreakMinutes * 60;

    const startedAt = new Date(
      current.sessionStartedAt ?? Date.now() - durationSeconds * 1000,
    ).toISOString();

    let nextMode: FocusMode = 'focus';
    let nextRound = current.completedRounds;

    if (finishedMode === 'focus') {
      nextRound = current.completedRounds + 1;
      nextMode = nextRound % settings.rounds === 0 ? 'long_break' : 'short_break';
    }

    playCompletionChime();
    notifyCompletion(
      finishedMode === 'focus' ? 'Focus complete' : 'Break over',
      finishedMode === 'focus'
        ? nextMode === 'long_break'
          ? 'You earned a long break.'
          : 'Time for a short break.'
        : 'Ready for your next focus session.',
    );

    setSaveError(null);
    logSession.mutate(
      {
        deckId: deckIdRef.current,
        startedAt,
        durationSeconds,
        mode: finishedMode,
      },
      {
        onError: () => {
          setSaveError('Could not save this session to your account.');
          toast({
            tone: 'error',
            message: 'Timer finished, but saving the session failed.',
          });
        },
      },
    );

    toast({
      tone: 'success',
      message:
        finishedMode === 'focus'
          ? nextMode === 'long_break'
            ? 'Focus complete — time for a long break!'
            : 'Focus complete — take a short break.'
          : 'Break over — ready to focus.',
    });

    sessionRef.current = { mode: nextMode, completedRounds: nextRound, sessionStartedAt: null };
    setMode(nextMode);
    setCompletedRounds(nextRound);
    setRemainingMs(durationFor(settings, nextMode));
    setSessionStartedAt(null);
    setIsRunning(false);
    endTimeRef.current = null;
  }, [logSession, toast]);

  useEffect(() => {
    if (!isRunning) return;

    const endTime = endTimeRef.current;
    if (endTime === null) return;

    const tick = () => {
      const remaining = Math.max(0, endTime - Date.now());
      setRemainingMs(remaining);

      if (remaining === 0 && !completedRef.current) {
        completedRef.current = true;
        setIsRunning(false);
        complete();
      }
    };

    tick();

    const intervalId = window.setInterval(tick, 250);
    const timeoutId = window.setTimeout(tick, Math.max(0, endTime - Date.now()));

    return () => {
      window.clearInterval(intervalId);
      window.clearTimeout(timeoutId);
    };
  }, [isRunning, complete]);

  const start = useCallback(() => {
    if (isRunning) return;

    unlockAudio();
    void requestNotificationPermission();
    completedRef.current = false;

    const duration = durationFor(settingsRef.current, mode);
    if (remainingMs <= 0) {
      setRemainingMs(duration);
      endTimeRef.current = Date.now() + duration;
      setSessionStartedAt(Date.now());
    } else {
      endTimeRef.current = Date.now() + remainingMs;
      setSessionStartedAt((prev) => prev ?? Date.now());
    }

    setIsRunning(true);
  }, [isRunning, mode, remainingMs]);

  const pause = useCallback(() => {
    if (!isRunning) return;
    const remaining =
      endTimeRef.current !== null ? Math.max(0, endTimeRef.current - Date.now()) : remainingMs;
    setRemainingMs(remaining);
    setIsRunning(false);
    endTimeRef.current = null;
  }, [isRunning, remainingMs]);

  const toggleStartPause = useCallback(() => {
    if (isRunning) {
      pause();
    } else {
      start();
    }
  }, [isRunning, pause, start]);

  const startFocusForDeck = useCallback(
    (targetDeckId: string) => {
      unlockAudio();
      void requestNotificationPermission();
      setDeckId(targetDeckId);
      deckIdRef.current = targetDeckId;

      const duration = durationFor(settingsRef.current, 'focus');
      completedRef.current = false;
      setMode('focus');
      setRemainingMs(duration);
      endTimeRef.current = Date.now() + duration;
      setSessionStartedAt(Date.now());
      setIsRunning(true);
    },
    [setDeckId],
  );

  const reset = useCallback(() => {
    setIsRunning(false);
    endTimeRef.current = null;
    completedRef.current = false;
    setRemainingMs(durationFor(settingsRef.current, mode));
    setSessionStartedAt(null);
  }, [mode]);

  const skip = useCallback(() => {
    setIsRunning(false);
    endTimeRef.current = null;
    completedRef.current = false;

    const nextMode: FocusMode = sessionRef.current.mode === 'focus' ? 'short_break' : 'focus';
    setMode(nextMode);
    setRemainingMs(durationFor(settingsRef.current, nextMode));
    setSessionStartedAt(null);
  }, []);

  const selectMode = useCallback((nextMode: FocusMode) => {
    setIsRunning(false);
    endTimeRef.current = null;
    completedRef.current = false;
    setMode(nextMode);
    setRemainingMs(durationFor(settingsRef.current, nextMode));
    setSessionStartedAt(null);
  }, []);

  const updateSettings = useCallback(
    (nextSettings: PomodoroSettings) => {
      const prevTotal = durationFor(settingsRef.current, mode);
      savePrefsSettings(nextSettings);
      settingsRef.current = nextSettings;

      // Only update the active countdown immediately when the timer is idle at full duration.
      // Running or paused sessions honor "Changes apply to the next timer session."
      if (!isRunning && remainingMs >= prevTotal) {
        setRemainingMs(durationFor(nextSettings, mode));
        toast({ message: 'Timer settings saved.' });
      } else {
        toast({
          tone: 'info',
          message: 'Settings saved — they will apply to your next session.',
        });
      }
    },
    [isRunning, mode, remainingMs, savePrefsSettings, toast],
  );

  const totalMs = durationFor(prefs.settings, mode);
  const isActiveSession = isRunning || (remainingMs < totalMs && remainingMs > 0);

  return (
    <PomodoroContext.Provider
      value={{
        settings: prefs.settings,
        deckId: prefs.deckId,
        mode,
        remainingMs,
        totalMs,
        isRunning,
        isActiveSession,
        completedRounds,
        rounds: prefs.settings.rounds,
        saveError,
        ambientSound,
        ambientVolume,
        start,
        pause,
        toggleStartPause,
        startFocusForDeck,
        reset,
        skip,
        selectMode,
        setDeckId,
        updateSettings,
        setAmbientSound,
        setAmbientVolume,
      }}
    >
      {children}
    </PomodoroContext.Provider>
  );
}

export function usePomodoro(): PomodoroContextValue {
  const ctx = useContext(PomodoroContext);
  if (!ctx) {
    throw new Error('usePomodoro must be used inside <PomodoroProvider>');
  }
  return ctx;
}
