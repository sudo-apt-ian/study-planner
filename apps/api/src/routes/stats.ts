import {
  buildLastDays,
  buildNextDays,
  buildYearDays,
  calculateAccuracy,
  calculateStreaks,
  fillDailyActivity,
  fillDueForecast,
  fillHeatmap,
  type StatsOverview,
} from '@study-planner/shared';
import { Router } from 'express';
import { query } from '../db/pool.js';
import { requireAuth } from '../middleware/auth.js';

interface CardsTotalsRow {
  total: number;
  due: number;
  new_cards: number;
  learning: number;
}

interface ReviewTotalsRow {
  total: number;
  good_easy: number;
  again: number;
  hard: number;
}

interface FocusTotalsRow {
  focus_sessions: number;
  focus_minutes: number;
}

interface DailyRow {
  day: string;
  reviews?: number;
  good_easy?: number;
  focus_minutes?: number;
  due_count?: number;
}

interface ForecastRow {
  day: string;
  due_count: number;
}

interface StreakDayRow {
  day: string;
}

interface ContributionYearRow {
  year: number;
}

interface ContributionHeatmapRow {
  day: string;
  reviews: number;
  focus_minutes: number;
}

const startOfDay = (dateString: string): Date => new Date(`${dateString}T00:00:00.000Z`);
const endOfDay = (dateString: string): Date =>
  new Date(`${dateString}T23:59:59.999Z`);

export const statsRouter = Router();
statsRouter.use(requireAuth);

statsRouter.get('/contributions', async (req, res) => {
  const userId = req.user!.id;
  const currentYear = new Date().getUTCFullYear();
  const requestedYear = Number(req.query.year);
  const year =
    Number.isInteger(requestedYear) && requestedYear >= 1970 && requestedYear <= 2100
      ? requestedYear
      : currentYear;

  const [yearRows] = await Promise.all([
    query<ContributionYearRow>(
      `SELECT DISTINCT year FROM (
         SELECT EXTRACT(YEAR FROM reviewed_at AT TIME ZONE 'UTC')::int AS year
         FROM reviews
         WHERE user_id = $1
         UNION
         SELECT EXTRACT(YEAR FROM started_at AT TIME ZONE 'UTC')::int AS year
         FROM study_sessions
         WHERE user_id = $1 AND mode = 'focus'
       ) years
       ORDER BY year DESC`,
      [userId],
    ),
  ]);

  const availableYears = Array.from(
    new Set([...yearRows.rows.map((row) => Number(row.year)), currentYear]),
  ).sort((left, right) => right - left);

  const start = new Date(Date.UTC(year, 0, 1));
  const end = new Date(Date.UTC(year + 1, 0, 1));

  const [reviewRows, focusRows] = await Promise.all([
    query<ContributionHeatmapRow>(
      `SELECT TO_CHAR(reviewed_at AT TIME ZONE 'UTC', 'YYYY-MM-DD') AS day,
              COUNT(*)::int AS reviews
       FROM reviews
       WHERE user_id = $1
         AND reviewed_at >= $2
         AND reviewed_at < $3
       GROUP BY day`,
      [userId, start, end],
    ),
    query<ContributionHeatmapRow>(
      `SELECT TO_CHAR(started_at AT TIME ZONE 'UTC', 'YYYY-MM-DD') AS day,
              COALESCE((SUM(duration_seconds) FILTER (WHERE mode = 'focus') / 60), 0)::int AS focus_minutes
       FROM study_sessions
       WHERE user_id = $1
         AND started_at >= $2
         AND started_at < $3
         AND mode = 'focus'
       GROUP BY day`,
      [userId, start, end],
    ),
  ]);

  const reviewsByDay = new Map(
    reviewRows.rows.map((row) => [row.day, Number(row.reviews ?? 0)]),
  );
  const focusByDay = new Map(
    focusRows.rows.map((row) => [row.day, Number(row.focus_minutes ?? 0)]),
  );

  res.json({
    year,
    availableYears,
    heatmap: fillHeatmap(buildYearDays(year), reviewsByDay, focusByDay),
  });
});

