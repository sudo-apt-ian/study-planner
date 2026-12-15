import { useCallback, useEffect, useRef, useState } from 'react';

export type FocusMode = 'focus' | 'short_break' | 'long_break';

export interface PomodoroSettings {
  focusMinutes: number;
  shortBreakMinutes: number;
  longBreakMinutes: number;
  rounds: number;
}

export interface TimerCompleteDetails {
  finishedMode: FocusMode;
  nextMode: FocusMode;
  nextRound: number;
  durationSeconds: number;
  startedAt: string | null;
  deckId: string | null;
}

export interface UsePomodoroTimerResult {
  mode: FocusMode;
  remainingMs: number;
  totalMs: number;
  isRunning: boolean;
  completedRounds: number;
  rounds: number;
  start: () => void;
  pause: () => void;
  reset: () => void;
  skip: () => void;
  selectMode: (mode: FocusMode) => void;
}

const durationFor = (settings: PomodoroSettings, mode: FocusMode): number => {
  if (mode === 'focus') return settings.focusMinutes * 60_000;
  if (mode === 'short_break') return settings.shortBreakMinutes * 60_000;
  return settings.longBreakMinutes * 60_000;
};



export function usePomodoroTimer(
  settings: PomodoroSettings,
  deckId: string | null,
  onComplete: (details: TimerCompleteDetails) => void,
): UsePomodoroTimerResult {
  const [mode, setMode] = useState<FocusMode>('focus');
  const [remainingMs, setRemainingMs] = useState(() => durationFor(settings, 'focus'));
  const [isRunning, setIsRunning] = useState(false);
  const [completedRounds, setCompletedRounds] = useState(0);
  const [sessionStartedAt, setSessionStartedAt] = useState<number | null>(null);

  const settingsRef = useRef(settings);
  const deckIdRef = useRef(deckId);
  useEffect(() => {
    settingsRef.current = settings;
    deckIdRef.current = deckId;
  }, [settings, deckId]);

  const endTimeRef = useRef<number | null>(null);
  const completedRef = useRef(false);
  const sessionRef = useRef({ mode, completedRounds, sessionStartedAt });
  const onCompleteRef = useRef(onComplete);

  useEffect(() => {
    sessionRef.current = { mode, completedRounds, sessionStartedAt };
  }, [mode, completedRounds, sessionStartedAt]);

  useEffect(() => {
    onCompleteRef.current = onComplete;
  }, [onComplete]);

  const start = useCallback(() => {
    if (isRunning) return;

    completedRef.current = false;
    const duration = durationFor(settingsRef.current, mode);

    if (remainingMs <= 0) {
      setRemainingMs(duration);
      endTimeRef.current = Date.now() + duration;
      setSessionStartedAt(Date.now());
    } else {
      endTimeRef.current = Date.now() + remainingMs;
      setSessionStartedAt((previous) => previous ?? Date.now());
    }

    setIsRunning(true);
  }, [isRunning, mode, remainingMs]);

  const pause = useCallback(() => {
    setIsRunning(false);
    endTimeRef.current = null;
  }, []);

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

    const current = sessionRef.current;
    if (current.mode === 'focus') {
      setMode('short_break');
      setRemainingMs(durationFor(settingsRef.current, 'short_break'));
    } else {
      setMode('focus');
      setRemainingMs(durationFor(settingsRef.current, 'focus'));
    }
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

  const complete = useCallback(() => {
    const current = sessionRef.current;
    const settings = settingsRef.current;
    const finishedMode = current.mode;

    if (finishedMode === 'focus') {
      const durationSeconds = settings.focusMinutes * 60;
      const startedAt = new Date(
        current.sessionStartedAt ?? Date.now() - durationSeconds * 1000,
      ).toISOString();
      const nextRound = current.completedRounds + 1;
      const nextMode = nextRound % settings.rounds === 0 ? 'long_break' : 'short_break';

      onCompleteRef.current({
        finishedMode,
        nextMode,
        nextRound,
        durationSeconds,
        startedAt,
        deckId: deckIdRef.current,
      });

      sessionRef.current = { mode: nextMode, completedRounds: nextRound, sessionStartedAt: null };
      setMode(nextMode);
      setCompletedRounds(nextRound);
      setRemainingMs(durationFor(settings, nextMode));
      setSessionStartedAt(null);
    } else {
      const nextMode: FocusMode = 'focus';

      const durationSeconds =
        finishedMode === 'short_break'
          ? settings.shortBreakMinutes * 60
          : settings.longBreakMinutes * 60;
      const startedAt = new Date(
        current.sessionStartedAt ?? Date.now() - durationSeconds * 1000,
      ).toISOString();

      onCompleteRef.current({
        finishedMode,
        nextMode,
        nextRound: current.completedRounds,
        durationSeconds,
        startedAt,
        deckId: deckIdRef.current,
      });

      sessionRef.current = {
        mode: nextMode,
        completedRounds: current.completedRounds,
        sessionStartedAt: null,
      };
      setMode(nextMode);
      setRemainingMs(durationFor(settings, nextMode));
      setSessionStartedAt(null);
    }

    setIsRunning(false);
    endTimeRef.current = null;
  }, []);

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

    // The interval keeps the display smooth; the timeout fires exactly at the
    // end even when the interval is throttled in a background tab.
    const intervalId = window.setInterval(tick, 250);
    const timeoutId = window.setTimeout(tick, Math.max(0, endTime - Date.now()));

    return () => {
      window.clearInterval(intervalId);
      window.clearTimeout(timeoutId);
    };
  }, [isRunning, complete]);

  return {
    mode,
    remainingMs,
    totalMs: durationFor(settingsRef.current, mode),
    isRunning,
    completedRounds,
    rounds: settings.rounds,
    start,
    pause,
    reset,
    skip,
    selectMode,
  };
}