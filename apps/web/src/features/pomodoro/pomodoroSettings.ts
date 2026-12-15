import { useEffect, useState } from 'react';

export interface PomodoroSettings {
  focusMinutes: number;
  shortBreakMinutes: number;
  longBreakMinutes: number;
  rounds: number;
}

export interface PomodoroPrefs {
  settings: PomodoroSettings;
  deckId: string | null;
}

export const DEFAULT_POMODORO_SETTINGS: PomodoroSettings = {
  focusMinutes: 25,
  shortBreakMinutes: 5,
  longBreakMinutes: 15,
  rounds: 4,
};

const STORAGE_KEY = 'study-planner:pomodoro-prefs:v1';

const LIMITS = {
  focusMinutes: [1, 180] as const,
  shortBreakMinutes: [1, 60] as const,
  longBreakMinutes: [1, 60] as const,
  rounds: [1, 8] as const,
};

const clampInteger = (value: unknown, min: number, max: number, fallback: number): number => {
  const parsed = typeof value === 'number' ? value : Number.parseInt(value as string, 10);
  if (!Number.isFinite(parsed)) return fallback;
  return Math.min(max, Math.max(min, Math.round(parsed)));
};

const parsePrefs = (raw: string | null): PomodoroPrefs => {
  if (!raw) {
    return { settings: DEFAULT_POMODORO_SETTINGS, deckId: null };
  }

  try {
    const parsed = JSON.parse(raw) as Partial<PomodoroPrefs>;
    const settings = (parsed.settings && typeof parsed.settings === 'object'
      ? (parsed.settings as Partial<PomodoroSettings>)
      : {}) as Partial<PomodoroSettings>;

    return {
      settings: {
        focusMinutes: clampInteger(settings.focusMinutes, ...LIMITS.focusMinutes, DEFAULT_POMODORO_SETTINGS.focusMinutes),
        shortBreakMinutes: clampInteger(
          settings.shortBreakMinutes,
          ...LIMITS.shortBreakMinutes,
          DEFAULT_POMODORO_SETTINGS.shortBreakMinutes,
        ),
        longBreakMinutes: clampInteger(
          settings.longBreakMinutes,
          ...LIMITS.longBreakMinutes,
          DEFAULT_POMODORO_SETTINGS.longBreakMinutes,
        ),
        rounds: clampInteger(settings.rounds, ...LIMITS.rounds, DEFAULT_POMODORO_SETTINGS.rounds),
      },
      deckId: typeof parsed.deckId === 'string' ? parsed.deckId : null,
    };
  } catch {
    return { settings: DEFAULT_POMODORO_SETTINGS, deckId: null };
  }
};

export function usePomodoroPrefs() {
  const [prefs, setPrefs] = useState<PomodoroPrefs>(() =>
    typeof localStorage === 'undefined'
      ? { settings: DEFAULT_POMODORO_SETTINGS, deckId: null }
      : parsePrefs(localStorage.getItem(STORAGE_KEY)),
  );

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(prefs));
    } catch {
      // Storage can be unavailable (private mode/quota); the session still works.
    }
  }, [prefs]);

  const updateSettings = (updates: Partial<PomodoroSettings>) => {
    setPrefs((current) => ({
      ...current,
      settings: { ...current.settings, ...updates },
    }));
  };

  const setDeckId = (deckId: string | null) => {
    setPrefs((current) => ({ ...current, deckId }));
  };

  return { prefs, updateSettings, setDeckId };
}