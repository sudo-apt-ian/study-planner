# Study Planner — Spaced Repetition, Pomodoro & Analytics

A full-stack study web application that combines **SM-2 spaced-repetition flashcards**, a **timestamp-accurate Pomodoro focus timer**, and a **progress analytics dashboard** in one workspace.

Built as an interview-ready TypeScript monorepo with a strict shared contract between the React frontend and Express/PostgreSQL backend.

---

## Screenshots & Demo

> *Replace these placeholders with screenshots/GIFs once the UI milestones are deployed.*

| Decks & Flashcards | Spaced Repetition Review |
| --- | --- |
| `![Decks & Cards Placeholder](docs/screenshots/decks.png)` | `![SM-2 Review Placeholder](docs/screenshots/review.png)` |

| Pomodoro Focus Timer | Progress Stats Dashboard |
| --- | --- |
| `![Pomodoro Timer Placeholder](docs/screenshots/pomodoro.png)` | `![Stats Dashboard Placeholder](docs/screenshots/stats.png)` |

---

## System Architecture

```mermaid
flowchart LR
  subgraph Client["apps/web (React 19 + Vite + Tailwind v4)"]
    UI["Feature Modules\n(auth, decks, review, pomodoro, stats)"]
    TQ["TanStack Query Cache"]
    UI --> TQ
  end

  subgraph Shared["packages/shared"]
    TYPES["Domain Types"]
    ZOD["Zod Schemas"]
    SM2["Pure SM-2 Engine"]
  end

  subgraph Server["apps/api (Node + Express 5 + TypeScript)"]
    AUTH["scrypt + HS256 JWT\n(HttpOnly Cookies)"]
    ROUTES["REST API Routes\n/auth /decks /cards /reviews /sessions /stats"]
    POOL["pg.Pool + SQL Migrations"]
    AUTH --> ROUTES --> POOL
  end

  DB[("PostgreSQL / Supabase")]

  TQ <-->|"JSON over HTTPS + Cookie"| ROUTES
  POOL <-->|"Parameterized SQL"| DB
  Shared -.-> Client
  Shared -.-> Server
```

### Why This Architecture
- **Shared workspace (`@study-planner/shared`)**: Single source of truth for TypeScript types, Zod validation schemas, and the pure SM-2 scheduling function — prevents client/server contract drift and lets the review UI preview next-interval labels locally.
- **Testable API factory (`createApp()` vs `index.ts`)**: Separating Express app creation from `app.listen()` allows fast in-memory integration testing without port conflicts.
- **Security by default**: Memory-hard `crypto.scrypt` password hashing with `timingSafeEqual`, HS256 JWTs stored in `HttpOnly` cookies (mitigating XSS token theft), Zod input validation, and user-scoped SQL queries on every resource (preventing IDOR).

---

## Whole-System Build Plan & Milestones

| Milestone | Scope | Status |
| --- | --- | --- |
| **A. Project Setup & Architecture** | npm workspaces monorepo (`packages/shared`, `apps/api`, `apps/web`), strict TypeScript, Tailwind v4 design tokens, Vite `/api` proxy, centralized `AppError` handler, health endpoint | Done |
| **B. Database Schema, Auth & Core REST API** | PostgreSQL schema & migration runner (`001_initial_schema.sql`), `pg.Pool`, `scrypt` + JWT `HttpOnly` cookie auth, REST endpoints for Auth, Decks (single-query `FILTER` counts), Cards (+ transactional bulk import), and Study Sessions | Done |
| **C. Auth UI, Deck/Card CRUD & CSV** | Sign-in/register flow, `AuthProvider`, Deck grid (`new / learning / due` counts), Card CRUD, search & tag filters, RFC 4180 CSV parser/exporter with unit tests | Done |
| **D.** Spaced Repetition (SM-2) & Review Screen | Pure SM-2 scheduler in `packages/shared` with comprehensive edge-case unit tests, `GET /api/reviews/queue` & transactional `POST /api/reviews`, 3D card flip animation, keyboard shortcuts (`Space`, `1–4`) | Done |
| **E. Pomodoro Focus Timer** | Configurable Focus / Short Break / Long Break (4 rounds), deck linking, timestamp-based drift-free countdown (accurate in background tabs), Web Audio / Browser Notification alert, session persistence via `POST /api/sessions` | Done |
| **F.** Progress Stats Dashboard | `GET /api/stats/overview` SQL aggregations, daily reviews bar chart, accuracy trend (% Good/Easy vs Again), Pomodoro focus time, current & longest study streaks, GitHub-style calendar heatmap, 7-day due forecast | Done |
| **G.** Polish, Testing & Deployment | Accessibility fixes (modal focus trap, live regions, aria-hidden faces), verification notes, interview talking points, and a Vercel + Render/Railway + Supabase deployment guide | Done |
| **H.** Group Study & Quiz Battles | Groups with invite codes, quiz snapshots from decks, 2-second polling rooms, correctness/speed scoring, live leaderboard, host start/advance/finish, play again, and ownership transfer on host leave | Done (build/typecheck/tests; live DB/group E2E pending) |

