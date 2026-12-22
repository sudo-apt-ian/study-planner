import type { DailyActivity, HeatmapDay } from '@study-planner/shared';
import { useEffect, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import {
  buildContributionGrid,
  contributionLevel,
  countContributionDays,
} from './contributionGraph';

const CHART_WIDTH = 720;
const CHART_HEIGHT = 240;
const PADDING = { top: 18, right: 16, bottom: 38, left: 44 };

const HEATMAP_LEVEL_VARS = [
  'var(--heat-0)',
  'var(--heat-1)',
  'var(--heat-2)',
  'var(--heat-3)',
  'var(--heat-4)',
];

export function formatDateLabel(dateString: string, options: { year?: boolean } = {}): string {
  const date = new Date(`${dateString}T00:00:00.000Z`);
  return new Intl.DateTimeFormat('en-US', {
    month: 'short',
    day: 'numeric',
    ...(options.year ? { year: 'numeric' } : {}),
    timeZone: 'UTC',
  }).format(date);
}

function getUniqueTicks(max: number): number[] {
  const raw = [0, 0.25, 0.5, 0.75, 1].map((t) => Math.round(max * t));
  return [...new Set(raw)];
}

export function ReviewsBarChart({ data }: { data: DailyActivity[] }) {
  const [activeDay, setActiveDay] = useState<DailyActivity | null>(null);
  const plotWidth = CHART_WIDTH - PADDING.left - PADDING.right;
  const plotHeight = CHART_HEIGHT - PADDING.top - PADDING.bottom;
  const chartBottom = PADDING.top + plotHeight;
  const max = Math.max(...data.map((day) => day.reviews), 1);
  const ticks = getUniqueTicks(max);
  const band = plotWidth / data.length;
  const barWidth = Math.max(8, Math.min(22, band * 0.58));

  return (
    <div>
      <div className="mb-2 flex flex-wrap items-center justify-between gap-2 text-xs text-[var(--color-ink-muted)]">
        <div className="flex flex-wrap items-center gap-4">
          <span className="flex items-center gap-1.5">
            <span
              className="h-2.5 w-2.5 rounded-[2px] bg-[var(--color-accent)]"
              aria-hidden="true"
            />
            Good/Easy
          </span>
          <span className="flex items-center gap-1.5">
            <span
              className="h-2.5 w-2.5 rounded-[2px] bg-[var(--color-border)]"
              aria-hidden="true"
            />
            Hard/Again
          </span>
        </div>
        <span className="font-mono-tabular text-[11px] text-[var(--color-ink)]">
          {activeDay
            ? `${formatDateLabel(activeDay.date)}: ${activeDay.reviews} reviews (${activeDay.goodEasy} Good/Easy)`
            : 'Tap or hover a bar for details'}
        </span>
      </div>

      <svg
        viewBox={`0 0 ${CHART_WIDTH} ${CHART_HEIGHT}`}
        role="img"
        aria-label={`Reviews per day for the last ${data.length} days`}
        className="h-auto w-full"
        onMouseLeave={() => setActiveDay(null)}
      >
        {ticks.map((value) => {
          const y = chartBottom - (value / max) * plotHeight;
          return (
            <g key={value}>
              <line
                x1={PADDING.left}
                x2={CHART_WIDTH - PADDING.right}
                y1={y}
                y2={y}
                stroke="var(--color-border)"
                strokeWidth={1}
              />
              <text
                x={PADDING.left - 8}
                y={y + 4}
                textAnchor="end"
                fontSize={12}
                fill="var(--color-ink-muted)"
              >
                {value}
              </text>
            </g>
          );
        })}

        <line
          x1={PADDING.left}
          x2={CHART_WIDTH - PADDING.right}
          y1={chartBottom}
          y2={chartBottom}
          stroke="var(--color-border)"
          strokeWidth={1}
        />

        {data.map((day, index) => {
          const x = PADDING.left + index * band + (band - barWidth) / 2;
          const totalHeight = (day.reviews / max) * plotHeight;
          const goodHeight = (day.goodEasy / max) * plotHeight;
          const restHeight = Math.max(0, totalHeight - goodHeight);
          const isSelected = activeDay?.date === day.date;

          return (
            <g
              key={day.date}
              onMouseEnter={() => setActiveDay(day)}
              onClick={() => setActiveDay(day)}
              className="cursor-pointer"
            >
              <rect
                x={PADDING.left + index * band}
                y={PADDING.top}
                width={band}
                height={plotHeight}
                fill={isSelected ? 'var(--color-surface-subtle)' : 'transparent'}
                opacity={isSelected ? 0.5 : 0}
              />
              <rect
                x={x}
                y={chartBottom - totalHeight}
                width={barWidth}
                height={restHeight}
                fill="var(--color-border)"
                rx={2}
              />
              <rect
                x={x}
                y={chartBottom - goodHeight}
                width={barWidth}
                height={goodHeight}
                fill="var(--color-accent)"
                rx={2}
              />
            </g>
          );
        })}

        {data.map((day, index) => {
          const showLabel = index % 2 === 0 || index === data.length - 1;
          if (!showLabel) return null;
          return (
            <text
              key={`label-${day.date}`}
              x={PADDING.left + index * band + band / 2}
              y={CHART_HEIGHT - 10}
              textAnchor="middle"
              fontSize={12}
              fill="var(--color-ink-muted)"
            >
              {formatDateLabel(day.date)}
            </text>
          );
        })}
      </svg>
    </div>
  );
}

export function AccuracyChart({
  data,
  overallAccuracy,
}: {
  data: DailyActivity[];
  overallAccuracy: number;
}) {
  const [activePoint, setActivePoint] = useState<{ date: string; accuracy: number } | null>(null);
  const plotWidth = CHART_WIDTH - PADDING.left - PADDING.right;
  const plotHeight = CHART_HEIGHT - PADDING.top - PADDING.bottom;
  const chartBottom = PADDING.top + plotHeight;
  const points = data
    .map((day, index) => {
      if (day.reviews === 0) return null;
      const accuracy = (day.goodEasy / day.reviews) * 100;
      return {
        date: day.date,
        accuracy,
        x: PADDING.left + ((index + 0.5) / data.length) * plotWidth,
        y: chartBottom - (accuracy / 100) * plotHeight,
      };
    })
    .filter((point): point is NonNullable<typeof point> => point !== null);

  if (points.length === 0) {
    return (
      <div className="flex h-52 items-center justify-center rounded-xl border border-dashed border-[var(--color-border)] text-sm text-[var(--color-ink-muted)]">
        No reviews in the last 14 days yet.
      </div>
    );
  }

  const linePath = points
    .map((point, index) => `${index === 0 ? 'M' : 'L'} ${point.x} ${point.y}`)
    .join(' ');
  const areaPath =
    points.length > 1
      ? `${linePath} L ${points[points.length - 1]!.x} ${chartBottom} L ${points[0]!.x} ${chartBottom} Z`
      : '';

  return (
    <div>
      <div className="mb-2 flex flex-wrap items-center justify-between gap-2 text-xs text-[var(--color-ink-muted)]">
        <span className="flex items-center gap-1.5">
          <span
            className="inline-block w-4 border-t-2 border-dashed border-[var(--color-focus-amber)]"
            aria-hidden="true"
          />
          Overall avg ({overallAccuracy}%)
        </span>
        <span className="font-mono-tabular text-[11px] text-[var(--color-ink)]">
          {activePoint
            ? `${formatDateLabel(activePoint.date)}: ${activePoint.accuracy.toFixed(0)}% Good/Easy`
            : 'Tap or hover a point for details'}
        </span>
      </div>

      <svg
        viewBox={`0 0 ${CHART_WIDTH} ${CHART_HEIGHT}`}
        role="img"
        aria-label={`Accuracy trend over the last ${data.length} days, overall ${overallAccuracy}%`}
        className="h-auto w-full"
        onMouseLeave={() => setActivePoint(null)}
      >
        <defs>
          <linearGradient id="accuracy-area" x1="0" x2="0" y1="0" y2="1">
            <stop offset="0%" stopColor="var(--color-accent)" stopOpacity="0.22" />
            <stop offset="100%" stopColor="var(--color-accent)" stopOpacity="0" />
          </linearGradient>
        </defs>

        {[0, 50, 100].map((value) => {
          const y = chartBottom - (value / 100) * plotHeight;
          return (
            <g key={value}>
              <line
                x1={PADDING.left}
                x2={CHART_WIDTH - PADDING.right}
                y1={y}
                y2={y}
                stroke="var(--color-border)"
                strokeWidth={1}
              />
              <text
                x={PADDING.left - 8}
                y={y + 4}
                textAnchor="end"
                fontSize={12}
                fill="var(--color-ink-muted)"
              >
                {value}%
              </text>
            </g>
          );
        })}

        <line
          x1={PADDING.left}
          x2={CHART_WIDTH - PADDING.right}
          y1={chartBottom}
          y2={chartBottom}
          stroke="var(--color-border)"
          strokeWidth={1}
        />

        {areaPath && <path d={areaPath} fill="url(#accuracy-area)" />}

        <path
          d={linePath}
          fill="none"
          stroke="var(--color-accent)"
          strokeWidth={2.5}
          strokeLinecap="round"
          strokeLinejoin="round"
        />

        <line
          x1={PADDING.left}
          x2={CHART_WIDTH - PADDING.right}
          y1={chartBottom - (overallAccuracy / 100) * plotHeight}
          y2={chartBottom - (overallAccuracy / 100) * plotHeight}
          stroke="var(--color-focus-amber)"
          strokeWidth={1.5}
          strokeDasharray="5 4"
        />

        {points.map((point) => (
          <g
            key={point.date}
            onMouseEnter={() => setActivePoint({ date: point.date, accuracy: point.accuracy })}
            onClick={() => setActivePoint({ date: point.date, accuracy: point.accuracy })}
            className="cursor-pointer"
          >
            <circle cx={point.x} cy={point.y} r={12} fill="transparent" />
            <circle
              cx={point.x}
              cy={point.y}
              r={activePoint?.date === point.date ? 5 : 3.5}
              fill="var(--color-surface-elevated)"
              stroke="var(--color-accent)"
              strokeWidth={2}
            />
          </g>
        ))}

        {data.map((day, index) => {
          const showLabel = index % 2 === 0 || index === data.length - 1;
          if (!showLabel) return null;
          return (
            <text
              key={`label-${day.date}`}
              x={PADDING.left + ((index + 0.5) / data.length) * plotWidth}
              y={CHART_HEIGHT - 10}
              textAnchor="middle"
              fontSize={12}
              fill="var(--color-ink-muted)"
            >
              {formatDateLabel(day.date)}
            </text>
          );
        })}
      </svg>
    </div>
  );
}

export function ContributionYearSelector({
  years,
  year,
  onChange,
}: {
  years: number[];
  year: number;
  onChange: (year: number) => void;
}) {
  return (
    <div
      role="group"
      aria-label="Contribution graph year"
      className="flex max-w-full gap-1 overflow-x-auto"
    >
      {years.map((option) => (
        <button
          key={option}
          type="button"
          onClick={() => onChange(option)}
          aria-pressed={option === year}
          className={`min-h-[44px] min-w-[44px] shrink-0 rounded-md px-3 py-1 text-xs font-medium focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-accent)] ${
            option === year
              ? 'bg-[var(--color-accent)] text-[var(--color-surface)]'
              : 'text-[var(--color-ink-muted)] hover:bg-[var(--color-surface-subtle)] hover:text-[var(--color-ink)]'
          }`}
        >
          {option}
        </button>
      ))}
    </div>
  );
}

export function ActivityHeatmap({ data }: { data: HeatmapDay[] }) {
  const [selectedDay, setSelectedDay] = useState<HeatmapDay | null>(null);
  const [showHelp, setShowHelp] = useState(false);
  const getCompact = () =>
    typeof window !== 'undefined' &&
    window.matchMedia('(min-width: 1100px)').matches;
  const [isCompact, setIsCompact] = useState(getCompact);
  const [columns, setColumns] = useState(() => (getCompact() ? 53 : 7));
  const [startWeek, setStartWeek] = useState(0);
  const heatmapRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const query = window.matchMedia('(min-width: 1100px)');
    const update = () => setIsCompact(query.matches);
    update();
    query.addEventListener('change', update);
    return () => query.removeEventListener('change', update);
  }, []);

  useEffect(() => {
    if (isCompact) {
      setColumns(53);
      return;
    }

    const element = heatmapRef.current;
    if (!element) return;

    const updateColumns = () => {
      const available = Math.max(0, element.clientWidth - 28 - 8);
      const next = Math.max(4, Math.min(18, Math.floor((available + 3) / 47)));
      setColumns(next);
    };

    updateColumns();
    const observer = new ResizeObserver(updateColumns);
    observer.observe(element);
    return () => observer.disconnect();
  }, [isCompact]);

  if (data.length === 0) {
    return (
      <p className="py-10 text-center text-sm text-[var(--color-ink-muted)]">
        No activity in the last year yet.
      </p>
    );
  }

  const grid = buildContributionGrid(data);
  const activeDays = countContributionDays(data);
  const maxStart = Math.max(0, grid.weeks.length - columns);
  const start = Math.min(startWeek, maxStart);
  const endWeek = Math.min(start + columns, grid.weeks.length);
  const visibleWeeks = grid.weeks.slice(start, start + columns);
  const showPager = !isCompact && grid.weeks.length > columns;
  const cellClass = isCompact ? 'h-[14px] w-[14px]' : 'h-[44px] w-[44px]';
  const columnClass = isCompact ? 'w-[14px]' : 'w-[44px]';
  const rowClass = isCompact ? 'h-[14px]' : 'h-[44px]';

  return (
    <div>
      {showPager && (
        <div className="mb-2 flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => setStartWeek(Math.max(0, start - columns))}
            disabled={start === 0}
            aria-label="Show earlier weeks"
            className="flex h-11 w-11 items-center justify-center rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)] text-[var(--color-ink-muted)] hover:bg-[var(--color-surface-subtle)] hover:text-[var(--color-ink)] disabled:cursor-not-allowed disabled:opacity-40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-accent)] cursor-pointer"
          >
            <ChevronLeft className="h-4 w-4" aria-hidden="true" />
          </button>
          <span
            className="text-xs font-medium text-[var(--color-ink-muted)]"
            aria-live="polite"
          >
            Weeks {start + 1}–{endWeek} of {grid.weeks.length}
          </span>
          <button
            type="button"
            onClick={() => setStartWeek(Math.min(maxStart, start + columns))}
            disabled={start + columns >= grid.weeks.length}
            aria-label="Show later weeks"
            className="flex h-11 w-11 items-center justify-center rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)] text-[var(--color-ink-muted)] hover:bg-[var(--color-surface-subtle)] hover:text-[var(--color-ink)] disabled:cursor-not-allowed disabled:opacity-40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-accent)] cursor-pointer"
          >
            <ChevronRight className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
      )}
      <div ref={heatmapRef} className="pb-2">
        <div
          role="group"
          aria-label={
            showPager
              ? `Contribution graph, weeks ${start + 1} to ${endWeek} of ${grid.weeks.length}`
              : 'Contribution graph for the last 365 days'
          }
          className="flex"
        >
          <div className="w-7 shrink-0" aria-hidden="true" />
          <div className="flex gap-[3px]">
            {visibleWeeks.map((_week, index) => {
              const weekIndex = start + index;
              const label = grid.monthLabels.find(
                (item) => item.weekIndex === weekIndex,
              );
              return (
                <div
                  key={weekIndex}
                  className={`${columnClass} shrink-0 text-[10px] font-medium leading-none text-[var(--color-ink-muted)]`}
                >
                  {label?.label ?? ''}
                </div>
              );
            })}
          </div>
        </div>

        <div className="flex">
          <div className="w-7 shrink-0">
            {Array.from({ length: 7 }, (_, row) => {
              const label = grid.weekdayLabels.find((item) => item.row === row);
              return (
                <div
                  key={row}
                  className={`flex ${rowClass} items-center text-[10px] leading-none text-[var(--color-ink-muted)]`}
                >
                  {label?.label ?? ''}
                </div>
              );
            })}
          </div>
          <div className="flex gap-[3px]">
            {visibleWeeks.map((week, index) => {
              const weekIndex = start + index;
              return (
                <div key={weekIndex} className="flex flex-col gap-[3px]">
                  {week.map((day, rowIndex) => {
                    if (!day) {
                      return (
                        <span
                          key={`empty-${weekIndex}-${rowIndex}`}
                          className={`${cellClass} rounded-[3px]`}
                          style={{ backgroundColor: 'var(--heat-0)' }}
                        />
                      );
                    }

                    const level = contributionLevel(day.reviews, day.focusMinutes);

                    return (
                      <button
                        key={day.date}
                        type="button"
                        onClick={() => setSelectedDay(day)}
                        onMouseEnter={() => setSelectedDay(day)}
                        onFocus={() => setSelectedDay(day)}
                        title={`${formatDateLabel(day.date, { year: true })}: ${day.reviews} reviews, ${day.focusMinutes} min focused`}
                        aria-label={`${formatDateLabel(day.date, { year: true })}: ${day.reviews} reviews, ${day.focusMinutes} minutes focused`}
                        className={`${cellClass} rounded-[3px] cursor-pointer touch-manipulation focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[var(--color-ink)]`}
                        style={{ backgroundColor: HEATMAP_LEVEL_VARS[level] ?? 'var(--heat-0)' }}
                      />
                    );
                  })}
                </div>
              );
            })}
          </div>
        </div>
      </div>

      <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-xs text-[var(--color-ink-muted)]">
        <span className="font-mono-tabular">
          {selectedDay
            ? `${formatDateLabel(selectedDay.date, { year: true })}: ${selectedDay.reviews} reviews · ${selectedDay.focusMinutes}m focused`
            : 'Select a square to inspect daily activity'}
        </span>
        <div className="flex items-center gap-1.5">
          <span>Less</span>
          {HEATMAP_LEVEL_VARS.map((colorVar, level) => (
            <span
              key={level}
              className="h-2.5 w-2.5 rounded-[2px]"
              style={{ backgroundColor: colorVar }}
            />
          ))}
          <span>More</span>
        </div>
      </div>

      <div className="mt-2 flex flex-wrap items-center gap-3 text-xs">
        <button
          type="button"
          onClick={() => setShowHelp((value) => !value)}
          className="inline-flex min-h-[44px] items-center font-medium text-[var(--color-accent)] hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-accent)]"
          aria-expanded={showHelp}
        >
          {showHelp ? 'Hide' : 'Learn how we count contributions'}
        </button>
        <span className="text-[var(--color-ink-muted)]">
          {activeDays} active day{activeDays === 1 ? '' : 's'}
        </span>
      </div>

      {showHelp && (
        <p className="mt-2 max-w-3xl text-xs text-[var(--color-ink-muted)]">
          A contribution is any day with at least one review or a focused Pomodoro session. Reviews
          and focus minutes are counted on UTC calendar days.
        </p>
      )}
    </div>
  );
}
