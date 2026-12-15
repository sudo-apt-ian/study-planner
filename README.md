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
│           ├── schemas/api.ts            # Shared Zod validation schemas
│           └── sm2/                      # (Milestone D) Pure SM-2 engine + tests
└── apps/
    ├── api/
    │   ├── .env.example
    │   └── src/
    │       ├── index.ts                  # HTTP server + graceful pool shutdown
    │       ├── app.ts                    # Express app factory
    │       ├── config/env.ts             # Zod-validated env config
    │       ├── db/
    │       │   ├── pool.ts               # pg.Pool + withTransaction helper
    │       │   ├── migrate.ts            # Idempotent SQL migration runner
    │       │   └── migrations/
    │       │       └── 001_initial_schema.sql
    │       ├── lib/auth.ts               # scrypt hashing + HS256 JWT + tests
    │       ├── middleware/               # requireAuth, validateBody, errorHandler
    │       └── routes/                   # health, auth, decks, cards, sessions
    └── web/
        ├── .env.example
        ├── vite.config.ts
        └── src/
            ├── index.css                 # Tailwind v4 + semantic design tokens
            ├── lib/                      # apiFetch client, RFC 4180 CSV util
            ├── components/               # AppShell, shared UI primitives
            └── features/                 # auth, decks, review, pomodoro, stats
```

---

## Database Schema

Defined in [`apps/api/src/db/migrations/001_initial_schema.sql`](apps/api/src/db/migrations/001_initial_schema.sql):

| Table | Purpose | Key Indexes |
| --- | --- | --- |
| `users` | Account credentials (`email`, `name`, `password_hash`) | `idx_users_email_lower (lower(email))` |
| `decks` | User-owned study decks (`name`, `description`, `color`) | `idx_decks_user_id (user_id)` |
| `cards` | Flashcards + SM-2 state (`interval_days`, `ease_factor`, `repetitions`, `due_date`, `tags[]`) | `idx_cards_deck_due (deck_id, due_date)`, `idx_cards_tags_gin USING GIN (tags)` |
| `reviews` | Append-only review history (`rating`, previous/new interval & ease, `reviewed_at`) | `idx_reviews_card_id (card_id)`, `idx_reviews_user_reviewed_at (user_id, reviewed_at DESC)` |
| `study_sessions` | Completed Pomodoro logs (`deck_id ON DELETE SET NULL`, `started_at`, `duration_seconds`, `mode`) | `idx_study_sessions_user_started_at (user_id, started_at DESC)`, `idx_study_sessions_deck_id (deck_id)` |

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
| `GET` | `/api/stats/overview` | Aggregated analytics, streaks, heatmap & forecast |

`GET /api/reviews/queue` returns up to 200 due cards, soonest due first, plus `dueCount` — the total matching the optional `deckId` filter before the page limit. `POST /api/reviews` runs in one transaction: it locks the card row, applies the SM-2 update, and appends the `reviews` audit row together, so a failure leaves neither a partial card update nor a partial log.

`GET /api/stats/overview` returns totals (cards due/new/learning, review accuracy and rating counts, focus minutes), current/longest streaks, a 14-day daily series, a 365-day heatmap, and a 7-day due forecast. Dates are UTC calendar days; a streak counts days with at least one focus session and stays alive if today has not happened yet.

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

1. **Database (Supabase)**: Create a project, copy the **Session Pooler** `DATABASE_URL`, and run `npm run db:migrate -w @study-planner/api`.
2. **Backend (Render or Railway)**: Deploy `apps/api` with build command `npm install && npm run build -w @study-planner/shared && npm run build -w @study-planner/api`, start command `npm run start -w @study-planner/api`, and set `NODE_ENV=production`, `DATABASE_URL`, `JWT_SECRET`, and `CORS_ORIGIN`.
3. **Frontend (Vercel)**: Deploy `apps/web` with `VITE_API_URL=https://<your-api-host>/api`.

See [DEPLOYMENT.md](DEPLOYMENT.md) for the full guide, including Supabase pooler setup, environment variables, cookie/CORS notes, post-deploy smoke tests, and troubleshooting.

## Documentation

- [Deployment guide](DEPLOYMENT.md)
- [Verification notes](docs/VERIFICATION.md)
- [Interview talking points](docs/INTERVIEW.md)

---

## Future Improvements
- Dark mode theme toggle with persisted system preference
- Offline-first review queue & background sync (PWA + IndexedDB)
- Daily study goals and scheduled review reminders
- Markdown & code-block syntax highlighting on flashcards
- Deck sharing / public read-only deck links
