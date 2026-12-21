import type { DueForecastDay, StatsOverview } from '@study-planner/shared';
import {
  ArrowRight,
  BookOpen,
  CalendarDays,
  Clock,
  Flame,
  GraduationCap,
  Layers,
  type LucideIcon,
} from 'lucide-react';
import { useRef, useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { gsap, MOTION_CONDITIONS, useGSAP } from '@/lib/gsap';
import { loadCramSessionHistory, type CramSessionHistoryEntry } from '../cram/cramPlanStorage';
import { useContributions, useStatsOverview } from './statsApi';
import { countContributionDays } from './contributionGraph';
import {
  AccuracyChart,
  ActivityHeatmap,
  ContributionYearSelector,
  ReviewsBarChart,
  formatDateLabel,
} from './StatsCharts';

function formatNumber(value: number): string {
  return new Intl.NumberFormat('en-US').format(value);
}

function formatMinutes(minutes: number): string {
  if (minutes < 60) return `${minutes}m`;

  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;

  return rest === 0 ? `${hours}h` : `${hours}h ${rest}m`;
}

const FEYMAN_HISTORY_STORAGE_KEY = 'lirip.feynman.history';

interface LocalPracticeTotals {
  cramSessions: number;
  cramBlocks: number;
  cramRated: number;
  cramSkipped: number;
  cramGoodEasy: number;
  feynmanNotes: number;
  feynmanAverage: number;
}

function readLocalPractice(): LocalPracticeTotals {
  let cramSessions: CramSessionHistoryEntry[] = [];
  try {
    cramSessions = loadCramSessionHistory();
  } catch {
    cramSessions = [];
  }

  let feynmanEntries: unknown[] = [];
  try {
    const raw = window.localStorage.getItem(FEYMAN_HISTORY_STORAGE_KEY);
    if (raw) {
      const parsed: unknown = JSON.parse(raw);
      if (Array.isArray(parsed)) feynmanEntries = parsed;
    }
  } catch {
    feynmanEntries = [];
  }

  const cramBlocks = cramSessions.reduce(
    (total, session) => total + session.blocks.length,
    0,
  );
  const cramRatings = cramSessions.flatMap((session) =>
    session.blocks.flatMap((block) => Object.values(block.ratings)),
  );
  const cramSkipped = cramSessions.reduce(
    (total, session) => total + session.blocks.reduce((sum, block) => sum + block.skipped.length, 0),
    0,
  );
  const cramGoodEasy = cramRatings.filter((rating) => rating >= 3).length;

  const feynmanScores = feynmanEntries
    .filter(
      (entry): entry is { score: number } =>
        typeof entry === 'object' && entry !== null && typeof (entry as { score?: unknown }).score === 'number',
    )
    .map((entry) => entry.score);

  return {
    cramSessions: cramSessions.length,
    cramBlocks,
    cramRated: cramRatings.length,
    cramSkipped,
    cramGoodEasy,
    feynmanNotes: feynmanScores.length,
    feynmanAverage:
      feynmanScores.length > 0
        ? Math.round(feynmanScores.reduce((sum, score) => sum + score, 0) / feynmanScores.length)
        : 0,
  };
}

function AnimatedCounter({
  target,
  format,
}: {
  target: number;
  format: (value: number) => string;
}) {
  const [display, setDisplay] = useState(target);
  const counterRef = useRef({ value: 0 });
  const spanRef = useRef<HTMLSpanElement>(null);

  useGSAP(
    () => {
      const mm = gsap.matchMedia();
      mm.add(MOTION_CONDITIONS, (ctx) => {
        if (ctx.conditions?.reduceMotion || target === 0) {
          setDisplay(target);
          return;
        }
        counterRef.current.value = 0;
        gsap.to(counterRef.current, {
          value: target,
          duration: 0.65,
          ease: 'power2.out',
          onUpdate: () => setDisplay(Math.round(counterRef.current.value)),
        });
      });
    },
    { scope: spanRef, dependencies: [target] },
  );

  return <span ref={spanRef}>{format(display)}</span>;
}

function SummaryCard({
  icon: Icon,
  label,
  value,
  detail,
  to,
}: {
  icon: LucideIcon;
  label: string;
  value: ReactNode;
  detail: string;
  to?: string;
}) {
  const content = (
    <>
      <div className="flex items-center justify-between gap-2 text-xs font-semibold uppercase tracking-wider text-[var(--color-ink-muted)]">
        <span className="flex items-center gap-1.5 min-w-0">
          <Icon className="h-4 w-4 shrink-0 text-[var(--color-accent)]" aria-hidden="true" />
          <span className="truncate">{label}</span>
        </span>
        {to && <ArrowRight className="h-3.5 w-3.5 shrink-0 text-[var(--color-accent)]" aria-hidden="true" />}
      </div>
      <p className="mt-3 font-mono-tabular text-2xl font-semibold tracking-tight text-[var(--color-ink)]">
        {value}
      </p>
      <p className="mt-1 text-xs text-[var(--color-ink-muted)]">{detail}</p>
    </>
  );

  if (to) {
    return (
      <Link
        to={to}
        className="stat-kpi block rounded-2xl border border-[var(--color-border)] bg-[var(--color-surface-elevated)] p-4 sm:p-5 transition-colors hover:border-[var(--color-accent)]/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-accent)]"
      >
        {content}
      </Link>
    );
  }

  return (
    <div className="stat-kpi rounded-2xl border border-[var(--color-border)] bg-[var(--color-surface-elevated)] p-4 sm:p-5">
      {content}
    </div>
  );
}

function RatingBreakdown({ reviews }: { reviews: StatsOverview['totals']['reviews'] }) {
  const total = reviews.total || 1;
  const items = [
    { label: 'Good/Easy', count: reviews.goodEasy, colorVar: 'var(--color-accent)' },
    { label: 'Hard', count: reviews.hard, colorVar: 'var(--color-focus-amber)' },
    { label: 'Again', count: reviews.again, colorVar: 'var(--color-danger)' },
  ];

  return (
    <div className="space-y-3">
      {items.map((item) => (
        <div key={item.label}>
          <div className="flex items-center justify-between text-sm">
            <span className="text-[var(--color-ink)]">{item.label}</span>
            <span className="font-mono-tabular text-xs text-[var(--color-ink-muted)]">
              {item.count} · {Math.round((item.count / total) * 100)}%
            </span>
          </div>
          <div className="mt-1 h-2 overflow-hidden rounded-full bg-[var(--color-surface-subtle)]">
            <div
              className="stat-bar-fill h-full origin-left rounded-full"
              style={{
                width: `${(item.count / total) * 100}%`,
                backgroundColor: item.colorVar,
              }}
            />
          </div>
        </div>
      ))}
      <p className="text-xs text-[var(--color-ink-muted)]">
        {reviews.total} total reviews · {reviews.accuracy}% Good/Easy
      </p>
    </div>
  );
}

function formatWeekdayLabel(dateString: string): string {
  const date = new Date(`${dateString}T00:00:00.000Z`);
  return new Intl.DateTimeFormat('en-US', {
    weekday: 'short',
    timeZone: 'UTC',
  }).format(date);
}

function ForecastList({ forecast }: { forecast: DueForecastDay[] }) {
  const max = Math.max(...forecast.map((day) => day.dueCount), 1);

  return (
    <ul className="space-y-2.5">
      {forecast.map((day, index) => {
        const label = index === 0 ? 'Today' : index === 1 ? 'Tomorrow' : formatWeekdayLabel(day.date);

        return (
          <li key={day.date} className="flex items-center gap-3">
            <div className="w-24 shrink-0 text-sm font-medium text-[var(--color-ink)]">
              {label}
              <span className="block text-xs font-normal text-[var(--color-ink-muted)]">
                {formatDateLabel(day.date)}
              </span>
            </div>
            <div className="flex-1">
              <div className="h-2 overflow-hidden rounded-full bg-[var(--color-surface-subtle)]">
                <div
                  className="stat-bar-fill h-full origin-left rounded-full bg-[var(--color-accent)]"
                  style={{ width: `${max > 0 ? (day.dueCount / max) * 100 : 0}%` }}
                />
              </div>
            </div>
            <span className="w-6 text-right font-mono-tabular text-sm text-[var(--color-ink)]">
              {day.dueCount}
            </span>
          </li>
        );
      })}
    </ul>
  );
}

function StatsSkeleton() {
  return (
    <div className="space-y-4" aria-hidden="true">
      <div className="h-16 w-64 animate-pulse rounded-lg bg-[var(--color-surface-subtle)]" />
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        {[1, 2, 3, 4].map((item) => (
          <div
            key={item}
            className="h-28 animate-pulse rounded-2xl bg-[var(--color-surface-subtle)]"
          />
        ))}
      </div>
      <div className="h-80 animate-pulse rounded-2xl bg-[var(--color-surface-subtle)]" />
    </div>
  );
}

function StatsError({ message, onRetry }: { message: string; onRetry: () => void }) {
  return (
    <div
      role="alert"
      className="rounded-2xl border border-[var(--color-danger-border)] bg-[var(--color-danger-soft)] p-8 text-center space-y-3"
    >
      <h2 className="text-lg font-semibold text-[var(--color-danger)]">Could not load stats</h2>
      <p className="text-sm text-[var(--color-ink-muted)]">
        {message || 'Please check your connection and try again.'}
      </p>
      <button
        type="button"
        onClick={onRetry}
        className="min-h-[44px] rounded-lg bg-[var(--color-danger)] px-4 py-2 text-sm font-semibold text-white hover:opacity-90 cursor-pointer"
      >
        Try again
      </button>
    </div>
  );
}

export function StatsPage() {
  const statsQuery = useStatsOverview();
  const pageRef = useRef<HTMLDivElement>(null);
  const hasAnimatedRef = useRef(false);

  const stats = statsQuery.data;
  const currentYear = new Date().getUTCFullYear();
  const [contributionYear, setContributionYear] = useState(currentYear);
  const contributionQuery = useContributions(contributionYear);
  const contribution = contributionQuery.data;
  const contributionDays = contribution ? countContributionDays(contribution.heatmap) : 0;
  const availableYears = contribution?.availableYears ?? [currentYear];
  const hasCards = Boolean(stats && stats.totals.cards.total > 0);
  const localPractice = readLocalPractice();
  const localPracticeTotal = localPractice.cramSessions + localPractice.feynmanNotes;
  const cramAccuracy =
    localPractice.cramRated > 0
      ? Math.round((localPractice.cramGoodEasy / localPractice.cramRated) * 100)
      : 0;
  const hasAnyActivity = Boolean(
    stats && (stats.totals.reviews.total > 0 || stats.totals.focus.minutes > 0),
  ) || localPracticeTotal > 0;
  const showDashboard = Boolean(stats && (hasAnyActivity || hasCards));

  useGSAP(
    () => {
      if (!showDashboard || hasAnimatedRef.current) return;
      hasAnimatedRef.current = true;
      const mm = gsap.matchMedia();
      mm.add(MOTION_CONDITIONS, (ctx) => {
        if (ctx.conditions?.reduceMotion) return;
        const tl = gsap.timeline({ defaults: { ease: 'power2.out' } });
        tl.from('.stat-kpi', {
          y: 14,
          opacity: 0,
          duration: 0.34,
          stagger: 0.05,
          clearProps: 'transform,opacity',
        })
          .from(
            '.stat-panel',
            {
              y: 16,
              opacity: 0,
              duration: 0.36,
              stagger: 0.06,
              clearProps: 'transform,opacity',
            },
            '<0.1',
          )
          .from(
            '.stat-bar-fill',
            {
              scaleX: 0,
              transformOrigin: 'left center',
              duration: 0.45,
              stagger: 0.03,
              clearProps: 'transform',
            },
            '<0.12',
          );
      });
    },
    { scope: pageRef, dependencies: [showDashboard] },
  );

  if (statsQuery.isLoading) return <StatsSkeleton />;

  if (statsQuery.isError) {
    return (
      <StatsError
        message={statsQuery.error instanceof Error ? statsQuery.error.message : ''}
        onRetry={() => void statsQuery.refetch()}
      />
    );
  }

  if (!stats) return null;

  return (
    <div ref={pageRef} className="space-y-6">
      <header>
        <h1 className="font-serif-display text-4xl text-[var(--color-ink)]">Progress &amp; Stats</h1>
        <p className="mt-1 text-sm text-[var(--color-ink-muted)]">
          Review accuracy, focus time, streaks, and upcoming due cards. Updated{' '}
          {new Date(stats.generatedAt).toLocaleTimeString([], {
            hour: '2-digit',
            minute: '2-digit',
          })}
          .
        </p>
      </header>

      {!hasAnyActivity && !hasCards ? (
        <div className="rounded-2xl border border-dashed border-[var(--color-border)] bg-[var(--color-surface-elevated)] p-10 text-center space-y-4">
          <h2 className="font-serif-display text-2xl text-[var(--color-ink)]">
            Your study analytics will appear here
          </h2>
          <p className="mx-auto max-w-md text-sm text-[var(--color-ink-muted)]">
            Create your first deck, review a few flashcards, or finish a Pomodoro session to unlock
            daily charts, accuracy trends, streaks, and your 7-day forecast.
          </p>
          <div className="flex flex-wrap justify-center gap-2.5">
            <Link
              to="/decks"
              className="inline-flex min-h-[44px] items-center gap-2 rounded-lg bg-[var(--color-accent)] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[var(--color-accent-hover)]"
            >
              Go to Decks
            </Link>
            <Link
              to="/pomodoro"
              className="inline-flex min-h-[44px] items-center gap-2 rounded-lg border border-[var(--color-border)] px-4 py-2.5 text-sm font-medium text-[var(--color-ink)] hover:bg-[var(--color-surface-subtle)]"
            >
              Start a Pomodoro
            </Link>
          </div>
        </div>
      ) : (
        <>
          <section aria-label="Summary" className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
            <SummaryCard
              icon={BookOpen}
              label="Reviews"
              value={<AnimatedCounter target={stats.totals.reviews.total} format={formatNumber} />}
              detail={`${stats.totals.reviews.accuracy}% Good/Easy`}
            />
            <SummaryCard
              icon={Flame}
              label="Streak"
              value={
                <AnimatedCounter target={stats.streak.current} format={(v) => `${v}d`} />
              }
              detail={`Longest ${stats.streak.longest}d`}
            />
            <SummaryCard
              icon={Clock}
              label="Focus time"
              value={
                <AnimatedCounter target={stats.totals.focus.minutes} format={formatMinutes} />
              }
              detail={`${stats.totals.focus.sessions} focus sessions`}
            />
            <SummaryCard
              icon={Layers}
              label="Due now"
              value={<AnimatedCounter target={stats.totals.cards.due} format={String} />}
              detail={`${stats.totals.cards.new} new · ${stats.totals.cards.learning} learning`}
              to="/review"
            />
          </section>

          {(localPractice.cramSessions > 0 || localPractice.feynmanNotes > 0) && (
            <section
              aria-label="Cram and Feynman activity"
              className="stat-panel rounded-2xl border border-[var(--color-border)] bg-[var(--color-surface-elevated)] p-5"
            >
              <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <h2 className="text-base font-semibold text-[var(--color-ink)]">
                  Cram &amp; Feynman activity
                </h2>
                <p className="text-xs text-[var(--color-ink-muted)]">
                  Saved locally on this device
                </p>
              </div>
              <GraduationCap
                className="hidden h-5 w-5 text-[var(--color-ink-muted)] sm:block"
                aria-hidden="true"
              />
            </div>
              <div className="mt-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
                <SummaryCard
                  icon={BookOpen}
                  label="Cram sessions"
                  value={formatNumber(localPractice.cramSessions)}
                  detail={`${formatNumber(localPractice.cramBlocks)} blocks`}
                />
                <SummaryCard
                  icon={Layers}
                  label="Cram rated"
                  value={formatNumber(localPractice.cramRated)}
                  detail={`${formatNumber(localPractice.cramSkipped)} skipped · ${cramAccuracy}% Good/Easy`}
                />
                <SummaryCard
                  icon={GraduationCap}
                  label="Feynman notes"
                  value={formatNumber(localPractice.feynmanNotes)}
                  detail={`Average score ${localPractice.feynmanAverage}%`}
                />
                <SummaryCard
                  icon={Clock}
                  label="Total practice"
                  value={formatNumber(localPracticeTotal)}
                  detail={`${localPractice.cramSessions} Cram sessions · ${localPractice.feynmanNotes} notes`}
                />
              </div>
            </section>
          )}

          <section aria-label="Review charts" className="grid grid-cols-1 gap-4 xl:grid-cols-2">
            <div className="stat-panel rounded-2xl border border-[var(--color-border)] bg-[var(--color-surface-elevated)] p-5">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h2 className="text-base font-semibold text-[var(--color-ink)]">
                    Reviews per day
                  </h2>
                  <p className="text-xs text-[var(--color-ink-muted)]">Last 14 days</p>
                </div>
                <span className="whitespace-nowrap font-mono-tabular text-xs text-[var(--color-ink-muted)]">
                  {formatNumber(stats.totals.reviews.total)} total
                </span>
              </div>
              <div className="mt-3">
                <ReviewsBarChart data={stats.daily} />
              </div>
            </div>

            <div className="stat-panel rounded-2xl border border-[var(--color-border)] bg-[var(--color-surface-elevated)] p-5">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h2 className="text-base font-semibold text-[var(--color-ink)]">
                    Accuracy trend
                  </h2>
                  <p className="text-xs text-[var(--color-ink-muted)]">
                    Good/Easy share of daily reviews
                  </p>
                </div>
                <span className="whitespace-nowrap shrink-0 rounded-full bg-[var(--color-accent-soft)] px-2.5 py-1 text-xs font-semibold text-[var(--color-accent)]">
                  {stats.totals.reviews.accuracy}% overall
                </span>
              </div>
              <div className="mt-3">
                <AccuracyChart
                  data={stats.daily}
                  overallAccuracy={stats.totals.reviews.accuracy}
                />
              </div>
            </div>
          </section>

          <section className="stat-panel rounded-2xl border border-[var(--color-border)] bg-[var(--color-surface-elevated)] p-5">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <h2 className="text-base font-semibold text-[var(--color-ink)]">
                  Contribution graph
                </h2>
                <p className="text-xs text-[var(--color-ink-muted)]">
                  {contributionYear} · reviews and focused time
                </p>
              </div>
              <div className="flex flex-col items-start gap-2 sm:items-end">
                <ContributionYearSelector
                  years={availableYears}
                  year={contributionYear}
                  onChange={setContributionYear}
                />
                <div className="flex items-center gap-2">
                  <span className="rounded-full bg-[var(--color-accent-soft)] px-2.5 py-1 text-xs font-semibold text-[var(--color-accent)]">
                    {contributionDays} active day{contributionDays === 1 ? '' : 's'}
                  </span>
                  <CalendarDays
                    className="hidden h-5 w-5 text-[var(--color-ink-muted)] sm:block"
                    aria-hidden="true"
                  />
                </div>
              </div>
            </div>
            <div className="mt-3">
              {contributionQuery.isLoading ? (
                <p className="py-10 text-center text-sm text-[var(--color-ink-muted)]">
                  Loading contribution graph…
                </p>
              ) : contributionQuery.isError ? (
                <p className="py-10 text-center text-sm text-[var(--color-ink-muted)]">
                  Unable to load the contribution graph.
                </p>
              ) : contribution ? (
                <ActivityHeatmap data={contribution.heatmap} />
              ) : (
                <p className="py-10 text-center text-sm text-[var(--color-ink-muted)]">
                  Loading contribution graph…
                </p>
              )}
            </div>
          </section>

          <section
            aria-label="Forecast and review breakdown"
            className="grid grid-cols-1 gap-4 xl:grid-cols-5"
          >
            <div className="stat-panel rounded-2xl border border-[var(--color-border)] bg-[var(--color-surface-elevated)] p-5 xl:col-span-3">
              <h2 className="text-base font-semibold text-[var(--color-ink)]">
                7-day due forecast
              </h2>
              <p className="text-xs text-[var(--color-ink-muted)]">Cards becoming due</p>
              <div className="mt-4">
                <ForecastList forecast={stats.forecast} />
              </div>
            </div>

            <div className="stat-panel rounded-2xl border border-[var(--color-border)] bg-[var(--color-surface-elevated)] p-5 xl:col-span-2">
              <h2 className="text-base font-semibold text-[var(--color-ink)]">
                Review breakdown
              </h2>
              <p className="text-xs text-[var(--color-ink-muted)]">All-time ratings</p>
              <div className="mt-4">
                <RatingBreakdown reviews={stats.totals.reviews} />
              </div>
            </div>
          </section>

          <details className="rounded-2xl border border-[var(--color-border)] bg-[var(--color-surface-elevated)] p-5">
            <summary className="cursor-pointer text-sm font-semibold text-[var(--color-ink)]">
              Daily data (last 14 days)
            </summary>
            <div className="mt-3 overflow-x-auto">
              <table className="w-full border-collapse text-sm">
                <thead>
                  <tr className="text-left text-xs uppercase tracking-wider text-[var(--color-ink-muted)]">
                    <th className="py-2 pr-4 font-medium">Date</th>
                    <th className="py-2 pr-4 text-right font-medium">Reviews</th>
                    <th className="py-2 pr-4 text-right font-medium">Good/Easy</th>
                    <th className="py-2 text-right font-medium">Focus</th>
                  </tr>
                </thead>
                <tbody>
                  {stats.daily.map((day) => (
                    <tr key={day.date} className="border-t border-[var(--color-border)]">
                      <td className="whitespace-nowrap py-2 pr-4 text-[var(--color-ink)]">
                        {formatDateLabel(day.date, { year: true })}
                      </td>
                      <td className="py-2 pr-4 text-right font-mono-tabular text-[var(--color-ink-muted)]">
                        {day.reviews}
                      </td>
                      <td className="py-2 pr-4 text-right font-mono-tabular text-[var(--color-ink-muted)]">
                        {day.goodEasy}
                      </td>
                      <td className="py-2 text-right font-mono-tabular text-[var(--color-ink-muted)]">
                        {day.focusMinutes}m
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </details>
        </>
      )}
    </div>
  );
}
