import type { DailyActivity, HeatmapDay } from '@study-planner/shared';

const CHART_WIDTH = 720;
const CHART_HEIGHT = 240;
const PADDING = { top: 16, right: 12, bottom: 34, left: 42 };

const HEATMAP_LEVELS = [
  'bg-[var(--color-surface-subtle)]',
  'bg-[#cfe5da]',
  'bg-[#9cc7b3]',
  'bg-[#5fa186]',
  'bg-[var(--color-accent)]',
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

export function ReviewsBarChart({ data }: { data: DailyActivity[] }) {
  const plotWidth = CHART_WIDTH - PADDING.left - PADDING.right;
  const plotHeight = CHART_HEIGHT - PADDING.top - PADDING.bottom;
  const chartBottom = PADDING.top + plotHeight;
  const max = Math.max(...data.map((day) => day.reviews), 1);
  const band = plotWidth / data.length;
  const barWidth = Math.max(6, Math.min(20, band * 0.55));

  return (
    <div>
      <div className="mb-2 flex flex-wrap items-center gap-4 text-xs text-[var(--color-ink-muted)]">
        <span className="flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-[2px] bg-[var(--color-accent)]" aria-hidden="true" />
          Good/Easy
        </span>
        <span className="flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-[2px] bg-[#e5e2d9]" aria-hidden="true" />
          Other reviews
        </span>
      </div>

      <svg
        viewBox={`0 0 ${CHART_WIDTH} ${CHART_HEIGHT}`}
        role="img"
        aria-label={`Reviews per day for the last ${data.length} days`}
        className="h-auto w-full"
      >
        {[0, 0.25, 0.5, 0.75, 1].map((tick) => {
          const value = Math.round(max * tick);
          const y = chartBottom - (value / max) * plotHeight;
          return (
            <g key={tick}>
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
                y={y + 3}
                textAnchor="end"
                fontSize={10}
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

          return (
            <g key={day.date}>
              <title>
                {`${formatDateLabel(day.date, { year: true })}: ${day.reviews} reviews, ${day.goodEasy} Good/Easy, ${day.focusMinutes} min focused`}
              </title>
              <rect
                x={x}
                y={chartBottom - totalHeight}
                width={barWidth}
                height={restHeight}
                fill="#e5e2d9"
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

        {data.map((day, index) => (
          <text
            key={`label-${day.date}`}
            x={PADDING.left + index * band + band / 2}
            y={CHART_HEIGHT - 10}
            textAnchor="middle"
            fontSize={10}
            fill="var(--color-ink-muted)"
          >
            {formatDateLabel(day.date)}
          </text>
        ))}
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
      <div className="flex h-60 items-center justify-center rounded-xl border border-dashed border-[var(--color-border)] text-sm text-[var(--color-ink-muted)]">
        No reviews in the last 14 days yet.
      </div>
    );
  }

  const linePath = points.map((point, index) => `${index === 0 ? 'M' : 'L'} ${point.x} ${point.y}`).join(' ');
  const areaPath =
    points.length > 1
      ? `${linePath} L ${points[points.length - 1]!.x} ${chartBottom} L ${points[0]!.x} ${chartBottom} Z`
      : '';

  return (
    <div>
      <svg
        viewBox={`0 0 ${CHART_WIDTH} ${CHART_HEIGHT}`}
        role="img"
        aria-label={`Accuracy trend over the last ${data.length} days, overall ${overallAccuracy}%`}
        className="h-auto w-full"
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
                y={y + 3}
                textAnchor="end"
                fontSize={10}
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
          strokeWidth={2}
          strokeLinecap="round"
          strokeLinejoin="round"
        />

        {points.map((point) => (
          <g key={point.date}>
            <circle cx={point.x} cy={point.y} r={3} fill="var(--color-surface-elevated)" stroke="var(--color-accent)" strokeWidth={2} />
            <title>
              {`${formatDateLabel(point.date, { year: true })}: ${point.accuracy.toFixed(1)}% Good/Easy`}
            </title>
          </g>
        ))}

        <line
          x1={PADDING.left}
          x2={CHART_WIDTH - PADDING.right}
          y1={chartBottom - (overallAccuracy / 100) * plotHeight}
          y2={chartBottom - (overallAccuracy / 100) * plotHeight}
          stroke="var(--color-focus-amber)"
          strokeWidth={1}
          strokeDasharray="4 4"
        />

        {data.map((day, index) => (
          <text
            key={`label-${day.date}`}
            x={PADDING.left + ((index + 0.5) / data.length) * plotWidth}
            y={CHART_HEIGHT - 10}
            textAnchor="middle"
            fontSize={10}
            fill="var(--color-ink-muted)"
          >
            {formatDateLabel(day.date)}
          </text>
        ))}
      </svg>
    </div>
  );
}

export function ActivityHeatmap({ data }: { data: HeatmapDay[] }) {
  if (data.length === 0) {
    return (
      <p className="py-10 text-center text-sm text-[var(--color-ink-muted)]">
        No activity in the last year yet.
      </p>
    );
  }

  const startDow = new Date(`${data[0]!.date}T00:00:00.000Z`).getUTCDay();
  const weekCount = 53;
  const weeks: Array<Array<HeatmapDay | null>> = Array.from({ length: weekCount }, () =>
    Array.from({ length: 7 }, () => null),
  );

  data.forEach((day, index) => {
    const offset = index + startDow;
    const week = Math.floor(offset / 7);
    const row = offset % 7;

    if (week < weekCount && row < 7) {
      weeks[week]![row] = day;
    }
  });

  return (
    <div>
      <div className="overflow-x-auto pb-1">
        <div
          role="img"
          aria-label="Activity heatmap for the last 365 days"
          className="flex min-w-[620px] gap-[3px]"
        >
          {weeks.map((week, weekIndex) => (
            <div key={weekIndex} className="flex flex-col gap-[3px]">
              {week.map((day, rowIndex) => {
                if (!day) {
                  return (
                    <span
                      key={`empty-${weekIndex}-${rowIndex}`}
                      className="h-[11px] w-[11px] rounded-[2px] bg-[var(--color-surface-subtle)]"
                    />
                  );
                }

                const score = day.reviews * 2 + Math.floor(day.focusMinutes / 10);
                const level = score === 0 ? 0 : score <= 2 ? 1 : score <= 4 ? 2 : score <= 7 ? 3 : 4;

                return (
                  <span
                    key={day.date}
                    title={`${formatDateLabel(day.date, { year: true })}: ${day.reviews} reviews, ${day.focusMinutes} min focused`}
                    className={`h-[11px] w-[11px] rounded-[2px] ${HEATMAP_LEVELS[level] ?? HEATMAP_LEVELS[0]}`}
                  />
                );
              })}
            </div>
          ))}
        </div>
      </div>

      <div className="mt-3 flex items-center justify-end gap-1.5 text-xs text-[var(--color-ink-muted)]">
        <span>Less</span>
        {HEATMAP_LEVELS.map((levelClass, level) => (
          <span key={level} className={`h-2.5 w-2.5 rounded-[2px] ${levelClass}`} />
        ))}
        <span>More</span>
      </div>
    </div>
  );
}