### Pomodoro timer behavior

- The countdown is timestamp-based: remaining time is `endTimestamp - Date.now()`, so background tabs stay accurate instead of drifting.
- Focus/short-break/long-break lengths and round count persist in `localStorage`; saving settings resets the timer to focus.
- Completed focus and break sessions POST `/api/sessions` with the linked deck, start time, and duration. Break time is recorded but excluded from the focus-time total.
- Completion plays a Web Audio chime and, when notification permission is granted and the tab is hidden, a browser notification.

---

## Features

### 1. Decks & Flashcards
- Create, edit, delete, and color-code study decks.
- Live **New**, **Learning**, and **Due** counts per deck (computed in a single SQL `FILTER` query).
- Create, edit, and delete cards with optional tags.
- Full-text search (`front` / `back`) and tag chip filtering.
- RFC 4180 CSV bulk import (with row-level validation preview) and CSV export.

### 2. Spaced Repetition Review (SM-2)
- Pure SM-2 scheduling engine storing `interval`, `easeFactor` (default `2.5`, floor `1.3`), `repetitions`, and `dueDate` on each card.
- Daily review queue fetches only cards due today or earlier.
- 3D flip animation and full keyboard control (`Space` to flip, `1` Again, `2` Hard, `3` Good, `4` Easy).
- Every review is logged in an append-only `reviews` table for analytics.

### 3. Pomodoro Focus Timer
- Default **25m focus / 5m short break / 15m long break** after 4 rounds (all customizable).
- Start, pause, reset, and skip controls.
- Linked to a deck/subject and persisted to `study_sessions` upon completion.
- **Drift-free timing**: calculates remaining time from `endTimestamp - Date.now()` rather than decrementing inside `setInterval`, so backgrounded browser tabs stay exact.
- Sound chime and optional Browser Notification when a session ends.

### 4. Progress Stats Dashboard
- **Cards reviewed per day** (bar chart)
- **Accuracy over time** (% rated Good/Easy vs Again)
- **Study time per day/week** from logged Pomodoro sessions
- **Current & longest study streak**
- **Activity calendar heatmap** (GitHub-style)
- **7-day review forecast** of upcoming due cards

### 5. Group Study & Quiz Battles
- Create a group, share an 8-character invite code, and join from the Groups page; ownership transfers automatically if the host leaves.
- A host starts a quiz from one of their decks (5–20 questions). Each question is multiple choice, with distractors drawn from the group’s cards.
- Members answer the current question in a live room (2-second polling). Correct answers score up to 100 points, with faster answers earning more; wrong answers score zero.
- The leaderboard updates after every answer. Once everyone has answered, the correct answer and each person’s choice/points are revealed; the host advances to the next question or ends the quiz. “Play again” starts a new quiz from the same deck.
- The room uses polling rather than WebSockets so it works on Vercel’s serverless function; this keeps the deployment stateless and simple.

---

## Tech Stack

