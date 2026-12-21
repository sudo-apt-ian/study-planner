import type { DailyActivity, DueForecastDay, HeatmapDay } from '../types/stats.js';

const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

export function toUtcDateString(date: Date): string {
  return date.toISOString().slice(0, 10);
}

export function addUtcDays(date: Date, days: number): Date {
  const result = new Date(date);
  result.setUTCDate(result.getUTCDate() + days);
  return result;
}

function startOfUtcDay(date: Date): Date {
  return new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()));
}

/** Returns every UTC calendar day in a Gregorian year as YYYY-MM-DD strings. */
export function buildYearDays(year: number): string[] {
  if (!Number.isInteger(year) || year < 1970 || year > 2100) return [];

  const start = new Date(Date.UTC(year, 0, 1));
  const end = new Date(Date.UTC(year + 1, 0, 1));
  const days = Math.round((end.getTime() - start.getTime()) / 86_400_000);

  return Array.from({ length: days }, (_, index) => toUtcDateString(addUtcDays(start, index)));
}

/** Returns the last `days` calendar days (including today) as UTC YYYY-MM-DD strings. */
export function buildLastDays(days: number, today: Date = new Date()): string[] {
  if (days <= 0) return [];

  const todayUtc = startOfUtcDay(today);
  return Array.from({ length: days }, (_, index) =>
    toUtcDateString(addUtcDays(todayUtc, index - (days - 1))),
  );
}

/** Returns the next `days` calendar days starting with today as UTC YYYY-MM-DD strings. */
export function buildNextDays(days: number, today: Date = new Date()): string[] {
  if (days <= 0) return [];

  const todayUtc = startOfUtcDay(today);
  return Array.from({ length: days }, (_, index) => toUtcDateString(addUtcDays(todayUtc, index)));
}

/**
 * Calculates a current and longest streak of consecutive UTC days.
 * A streak counts if it ends today or yesterday (a missed today does not break
 * a streak that was active yesterday).
 */
export function calculateStreaks(
  activeDates: Iterable<string>,
  today: Date = new Date(),
): { currentStreak: number; longestStreak: number } {
  const todayString = toUtcDateString(today);
  const active = new Set(
    [...activeDates].filter((date) => DATE_PATTERN.test(date) && date <= todayString),
  );

  if (active.size === 0) {
    return { currentStreak: 0, longestStreak: 0 };
  }

  const yesterday = toUtcDateString(addUtcDays(startOfUtcDay(today), -1));
  let currentStreak = 0;

  if (active.has(todayString) || active.has(yesterday)) {
    const cursor = active.has(todayString) ? todayString : yesterday;
    currentStreak = 1;

    let previous = toUtcDateString(addUtcDays(startOfUtcDay(new Date(`${cursor}T00:00:00.000Z`)), -1));
    while (active.has(previous)) {
      currentStreak += 1;
      previous = toUtcDateString(addUtcDays(startOfUtcDay(new Date(`${previous}T00:00:00.000Z`)), -1));
    }
  }

  const sorted = [...active].sort();
  let longestStreak = 0;
  let run = 0;
  let previous: string | null = null;

  for (const date of sorted) {
    if (previous === null) {
      run = 1;
    } else {
      const expected = toUtcDateString(addUtcDays(startOfUtcDay(new Date(`${previous}T00:00:00.000Z`)), 1));
      run = expected === date ? run + 1 : 1;
    }

    longestStreak = Math.max(longestStreak, run);
    previous = date;
  }

  return { currentStreak, longestStreak };
}

export function calculateAccuracy(goodEasy: number, total: number): number {
  if (total <= 0) return 0;
  return Math.round((goodEasy / total) * 1000) / 10;
}

export function fillDailyActivity(
  dates: string[],
  reviewsByDate: ReadonlyMap<string, { reviews: number; goodEasy: number }>,
  focusByDate: ReadonlyMap<string, number>,
): DailyActivity[] {
  return dates.map((date) => {
    const review = reviewsByDate.get(date);
    return {
      date,
      reviews: review?.reviews ?? 0,
      goodEasy: review?.goodEasy ?? 0,
      focusMinutes: focusByDate.get(date) ?? 0,
    };
  });
}

export function fillDueForecast(
  dates: string[],
  dueByDate: ReadonlyMap<string, number>,
): DueForecastDay[] {
  return dates.map((date) => ({ date, dueCount: dueByDate.get(date) ?? 0 }));
}

export function fillHeatmap(
  dates: string[],
  reviewsByDate: ReadonlyMap<string, number>,
  focusByDate: ReadonlyMap<string, number>,
): HeatmapDay[] {
  return dates.map((date) => ({
    date,
    reviews: reviewsByDate.get(date) ?? 0,
    focusMinutes: focusByDate.get(date) ?? 0,
  }));
}