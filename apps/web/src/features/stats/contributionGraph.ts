import type { HeatmapDay } from '@study-planner/shared';

export type ContributionLevel = 0 | 1 | 2 | 3 | 4;

export type ContributionWeek = Array<HeatmapDay | null>;

export interface ContributionGrid {
  weeks: ContributionWeek[];
  monthLabels: Array<{ label: string; weekIndex: number }>;
  weekdayLabels: ReadonlyArray<{ label: string; row: number }>;
}

export const WEEKDAY_LABELS = [
  { label: 'Mon', row: 1 },
  { label: 'Wed', row: 3 },
  { label: 'Fri', row: 5 },
] as const;

const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

export function contributionLevel(reviews: number, focusMinutes: number): ContributionLevel {
  const safeReviews = Math.max(0, Math.trunc(reviews));
  const safeMinutes = Math.max(0, Math.trunc(focusMinutes));
  const score = safeReviews * 2 + Math.floor(safeMinutes / 10);

  if (score === 0) return 0;
  if (score <= 2) return 1;
  if (score <= 4) return 2;
  if (score <= 7) return 3;
  return 4;
}

export function countContributionDays(days: HeatmapDay[]): number {
  return days.filter((day) => contributionLevel(day.reviews, day.focusMinutes) > 0).length;
}

export function buildContributionGrid(days: HeatmapDay[], weekCount = 53): ContributionGrid {
  const sorted = [...days]
    .filter((day) => DATE_PATTERN.test(day.date))
    .sort((left, right) => left.date.localeCompare(right.date));
  const first = sorted[0];
  const startDow = first ? new Date(`${first.date}T00:00:00.000Z`).getUTCDay() : 0;

  const weeks: ContributionWeek[] = Array.from({ length: weekCount }, () =>
    Array.from({ length: 7 }, () => null),
  );

  sorted.forEach((day, index) => {
    const offset = index + startDow;
    const week = Math.floor(offset / 7);
    const row = offset % 7;
    if (week < weekCount && row >= 0 && row < 7) {
      weeks[week]![row] = day;
    }
  });

  const monthLabels: ContributionGrid['monthLabels'] = [];
  if (first) {
    const firstDate = new Date(`${first.date}T00:00:00.000Z`);
    const weekStart = new Date(firstDate);
    weekStart.setUTCDate(weekStart.getUTCDate() - startDow);
    const formatter = new Intl.DateTimeFormat('en-US', {
      month: 'short',
      timeZone: 'UTC',
    });
    const firstMonth = firstDate.getUTCMonth();
    let cursor = new Date(weekStart);
    let labeledMonth = -1;

    for (let weekIndex = 0; weekIndex < weekCount; weekIndex += 1) {
      const weekEnd = new Date(cursor);
      weekEnd.setUTCDate(weekEnd.getUTCDate() + 7);
      let monthLabelDate: Date | null = null;

      for (let offset = 0; offset < 7; offset += 1) {
        const candidate = new Date(cursor);
        candidate.setUTCDate(candidate.getUTCDate() + offset);
        if (candidate.getUTCDate() === 1) {
          monthLabelDate = candidate;
          break;
        }
      }

      if (weekIndex === 0) {
        if (firstMonth !== labeledMonth) {
          monthLabels.push({ label: formatter.format(firstDate), weekIndex });
          labeledMonth = firstMonth;
        }
      } else if (
        monthLabelDate &&
        monthLabelDate.getUTCMonth() !== labeledMonth
      ) {
        monthLabels.push({
          label: formatter.format(monthLabelDate),
          weekIndex,
        });
        labeledMonth = monthLabelDate.getUTCMonth();
      }

      cursor = weekEnd;
    }
  }

  return { weeks, monthLabels, weekdayLabels: WEEKDAY_LABELS };
}