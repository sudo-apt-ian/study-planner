import { Target } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useStatsOverview } from '@/features/stats/statsApi';

const STORAGE_KEY = 'lirip.dailyGoal';
const LEGACY_STORAGE_KEY = 'kwaderno.dailyGoal';
const GOAL_OPTIONS = [10, 20, 30, 50];

function readGoal(): number {
  if (typeof window === 'undefined') return 20;
  const raw = Number(
    window.localStorage.getItem(STORAGE_KEY) ?? window.localStorage.getItem(LEGACY_STORAGE_KEY),
  );
  return Number.isFinite(raw) && raw >= 5 && raw <= 200 ? Math.round(raw) : 20;
}

export function DailyGoalWidget() {
  const [goal, setGoal] = useState<number>(readGoal);
  const [editing, setEditing] = useState(false);
  const statsQuery = useStatsOverview();

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEY, String(goal));
    } catch {
      // Ignore storage errors.
    }
  }, [goal]);

  const daily = statsQuery.data?.daily ?? [];
  const todayReviews = daily[daily.length - 1]?.reviews ?? 0;
  const pct = Math.min(100, Math.round((todayReviews / goal) * 100));
  const radius = 16;
  const circumference = 2 * Math.PI * radius;
  const reached = todayReviews >= goal;

  return (
    <div className="rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)] p-3 space-y-2">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="relative h-10 w-10 shrink-0">
            <svg viewBox="0 0 40 40" className="h-full w-full -rotate-90" aria-hidden="true">
              <circle
                cx="20"
                cy="20"
                r={radius}
                fill="none"
                stroke="var(--color-surface-subtle)"
                strokeWidth="4"
              />
              <circle
                cx="20"
                cy="20"
                r={radius}
                fill="none"
                stroke={reached ? 'var(--color-focus-amber)' : 'var(--color-accent)'}
                strokeWidth="4"
                strokeLinecap="round"
                strokeDasharray={circumference}
                strokeDashoffset={circumference * (1 - pct / 100)}
                style={{ transition: 'stroke-dashoffset 350ms ease' }}
              />
            </svg>
            <span className="absolute inset-0 flex items-center justify-center font-mono-tabular text-[10px] font-semibold text-[var(--color-ink)]">
              {pct}%
            </span>
          </div>

          <div className="min-w-0">
            <p className="flex items-center gap-1 text-[11px] font-semibold uppercase tracking-wider text-[var(--color-ink-muted)]">
              <Target className="h-3 w-3 text-[var(--color-accent)]" aria-hidden="true" />
              Daily goal
            </p>
            <p className="font-mono-tabular text-xs font-medium text-[var(--color-ink)]">
              {todayReviews} / {goal} reviews
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => setEditing((v) => !v)}
          className="min-h-[44px] rounded-md px-2 text-[11px] font-semibold text-[var(--color-accent)] hover:bg-[var(--color-accent-soft)] cursor-pointer"
        >
          {editing ? 'Done' : 'Edit'}
        </button>
      </div>

      {editing && (
        <div className="flex items-center gap-1 pt-1">
          {GOAL_OPTIONS.map((opt) => (
            <button
              key={opt}
              type="button"
              onClick={() => {
                setGoal(opt);
                setEditing(false);
              }}
              className={`min-h-[44px] flex-1 rounded-md font-mono-tabular text-xs font-medium cursor-pointer ${
                goal === opt
                  ? 'bg-[var(--color-accent)] text-white'
                  : 'bg-[var(--color-surface-subtle)] text-[var(--color-ink-muted)] hover:text-[var(--color-ink)]'
              }`}
            >
              {opt}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