statsRouter.get('/overview', async (_req, res) => {
  const userId = _req.user!.id;
  const today = new Date();
  const last14 = buildLastDays(14, today);
  const next7 = buildNextDays(7, today);
  const last365 = buildLastDays(365, today);

  const start14 = startOfDay(last14[0]!);
  const end14 = endOfDay(last14[last14.length - 1]!);
  const start365 = startOfDay(last365[0]!);
  const startForecast = startOfDay(next7[0]!);
  const endForecast = endOfDay(next7[next7.length - 1]!);

  const [
    cards,
    reviewTotals,
    focusTotals,
    dailyReviews,
    dailyFocus,
    heatmapReviews,
    heatmapFocus,
    forecast,
    streakDays,
  ] = await Promise.all([
    query<CardsTotalsRow>(
      `SELECT COUNT(*)::int AS total,
              COUNT(*) FILTER (WHERE c.due_date <= NOW())::int AS due,
              COUNT(*) FILTER (WHERE c.repetitions = 0 AND c.interval_days = 0)::int AS new_cards,
              COUNT(*) FILTER (WHERE c.repetitions > 0 AND c.interval_days < 7)::int AS learning
       FROM cards c
       JOIN decks d ON d.id = c.deck_id
       WHERE d.user_id = $1`,
      [userId],
    ),
    query<ReviewTotalsRow>(
      `SELECT COUNT(*)::int AS total,
              COUNT(*) FILTER (WHERE rating IN (3, 4))::int AS good_easy,
              COUNT(*) FILTER (WHERE rating = 1)::int AS again,
              COUNT(*) FILTER (WHERE rating = 2)::int AS hard
       FROM reviews
       WHERE user_id = $1`,
      [userId],
    ),
    query<FocusTotalsRow>(
      `SELECT COUNT(*) FILTER (WHERE mode = 'focus')::int AS focus_sessions,
              COALESCE((SUM(duration_seconds) FILTER (WHERE mode = 'focus') / 60), 0)::int AS focus_minutes
       FROM study_sessions
       WHERE user_id = $1`,
      [userId],
    ),
    query<DailyRow>(
      `SELECT TO_CHAR(reviewed_at AT TIME ZONE 'UTC', 'YYYY-MM-DD') AS day,
              COUNT(*)::int AS reviews,
              COUNT(*) FILTER (WHERE rating IN (3, 4))::int AS good_easy
       FROM reviews
       WHERE user_id = $1
         AND reviewed_at >= $2
         AND reviewed_at < $3
       GROUP BY day`,
      [userId, start14, end14],
    ),
    query<DailyRow>(
      `SELECT TO_CHAR(started_at AT TIME ZONE 'UTC', 'YYYY-MM-DD') AS day,
              COALESCE((SUM(duration_seconds) FILTER (WHERE mode = 'focus') / 60), 0)::int AS focus_minutes
       FROM study_sessions
       WHERE user_id = $1
         AND started_at >= $2
         AND started_at < $3
       GROUP BY day`,
      [userId, start14, end14],
    ),
    query<DailyRow>(
      `SELECT TO_CHAR(reviewed_at AT TIME ZONE 'UTC', 'YYYY-MM-DD') AS day,
              COUNT(*)::int AS reviews
       FROM reviews
       WHERE user_id = $1
         AND reviewed_at >= $2
       GROUP BY day`,
      [userId, start365],
    ),
    query<DailyRow>(
      `SELECT TO_CHAR(started_at AT TIME ZONE 'UTC', 'YYYY-MM-DD') AS day,
              COALESCE((SUM(duration_seconds) FILTER (WHERE mode = 'focus') / 60), 0)::int AS focus_minutes
       FROM study_sessions
       WHERE user_id = $1
         AND started_at >= $2
         AND mode = 'focus'
       GROUP BY day`,
      [userId, start365],
    ),
    query<ForecastRow>(
      `SELECT (c.due_date AT TIME ZONE 'UTC')::date::text AS day,
              COUNT(*)::int AS due_count
       FROM cards c
       JOIN decks d ON d.id = c.deck_id
       WHERE d.user_id = $1
         AND c.due_date >= $2
         AND c.due_date < $3
       GROUP BY day`,
      [userId, startForecast, endForecast],
    ),
    query<StreakDayRow>(
      `SELECT DISTINCT (started_at AT TIME ZONE 'UTC')::date::text AS day
       FROM study_sessions
       WHERE user_id = $1
         AND mode = 'focus'
       ORDER BY day`,
      [userId],
    ),
  ]);

  const reviewsByDay = new Map(
    dailyReviews.rows.map((row) => [
      row.day,
      { reviews: Number(row.reviews ?? 0), goodEasy: Number(row.good_easy ?? 0) },
    ]),
  );
  const focusByDay = new Map(
    dailyFocus.rows.map((row) => [row.day, Number(row.focus_minutes ?? 0)]),
  );
  const heatmapReviewsByDay = new Map(
    heatmapReviews.rows.map((row) => [row.day, Number(row.reviews ?? 0)]),
  );
  const heatmapFocusByDay = new Map(
    heatmapFocus.rows.map((row) => [row.day, Number(row.focus_minutes ?? 0)]),
  );
  const forecastByDay = new Map(
    forecast.rows.map((row) => [row.day, Number(row.due_count ?? 0)]),
  );

  const streaks = calculateStreaks(streakDays.rows.map((row) => row.day), today);

  const totals = reviewTotals.rows[0];

  const stats: StatsOverview = {
    generatedAt: new Date().toISOString(),
    totals: {
      cards: {
        total: Number(cards.rows[0]?.total ?? 0),
        due: Number(cards.rows[0]?.due ?? 0),
        new: Number(cards.rows[0]?.new_cards ?? 0),
        learning: Number(cards.rows[0]?.learning ?? 0),
      },
      reviews: {
        total: Number(totals?.total ?? 0),
        goodEasy: Number(totals?.good_easy ?? 0),
        again: Number(totals?.again ?? 0),
        hard: Number(totals?.hard ?? 0),
        accuracy: calculateAccuracy(Number(totals?.good_easy ?? 0), Number(totals?.total ?? 0)),
      },
      focus: {
        sessions: Number(focusTotals.rows[0]?.focus_sessions ?? 0),
        minutes: Number(focusTotals.rows[0]?.focus_minutes ?? 0),
      },
    },
    streak: {
      current: streaks.currentStreak,
      longest: streaks.longestStreak,
    },
    daily: fillDailyActivity(last14, reviewsByDay, focusByDay),
    heatmap: fillHeatmap(last365, heatmapReviewsByDay, heatmapFocusByDay),
    forecast: fillDueForecast(next7, forecastByDay),
  };

  res.json({ stats });
});