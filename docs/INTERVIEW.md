# Interview Talking Points

## 30-second pitch

Study Planner is a full-stack TypeScript monorepo for spaced-repetition study. It has a pure SM-2 scheduler shared by the API and client, a transactional review API with an append-only audit log, a Pomodoro timer that stays accurate in background tabs, and a stats dashboard built from SQL aggregations. The frontend and backend share TypeScript types and Zod schemas, and the project is verified with typecheck, production builds, unit tests, API smoke tests, and headless UI checks.

## Architecture and contracts

- **npm workspaces**: `packages/shared` holds domain types, Zod schemas, the SM-2 engine, and stats helpers; `apps/api` is Express + `pg`; `apps/web` is React 19 + Vite + Tailwind + TanStack Query.
- **One source of truth**: shared types/schemas prevent the web and API from drifting. The API imports the built shared package, so the build order is shared → API → web.
- **Server owns mutation**: the client sends a cardId and rating; the API re-reads the card under a row lock, computes the next interval/ease/repetitions, updates the card, and inserts the audit row in one transaction.
- **React Query** handles server state, caching, and cache updates after a review; the reviewed card is removed from the queue cache so the session advances without a refetch.

## SM-2 decisions

- Ratings are Again/Hard/Good/Easy. Again resets repetitions and schedules one day; Hard grows ~20% (one day for new cards); Good uses 1 → 6 → interval × ease; Easy adds a 1.3× bonus and a small ease boost.
- Ease is floored at 1.3 and rounded to two decimals to avoid floating-point drift (2.3 − 0.2 = 2.1, not 2.0999…).
- The scheduler is pure and deterministic, which makes it easy to unit-test and share. The API applies it; the web uses the same function to preview the next interval on each rating button.
- Tradeoff: this is SM-2-style, not a full SM-2 implementation with exact original scheduling tables or FSRS. It is transparent, testable, and sufficient for a personal spaced-repetition app.

## Review API correctness

- The queue returns up to 200 due cards, soonest due first, plus `dueCount` for the total matching an optional deck filter.
- `POST /api/reviews` scopes the card to the authenticated user's decks, so another user's card returns 404 rather than leaking data.
- The card row is locked (`FOR UPDATE OF c`) and the update/audit insert commit together. If the insert fails, the interval change rolls back.
- Rating validation and UUID validation happen before touching the database.
- Tradeoff: no pagination beyond the 200-card cap; a very large due queue is presented as a session of 200 with `dueCount` showing the remainder.

## Pomodoro timer

- Timing is timestamp-based: `remaining = endTimestamp - Date.now()` on each tick. That avoids drift from missed/background ticks and makes pause/resume accurate.
- Settings persist in `localStorage` with clamping/defaults, so corrupt or old data falls back safely.
- Completing a session logs focus/break time to `study_sessions`; stats filter focus time for study totals.
- Audio is unlocked on a user gesture and notifications are requested at start; browser notifications only fire when the tab is hidden, with an in-page notice otherwise.
- Tradeoff: the running timer is not persisted across a full page reload, and completion timing can be delayed by aggressive background-tab throttling. The displayed time remains correct; a durable scheduler/worker would be the next step for exact cross-device alerts.

## Stats dashboard

- One endpoint runs targeted SQL aggregates: card totals, review totals/rating buckets, focus totals, 14-day daily series, a 365-day heatmap, a 7-day due forecast, and focus days for streaks.
- Dates are UTC calendar days; streaks are computed in a shared helper and count days with at least one focus session. The current streak survives if today has not happened yet (yesterday still counts).
- The heatmap and charts are custom SVG, avoiding a chart dependency while keeping the bundle small; charts have labels and the daily data is also available in a table.
- Tradeoff: no per-deck breakdown or timezone-aware day boundaries yet, and the stats endpoint is read-heavy (several aggregates) rather than one single query. It is appropriate for personal-scale data.

## Verification and engineering habits

- Strict TypeScript (`noUncheckedIndexedAccess`, `noUnusedLocals`), isolated modules, and lint-friendly code.
- Unit tests for pure logic (SM-2, stats date/streak/accuracy/fill helpers) plus auth and CSV tests.
- API smoke tests for auth/validation and route wiring; build/typecheck/test in the final check.
- UI checks with headless Chrome and mocked API data to verify rendering without a database.
- Accessibility work: modal focus trap/restoration, live regions, `aria-hidden` for the inactive card face, chart roles/labels, and data tables.
- Honest verification: document what was actually run and what still needs a real database rather than claiming unverified coverage.

## Likely follow-up questions

- **Why not use an existing SM-2 library?** The project needed a shared, testable scheduler with exact behavior and preview logic; the implementation is small and fully unit-tested.
- **How do you prevent double-scoring or stale reviews?** The endpoint validates input, re-reads the current card, and applies the update under a row lock in a transaction; the client only sends the rating.
- **What happens when the tab sleeps?** The countdown recalculates from the end timestamp when the tab wakes, so the display catches up; a background notification may be throttled by the browser.
- **How would you scale this?** Add pagination/cursors to the review queue, move stats to materialized views/read replicas for large datasets, add indexes for review/session date ranges, and consider a job scheduler for reminders.
- **What would you fix next?** Persist the running Pomodoro session, add timezone-aware reporting, add per-deck stats, and wire a real E2E/CI browser suite.