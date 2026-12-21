import { describe, expect, it } from 'vitest';
import {
  buildLastDays,
  buildNextDays,
  buildYearDays,
  calculateAccuracy,
  calculateStreaks,
  fillDailyActivity,
  fillDueForecast,
  fillHeatmap,
} from './overview.js';

const TODAY = new Date('2026-12-15T23:30:00.000Z');

describe('buildLastDays / buildNextDays', () => {
  it('builds the last 14 days ending today', () => {
    const days = buildLastDays(14, TODAY);
    expect(days).toHaveLength(14);
    expect(days[0]).toBe('2026-12-02');
    expect(days.at(-1)).toBe('2026-12-15');
  });

  it('builds the next 7 days starting today', () => {
    const days = buildNextDays(7, TODAY);
    expect(days[0]).toBe('2026-12-15');
    expect(days[1]).toBe('2026-12-16');
    expect(days.at(-1)).toBe('2026-12-21');
  });

  it('returns an empty list for a non-positive count', () => {
    expect(buildLastDays(0, TODAY)).toEqual([]);
    expect(buildNextDays(-1, TODAY)).toEqual([]);
  });
});

describe('buildYearDays', () => {
  it('builds 365 days for a normal year', () => {
    const days = buildYearDays(2025);
    expect(days).toHaveLength(365);
    expect(days[0]).toBe('2025-01-01');
    expect(days.at(-1)).toBe('2025-12-31');
  });

  it('builds 366 days for a leap year and includes February 29', () => {
    const days = buildYearDays(2024);
    expect(days).toHaveLength(366);
    expect(days).toContain('2024-02-29');
    expect(days.at(-1)).toBe('2024-12-31');
  });

  it('treats century years without a leap day correctly', () => {
    expect(buildYearDays(2100)).toHaveLength(365);
    expect(buildYearDays(2000)).toHaveLength(366);
  });

  it('returns an empty list for invalid or unsupported years', () => {
    expect(buildYearDays(1969)).toEqual([]);
    expect(buildYearDays(2101)).toEqual([]);
    expect(buildYearDays(2025.5)).toEqual([]);
  });
});

describe('calculateStreaks', () => {
  it('returns zeros when there are no active days', () => {
    expect(calculateStreaks([], TODAY)).toEqual({ currentStreak: 0, longestStreak: 0 });
  });

  it('counts a single day today', () => {
    expect(calculateStreaks(['2026-12-15'], TODAY)).toEqual({
      currentStreak: 1,
      longestStreak: 1,
    });
  });

  it('keeps a streak alive yesterday when today has not happened yet', () => {
    expect(
      calculateStreaks(['2026-12-13', '2026-12-14'], TODAY),
    ).toEqual({ currentStreak: 2, longestStreak: 2 });
  });

  it('resets the current streak when there is a gap at the end', () => {
    expect(
      calculateStreaks(['2026-12-12', '2026-12-13', '2026-12-15'], TODAY),
    ).toEqual({ currentStreak: 1, longestStreak: 2 });
  });

  it('calculates the longest streak across older history', () => {
    const dates = [
      '2026-12-01',
      '2026-12-02',
      '2026-12-03',
      '2026-12-04',
      '2026-12-05',
      '2026-12-06',
      '2026-12-07',
      '2026-11-20',
      '2026-11-21',
    ];

    expect(calculateStreaks(dates, TODAY)).toEqual({
      currentStreak: 0,
      longestStreak: 7,
    });
  });

  it('ignores future dates and unsorted input', () => {
    expect(
      calculateStreaks(['2026-12-16', '2026-12-14', '2026-12-15'], TODAY),
    ).toEqual({ currentStreak: 2, longestStreak: 2 });
  });
});

describe('calculateAccuracy', () => {
  it('returns zero for no reviews', () => {
    expect(calculateAccuracy(0, 0)).toBe(0);
  });

  it('calculates a rounded percentage', () => {
    expect(calculateAccuracy(3, 4)).toBe(75);
    expect(calculateAccuracy(1, 3)).toBe(33.3);
  });
});

describe('fill helpers', () => {
  it('fills missing days with zeros', () => {
    const daily = fillDailyActivity(
      ['2026-12-14', '2026-12-15'],
      new Map([['2026-12-15', { reviews: 3, goodEasy: 2 }]]),
      new Map([['2026-12-14', 45]]),
    );

    expect(daily).toEqual([
      { date: '2026-12-14', reviews: 0, goodEasy: 0, focusMinutes: 45 },
      { date: '2026-12-15', reviews: 3, goodEasy: 2, focusMinutes: 0 },
    ]);
  });

  it('fills the forecast and heatmap with zeros', () => {
    expect(
      fillDueForecast(['2026-12-15', '2026-12-16'], new Map([['2026-12-16', 4]])),
    ).toEqual([
      { date: '2026-12-15', dueCount: 0 },
      { date: '2026-12-16', dueCount: 4 },
    ]);

    expect(
      fillHeatmap(
        ['2026-12-15'],
        new Map([['2026-12-15', 2]]),
        new Map([['2026-12-15', 30]]),
      ),
    ).toEqual([{ date: '2026-12-15', reviews: 2, focusMinutes: 30 }]);
  });
});