- **Frontend (`apps/web`)**: React 19, TypeScript (strict), Vite 6, Tailwind CSS v4, React Router v7, TanStack Query v5, Lucide Icons
- **Backend (`apps/api`)**: Node.js (v22+), Express 5, TypeScript, `pg` (node-postgres), Helmet, CORS, Zod
- **Shared (`packages/shared`)**: TypeScript domain types, Zod schemas, pure SM-2 scheduler
- **Database**: PostgreSQL (Supabase)
- **Testing**: Vitest
- **Deployment Target**: Vercel (`apps/web`) + Render or Railway (`apps/api`) + Supabase (PostgreSQL)

---

## Folder Structure

```text
Study Planner/
├── package.json                          # npm workspaces root scripts
├── README.md
├── packages/
│   └── shared/
│       └── src/
│           ├── types/domain.ts           # User, Deck, Card, StudySession types
│           ├── types/groups.ts           # Group, quiz, and leaderboard types
│           ├── schemas/api.ts            # Shared Zod validation schemas
│           ├── schemas/groups.ts         # Group/quiz Zod schemas
│           ├── quiz/scoring.ts           # Quiz speed/correctness scoring
│           └── sm2/                      # Pure SM-2 engine + tests
└── apps/
    ├── api/
    │   ├── .env.example
    │   └── src/
    │       ├── index.ts                  # HTTP server + graceful pool shutdown
    │       ├── app.ts                    # Express app factory
    │       ├── config/env.ts             # Zod-validated env config
    │   │   ├── db/
    │   │   │   ├── pool.ts               # pg.Pool + withTransaction helper
    │   │   │   ├── migrate.ts            # Idempotent SQL migration runner
    │   │   │   └── migrations/
    │   │   │       ├── 001_initial_schema.sql
    │   │   │       └── 003_groups_quizzes.sql
    │   │   ├── lib/auth.ts               # scrypt hashing + HS256 JWT + tests
    │   │   ├── middleware/               # requireAuth, validateBody, errorHandler
    │   │   └── routes/                   # health, auth, decks, cards, groups, sessions
    └── web/
        ├── .env.example
        ├── vite.config.ts
        └── src/
            ├── index.css                 # Tailwind v4 + semantic design tokens
            ├── lib/                      # apiFetch client, RFC 4180 CSV util
            ├── components/               # AppShell, shared UI primitives
            └── features/                 # auth, decks, groups, review, pomodoro, stats
```

---

## Database Schema

Defined in [`apps/api/src/db/migrations/001_initial_schema.sql`](apps/api/src/db/migrations/001_initial_schema.sql) and extended by
[`003_groups_quizzes.sql`](apps/api/src/db/migrations/003_groups_quizzes.sql):

| Table | Purpose | Key Indexes |
| --- | --- | --- |
| `users` | Account credentials (`email`, `name`, `password_hash`) | `idx_users_email_lower (lower(email))` |
| `decks` | User-owned study decks (`name`, `description`, `color`) | `idx_decks_user_id (user_id)` |
| `cards` | Flashcards + SM-2 state (`interval_days`, `ease_factor`, `repetitions`, `due_date`, `tags[]`) | `idx_cards_deck_due (deck_id, due_date)`, `idx_cards_tags_gin USING GIN (tags)` |
| `reviews` | Append-only review history (`rating`, previous/new interval & ease, `reviewed_at`) | `idx_reviews_card_id (card_id)`, `idx_reviews_user_reviewed_at (user_id, reviewed_at DESC)` |
| `study_sessions` | Completed Pomodoro logs (`deck_id ON DELETE SET NULL`, `started_at`, `duration_seconds`, `mode`) | `idx_study_sessions_user_started_at (user_id, started_at DESC)`, `idx_study_sessions_deck_id (deck_id)` |
| `groups` | Group names and 8-character invite codes | unique `invite_code`; `idx_groups_created_by` |
| `group_members` | Group membership and owner/member role | primary key `(group_id, user_id)`; `idx_group_members_user` |
| `quiz_sessions` | Quiz rooms (`lobby` / `active` / `finished`), host, deck snapshot, question count | `idx_quiz_sessions_group` |
| `quiz_questions` | Question prompts, four shuffled options, correct option, card snapshot, per-question `opens_at` | unique `(quiz_session_id, question_index)` |
| `quiz_answers` | One answer per user/question: choice, correctness, response time, points | unique `(question_id, user_id)`; `idx_quiz_answers_user` |

