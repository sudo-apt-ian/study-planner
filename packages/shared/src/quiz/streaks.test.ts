import { describe, expect, it } from 'vitest';
import { calculateWeeklyStreak } from './streaks.js';

describe('calculateWeeklyStreak', () => {
  it('counts consecutive Monday-weeks', () => {
    expect(
      calculateWeeklyStreak([
        '2026-01-05',
        '2026-01-12',
        '2026-01-19',
      ]),
    ).toBe(3);
  });

  it('resets at a gap and accepts unsorted input', () => {
    expect(
      calculateWeeklyStreak([
        '2026-01-19',
        '2026-01-05',
        '2026-01-12',
      ]),
    ).toBe(3);
    expect(
      calculateWeeklyStreak(['2026-01-05', '2026-01-12', '2026-01-26']),
    ).toBe(1);
  });

  it('handles duplicates and empty input', () => {
    expect(calculateWeeklyStreak([])).toBe(0);
    expect(calculateWeeklyStreak(['2026-01-05', '2026-01-05'])).toBe(1);
  });
});