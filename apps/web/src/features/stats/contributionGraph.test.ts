import type { HeatmapDay } from '@study-planner/shared';
import { describe, expect, it } from 'vitest';
import {
  buildContributionGrid,
  contributionLevel,
  countContributionDays,
} from './contributionGraph';

function day(date: string, reviews = 0, focusMinutes = 0): HeatmapDay {
  return { date, reviews, focusMinutes };
}

function isoDates(start: string, count: number): string[] {
  const base = new Date(`${start}T00:00:00.000Z`);
  return Array.from({ length: count }, (_, index) => {
    const date = new Date(base);
    date.setUTCDate(date.getUTCDate() + index);
    return date.toISOString().slice(0, 10);
  });
}

describe('contributionLevel', () => {
  it('returns zero for inactive days', () => {
    expect(contributionLevel(0, 0)).toBe(0);
    expect(contributionLevel(-1, -5)).toBe(0);
  });

  it('uses the same review/focus scoring as the previous heatmap', () => {
    expect(contributionLevel(1, 0)).toBe(1);
    expect(contributionLevel(2, 0)).toBe(2);
    expect(contributionLevel(3, 0)).toBe(3);
    expect(contributionLevel(5, 0)).toBe(4);
    expect(contributionLevel(0, 30)).toBe(2);
    expect(contributionLevel(0, 50)).toBe(3);
    expect(contributionLevel(0, 70)).toBe(3);
    expect(contributionLevel(0, 80)).toBe(4);
  });
});

describe('buildContributionGrid', () => {
  it('builds a 53-week grid with every day placed in UTC', () => {
    const days = isoDates('2026-01-01', 365).map((date, index) =>
      day(date, index % 7 === 0 ? 2 : 0),
    );
    const grid = buildContributionGrid(days);

    expect(grid.weeks).toHaveLength(53);
    expect(grid.weeks.every((week) => week)).toBe(true);
    expect(grid.weeks.flat().filter((entry): entry is HeatmapDay => entry !== null)).toHaveLength(365);
    expect(grid.monthLabels[0]?.label).toBe('Jan');
    expect(grid.monthLabels.map((label) => label.label)).toContain('Dec');
    expect(grid.monthLabels.at(-1)?.label).toBe('Jan');
    expect(grid.monthLabels.every((label, index, labels) => index === 0 || label.weekIndex > labels[index - 1]!.weekIndex)).toBe(true);
    expect(grid.weekdayLabels.map((label) => label.label)).toEqual(['Mon', 'Wed', 'Fri']);
  });

  it('labels the first month when the window starts mid-month', () => {
    const grid = buildContributionGrid([day('2026-01-31', 2), day('2026-04-01', 0)]);

    expect(grid.monthLabels[0]?.label).toBe('Jan');
    expect(grid.monthLabels.map((label) => label.label)).toContain('Apr');
  });

  it('returns an empty 53-week grid for no days', () => {
    const grid = buildContributionGrid([]);

    expect(grid.weeks).toHaveLength(53);
    expect(grid.monthLabels).toEqual([]);
    expect(grid.weeks.every((week) => week.every((entry) => entry === null))).toBe(true);
  });

  it('counts days with a level above zero', () => {
    const days = [day('2026-01-01', 1, 0), day('2026-01-02', 0, 0), day('2026-01-03', 0, 30)];

    expect(countContributionDays(days)).toBe(2);
  });
});