---

## REST API Overview

| Method | Endpoint | Description |
| --- | --- | --- |
| `GET` | `/api/health` | Service health check |
| `POST` | `/api/auth/register` | Create account & set `HttpOnly` JWT cookie |
| `POST` | `/api/auth/login` | Authenticate & set `HttpOnly` JWT cookie |
| `POST` | `/api/auth/logout` | Clear auth cookie |
| `GET` | `/api/auth/me` | Return current authenticated user |
| `GET` / `POST` | `/api/decks` | List decks (with new/learning/due counts) / Create deck |
| `GET` / `PATCH` / `DELETE` | `/api/decks/:id` | Get, update, or delete deck |
| `GET` / `POST` | `/api/cards` | Filter cards (`?deckId=&tag=&q=`) / Create card |
| `POST` | `/api/cards/import` | Transactional bulk card import |
| `PATCH` / `DELETE` | `/api/cards/:id` | Update or delete card |
| `GET` / `POST` | `/api/sessions` | List recent / log completed Pomodoro session |
| `GET` / `POST` | `/api/reviews/queue`, `/api/reviews` | *(Milestone D)* Fetch due queue / record SM-2 review |
| `GET` / `POST` | `/api/groups` | List my groups / create a group (returns invite code) |
| `POST` | `/api/groups/join` | Join a group with an invite code |
| `GET` / `DELETE` | `/api/groups/:id` | Group detail + members / leave (ownership transfers if the host leaves) |
| `GET` / `POST` | `/api/groups/:id/quizzes` | List quizzes / create a quiz from a deck (lobby) |
| `GET` | `/api/groups/:id/quizzes/:quizId` | Quiz state: current question, my answer, results, leaderboard |
| `POST` | `/api/groups/:id/quizzes/:quizId/start` | Host starts the quiz |
| `POST` | `/api/groups/:id/quizzes/:quizId/answer` | Submit one answer to the current question |
| `POST` | `/api/groups/:id/quizzes/:quizId/next` | Host advances (or finishes on the last question) |
| `POST` | `/api/groups/:id/quizzes/:quizId/finish` | Host ends the quiz early |
| `GET` | `/api/stats/overview` | Aggregated analytics, streaks, heatmap & forecast |

`GET /api/reviews/queue` returns up to 200 due cards, soonest due first, plus `dueCount` — the total matching the optional `deckId` filter before the page limit. `POST /api/reviews` runs in one transaction: it locks the card row, applies the SM-2 update, and appends the `reviews` audit row together, so a failure leaves neither a partial card update nor a partial log.

`GET /api/stats/overview` returns totals (cards due/new/learning, review accuracy and rating counts, focus minutes), current/longest streaks, a 14-day daily series, a 365-day heatmap, and a 7-day due forecast. Dates are UTC calendar days; a streak counts days with at least one focus session and stays alive if today has not happened yet.

Group quizzes generate a snapshot of questions and shuffled options when the host creates the lobby, so later deck edits do not change an in-flight quiz. Scoring lives in `calculateQuizPoints`: a correct answer starts at 100 and loses 1 point per second, with a 50-point floor; wrong answers score 0. The API hides the correct option/answer until every group member has answered, then reveals it and the per-person results. Clients poll the state endpoint every 2 seconds while a quiz is active; the host controls `next`/`finish`. All group routes require membership, and only the quiz host can start, advance, or finish.

---

## How the SM-2 Algorithm Works

Each card maintains:
- **Repetitions (`n`)**: consecutive successful recalls (starts at `0`).
- **Interval (`I`)**: days until the next review (starts at `0`).
- **Ease Factor (`EF`)**: multiplier controlling how quickly intervals grow (starts at `2.5`, minimum floor `1.3`).
- **Due Date**: `now + I days`.

After flipping a card, the user rates recall quality (`1–4`):

| Rating | Effect |
| --- | --- |
| **1 — Again** | Reset `repetitions = 0`, set `interval = 1` day, decrease `easeFactor` (clamped at `>= 1.3`). |
| **2 — Hard** | Small interval growth (`max(1, round(interval * 1.2))` or `1` day if new), slight `easeFactor` penalty. |
| **3 — Good** | Standard SM-2 progression: `1d` (1st rep) → `6d` (2nd rep) → `round(interval * easeFactor)` thereafter. |
| **4 — Easy** | Standard progression with a bonus multiplier (`1.3x`) and a slight `easeFactor` boost. |

---

## Local Setup

### Prerequisites
- Node.js 20+ (tested on Node 24)
- PostgreSQL 14+ or a free [Supabase](https://supabase.com) project

### 1. Install dependencies
```bash
npm install
```

### 2. Configure environment variables
Copy `apps/api/.env.example` to `apps/api/.env` and fill in your values:

| Variable | Location | Description |
| --- | --- | --- |
| `NODE_ENV` | `apps/api/.env` | `development`, `test`, or `production` |
| `PORT` | `apps/api/.env` | API port (default `4000`) |
| `CORS_ORIGIN` | `apps/api/.env` | Frontend origin (default `http://localhost:5173`) |
| `DATABASE_URL` | `apps/api/.env` | PostgreSQL / Supabase Session Pooler connection URI |
| `JWT_SECRET` | `apps/api/.env` | Random 32+ character secret for signing JWTs |
| `VITE_API_URL` | `apps/web/.env` | Optional in dev (uses Vite proxy); set to deployed API URL in production |

### 3. Run database migrations
```bash
npm run db:migrate -w @study-planner/api
```

### 4. Start development servers
```bash
npm run dev
```
- Web app: `http://localhost:5173`
- API server: `http://localhost:4000/api/health`

### 5. Build & run tests
```bash
npm run build
npm test
```

---

## Deployment Plan

1. **Database (Supabase)**: Create a project, copy the **Session Pooler** `DATABASE_URL`, and run `npm run db:migrate -w @study-planner/api`. Migrations are idempotent and include the group/quiz tables (`003_groups_quizzes.sql`).
2. **Vercel (web + serverless API)**: Import the repository with **Root Directory = repo root**, Framework Preset **Other**, Build Command `npm run build`, and Output Directory `apps/web/dist`. Add `DATABASE_URL`, `JWT_SECRET`, and `NODE_ENV=production` (plus optional `CORS_ORIGIN`). The committed `vercel.json` routes `/api/*` to `api/index.mjs`; do **not** set `VITE_API_URL` for this setup. Vercel does not run migrations, so run them against Supabase before first use.
3. **Check the deploy**: `/api/health` → 200, `/api/health/db` → 200, sign up, create a group and a quiz, and confirm the live room/leaderboard. A 503 from `/api/health/db` means the DB URI or Supabase connection is wrong; a missing `users` table means the migration did not run.

See [DEPLOYMENT.md](DEPLOYMENT.md) for the full guide, including Supabase pooler setup, environment variables, cookie/CORS notes, post-deploy smoke tests, and troubleshooting. The separate Render/Railway API + Vercel frontend option is still documented there for a split deployment; that setup requires `VITE_API_URL` and CORS.

## Documentation

- [Deployment guide](DEPLOYMENT.md)
- [Verification notes](docs/VERIFICATION.md)
- [Group study & quiz design](docs/GROUP_STUDY.md)
- [Interview talking points](docs/INTERVIEW.md)

---

## Future Improvements
- Real-time push (WebSockets or SSE) instead of 2-second polling for group quizzes
- Email/SMS invitations and group roles beyond host/member
- Quiz question authoring and question-bank reuse
- Dark mode theme toggle with persisted system preference
- Offline-first review queue & background sync (PWA + IndexedDB)
- Daily study goals and scheduled review reminders
- Markdown & code-block syntax highlighting on flashcards
- Deck sharing / public read-only deck links
