# Lirip (ᜎᜒᜇᜒᜉ᜔) — Spaced Repetition, Pomodoro & Analytics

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
    UI["Feature Modules\n(auth, decks, review, cram, pomodoro, stats)"]
    TQ["TanStack Query Cache"]
    UI --> TQ
  end

  subgraph Shared["packages/shared"]
    TYPES["Domain Types"]
    ZOD["Zod Schemas"]
    SM2["Pure SM-2 Engine"]
    CRAM["Cram planner"]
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
- **Security by default**: Memory-hard `crypto.scrypt` password hashing with `timingSafeEqual`, HS256 JWTs stored in `HttpOnly` cookies (mitigating XSS token theft), double-submit CSRF protection for cookie-authenticated state changes, Zod input validation, and user-scoped SQL queries on every resource (preventing IDOR).

---

## Whole-System Build Plan & Milestones

| Milestone | Scope | Status |
| --- | --- | --- |
| **A. Project Setup & Architecture** | npm workspaces monorepo (`packages/shared`, `apps/api`, `apps/web`), strict TypeScript, Tailwind v4 design tokens, Vite `/api` proxy, centralized `AppError` handler, health endpoint | Done |
| **B. Database Schema, Auth & Core REST API** | PostgreSQL schema & migration runner (`001_initial_schema.sql`), `pg.Pool`, `scrypt` + JWT `HttpOnly` cookie auth, REST endpoints for Auth, Decks (single-query `FILTER` counts), Cards (+ transactional bulk import), and Study Sessions | Done |
| **C. Auth UI, Deck/Card CRUD & CSV** | Sign-in/register flow, `AuthProvider`, Deck grid (`new / learning / due` counts), Card CRUD, search & tag filters, RFC 4180 CSV parser/exporter with unit tests | Done |
| **D.** Spaced Repetition (SM-2) & Review Screen | Pure SM-2 scheduler in `packages/shared` with comprehensive edge-case unit tests, `GET /api/reviews/queue` & transactional `POST /api/reviews`, 3D card flip animation, keyboard shortcuts (`Space`, `1–4`) | Done |
| **E. Pomodoro Focus Timer** | Configurable Focus / Short Break / Long Break (4 rounds), deck linking, timestamp-based drift-free countdown (accurate in background tabs), Web Audio / Browser Notification alert, session persistence via `POST /api/sessions` | Done |
| **F.** Progress Stats Dashboard | `GET /api/stats/overview` SQL aggregations, daily reviews bar chart, accuracy trend (% Good/Easy vs Again), Pomodoro focus time, current & longest study streaks, year-selectable GitHub-style contribution graph with month/weekday labels, 7-day due forecast | Done |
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
- **Deck JSON export/import:** save a deck and all its cards as JSON, then import them into a new deck.
- **Document upload:** import PDF, DOC, DOCX, PPT, or PPTX files. Text is extracted server-side; PDFs larger than about 12,000 characters are summarized first (LLM when a provider is configured, otherwise an extractive fallback) and cards are generated from that summary. AI is used when a provider is configured, otherwise a deterministic local fallback creates the cards. Legacy `.doc`/`.ppt` are rejected with a "save as .docx/.pptx" message.

#### Document import and AI configuration

- Set `GEMINI_API_KEY` (Gemini) or `GROQ_API_KEY` (Groq) in the API environment. The AI tutor and document imports use the configured provider; if no key is present, document imports still work with local card generation.
- The UI caps uploads at 10 MB; the API accepts up to 25 MB. Vercel function body limits are lower (about 4.5 MB), so production uploads above that size must be hosted with a larger request limit or uploaded in chunks.
- PDFs must contain a text layer. Scanned/image-only PDFs return a "No readable text" error unless OCR is added. PPTX table/chart text may be incomplete.
- Imported cards are deduplicated by front/back; an upload that adds no new cards returns a clear duplicate error.

### 2. Spaced Repetition Review (SM-2)
- Pure SM-2 scheduling engine storing `interval`, `easeFactor` (default `2.5`, floor `1.3`), `repetitions`, and `dueDate` on each card.
- Daily review queue fetches only cards due today or earlier.
- 3D flip animation and full keyboard control (`Space` to flip, `1` Again, `2` Hard, `3` Good, `4` Easy).
- Every review is logged in an append-only `reviews` table for analytics.

### 3. Cram Mode (exam tomorrow)
- Enter exam date/time and available hours; the planner fits 25-minute priority sprints with 5-minute breaks.
- Sorts due cards by overdue time, new/learning status, ease factor, and short intervals, then fills blocks down to the available time.
- Adds a mixed-check block when time remains and uses the first card in each block as the starting priority.
- **Start block** opens that block’s cards for retrieval practice; ratings submit through the normal review API.
- Skip any card with **Skip card** or `S`; skipped cards are counted in the block summary.
- A block timer tracks elapsed time with pause/resume and a progress indicator.
- Refreshing mid-block shows a resume prompt with the current card, skips, and elapsed time; **Resume block** continues where you left off, and **Discard block** clears the saved progress.
- The **Session summary** aggregates ratings, skips, accuracy, and weak cards across blocks, with a per-block breakdown and an option to review all of them again. **Copy summary** puts the totals and per-block lines on the clipboard.
- Session results are stored in the browser and restored on reload; **Clear results** removes them.
- **Save session** stores a past-session snapshot with block totals, accuracy, and weak-card count.
- **Load** on a past session restores its plan and recorded block results. Each past session also has a trash control that asks before deleting. The **Past sessions** section totals sessions, blocks, rated cards, skipped cards, and average accuracy when ratings exist. Use **Details** to expand each saved session's per-block card counts and rated/skipped/rating totals.
- **Recent plans** keeps up to five generated plans and lets you reload their exam date, hours, topics, and block layout. Each entry has a trash control that asks before deleting. Use **Export** on an entry to download its plan JSON.
- **History backup** exports recent plans and past sessions as JSON or CSV, or imports a JSON bundle and merges it with what is stored locally. Invalid entries are reported and skipped in the import notice. **Import plan** adds a single exported plan JSON to Recent plans. **Clear all data** removes the plan, active block, results, recent plans, and past sessions after confirmation.
- After a block, Again/Hard cards are listed with a **Review weak cards again** action.
- Includes a **10-minute fallback** plan: one 10-minute block with a 5-card cap and no break.
- Supports keyboard controls in the session: `Space` flips, and `1`–`4` rate after flipping. The plan toolbar includes a **Keyboard shortcuts** modal listing these controls. The command palette also includes **Open Cram Mode (exam prep)** under Ctrl+K.
- Persists the current exam/plan locally and restores it when you return before the exam; **Start fresh** clears it.
- Filter by card tags/topics before planning; selections are saved with the plan.
- **Recent plans** keeps up to five generated plans and lets you reload their exam date, hours, topics, and block layout.
- Rejects study plans that exceed the time remaining before the exam.
- If cards do not fit, the plan says how many were left out and focuses on the highest-risk cards first.
- Uses the existing due-card queue and review submission flow, so it needs a real database for end-to-end verification.

### 4. Pomodoro Focus Timer
- Default **25m focus / 5m short break / 15m long break** after 4 rounds (all customizable).
- Start, pause, reset, and skip controls.
- Linked to a deck/subject and persisted to `study_sessions` upon completion.
- **Drift-free timing**: calculates remaining time from `endTimestamp - Date.now()` rather than decrementing inside `setInterval`, so backgrounded browser tabs stay exact.
- Sound chime and optional Browser Notification when a session ends.

### 5. Progress Stats Dashboard
- **Cards reviewed per day** (bar chart)
- **Accuracy over time** (% rated Good/Easy vs Again)
- **Study time per day/week** from logged Pomodoro sessions
- **Current & longest study streak**
- **Contribution graph (GitHub-style)** with month/weekday labels, per-day reviews/focus detail, an active-day count, and a year selector for years with activity.
- **7-day review forecast** of upcoming due cards
- **Local practice summary:** saved Cram sessions and Feynman notes are summarized on this page, including Cram blocks/rated/skipped/accuracy and the average Feynman score.

### 6. Group Study & Quiz Battles
- Create a group, share an 8-character invite code, and join from the Groups page; ownership transfers automatically if the host leaves.
- A host starts a quiz from one of their decks (5–20 questions). Each question is multiple choice, with distractors drawn from the group’s cards.
- Members answer the current question in a live room (2-second polling). Correct answers score up to 100 points, with faster answers earning more; wrong answers score zero.
- The leaderboard updates after every answer. Once everyone has answered, the correct answer and each person’s choice/points are revealed; the host advances to the next question or ends the quiz. “Play again” starts a new quiz from the same deck.
- The room uses polling rather than WebSockets so it works on Vercel’s serverless function; this keeps the deployment stateless and simple.

### 7. Feynman Technique
- Write an explanation from memory, self-score it, and repeat through passes until it passes; recent notes are stored locally.
- **Recent notes** supports loading a note, editing it in place, per-note delete, clear history with confirmation, and JSON export/import.
- Editing a recent note loads its topic and pass count into the composer; the next check updates that note, increments its pass count, and persists the change.
- Import skips invalid entries and reports how many were skipped; export includes all recent notes.
- The Stats page summarizes Feynman note count and average score alongside Cram activity.

### 8. Admin Accounts and Roles
- `users.role` is now a first-class field (`member` or `admin`), and every authenticated request checks the current role from the database rather than trusting the JWT.
- Admin-only API: `GET /api/admin/users` lists accounts, `PATCH /api/admin/users/:id/role` changes a user’s role, and `DELETE /api/admin/users/:id` deletes a non-admin account. The last admin cannot be demoted or deleted, and admins cannot delete themselves.
- `/admin` is a protected page that lists accounts and lets an admin change roles; the Admin navigation item appears only for admin users.
- Admins can also delete a non-admin account from `/admin` after confirmation. Self-delete and deleting the last admin are disabled/blocked.
- Bootstrap/create an admin with `ADMIN_EMAIL`, `ADMIN_PASSWORD`, and optional `ADMIN_NAME`, then run `npm run admin:create -w @study-planner/api`. This upserts the account and sets its password and role.
- The account `iancabral977@gmail.com` exists with the `admin` role and was verified through login, `/api/admin/users`, and the `/admin` UI.

---

## All Plans

This README contains the full plan inventory. The detailed sections remain the source of truth.

| Plan | Status | Detail |
| --- | --- | --- |
| Whole-system build milestones A–H | Done; live DB/group E2E pending | Whole-System Build Plan & Milestones |
| Runtime QA for migrations `003`–`007` and the two-account group checklist | Done for the core flow: Postgres 17 migrations `001`–`013`, group quiz integration test, and a two-account browser smoke; remote CI run remains | Improvement Plan, item 1 |
| Group quiz history & replay | Implemented; live QA pending | Group quiz history & replay |
| Team quiz mode | Implemented; live QA pending | Idea 3 — More quiz modes, including teams |
| Sudden-death quiz mode | Planned | Idea 3 / roadmap P3 |
| Mixed deck + custom quizzes and shared/host question bank | Implemented | Idea 2 — Host-authored questions and question reuse |
| SSE/WebSockets or reduced polling | Implemented (reduced polling); SSE deferred | Idea 4 — Better live feel |
| Email/push notifications | Planned (browser notifications implemented) | Roadmap P6 |
| More achievement/streak/challenge rules | Planned | Roadmap P7 |
| Post-quiz review + “Study what I missed” | Implemented; live QA pending | Idea 1 |
| Host-authored questions and question reuse | Implemented; live QA pending | Idea 2 |
| More quiz modes, including teams | Implemented (teams); sudden death planned | Idea 3 |
| Better live feel: ready state, presence, lighter updates | Implemented; SSE deferred | Idea 4 |
| Social and engagement features | Implemented; more rules planned | Idea 5 |
| Host results dashboard | Implemented; live QA pending | Idea 6 |
| Admin accounts and roles | Implemented; account created | Admin Accounts and Roles |
| Admin account deletion/cleanup | Implemented in UI with self/last-admin guards | Admin Accounts and Roles |
| Account-backed Cram history and server sync | Planned | Remaining platform work below |
| Offline-first review queue & background sync (PWA + IndexedDB) | Backlog | Small Improvements / Backlog |
| Daily study goals and scheduled review reminders | Backlog | Small Improvements / Backlog |
| Markdown/code-block flashcards | Backlog | Small Improvements / Backlog |
| Deck sharing / public read-only deck links | Backlog | Small Improvements / Backlog |
| Dark mode theme toggle | Implemented (system/default, manual toggle, persists) | `ThemeProvider` + CSS variables; command palette action |

### Recommended next plans

These are the operational and next-step plans, in priority order:

1. **Account policy / registration control** — Implemented via `REGISTRATION_MODE=open` (default) or `closed`. Production is open; set `closed` only when you want to restrict new email registrations. Invite codes and admin-created account flows remain future options.
2. **Runtime/integration QA for group and quiz flows** — Real Postgres 17 migrations `001`–`013`, a database-gated group quiz integration test, and a local two-account browser smoke now pass: signup, create deck/group, join, ready/start, five answers, finish, results, and missed-card copy. Remaining: a remote CI run. This covers the tested SQL/transactions and the core lobby/active/results UI, not every mode/presence path.
3. **Operational basics** — Database backups and a restore test, error monitoring/health alerts, auth rate limiting, and security headers/CSP. Verify recovery from a bad deploy or migration.
4. **Performance** — Split the 602 kB main chunk (vendor/route chunks or manual chunking) and re-run the build/lazy-chunk check. Do this after the beta flow is stable.
5. **Account-backed Cram/Feynman sync** — Move recent plans, past sessions, and Feynman notes from device-local storage into authenticated per-user storage with migration/import and merge/conflict behavior; keep local storage as an offline fallback.

### Master plan index

| Plan area | Status | Detail |
| --- | --- | --- |
| Whole-system build milestones A–H | Done; live DB/group E2E pending | Whole-System Build Plan & Milestones |
| Runtime QA for migrations `003`–`007` and the two-account group checklist | Done for the core flow: Postgres 17 migrations `001`–`013`, group quiz integration test, and a two-account browser smoke; remote CI run remains | Improvement Plan, item 1 |
| Post-quiz review + “Study what I missed” | Implemented; live QA pending | Idea 1 |
| Host-authored questions and question reuse | Implemented; live QA pending | Idea 2 |
| More quiz modes, including teams | Implemented (teams/reveal delay); sudden death planned | Idea 3 |
| Better live feel: ready state, presence, lighter updates | Implemented; SSE deferred | Idea 4 |
| Social and engagement features | Implemented; email/push planned | Idea 5 |
| Host results dashboard | Implemented; live QA pending | Idea 6 |
| Group quiz history & replay | Implemented; live QA pending | Group quiz history & replay |
| Team quiz mode | Implemented; live QA pending | Idea 3 |
| Sudden-death quiz mode | Planned | Idea 3 / roadmap P3 |
| Mixed deck + custom quizzes and shared/host question bank | Implemented | Idea 2 / Idea 4 |
| SSE/WebSockets or reduced polling | Implemented (reduced polling); SSE deferred | Idea 4 / roadmap P5 |
| Email/push notifications | Planned (browser notifications implemented) | Roadmap P6 |
| More achievement/streak/challenge rules | Planned | Roadmap P7 |
| Admin accounts and roles | Implemented; account created | Admin Accounts and Roles |
| Admin account deletion/cleanup | Implemented in UI with self/last-admin guards | Admin Accounts and Roles |
| Account-backed Cram history and server sync | Planned | Remaining platform work below |
| Offline-first review queue & background sync (PWA + IndexedDB) | Backlog | Small Improvements / Backlog |
| Daily study goals and scheduled review reminders | Backlog | Small Improvements / Backlog |
| Markdown/code-block flashcards | Backlog | Small Improvements / Backlog |
| Deck sharing / public read-only deck links | Backlog | Small Improvements / Backlog |
| Dark mode theme toggle | Implemented (system/default, manual toggle, persists) | `ThemeProvider` + CSS variables; command palette action |
| Account policy / registration control | Implemented (`open` default; `closed` via env) | Registration policy |
| Backups/restore, error monitoring, rate limiting, CSP/headers | Planned | Recommended next plans |
| Bundle splitting / vendor chunks | Backlog | Recommended next plans |

### Completed platform work

- **Registration policy:** added `REGISTRATION_MODE=open|closed`, a public `/api/auth/registration-policy` endpoint, a server-side registration guard, auth-page toggle/hidden CTA, and a Google OAuth new-account guard. The default is `open`; set `closed` when you want to restrict new email registrations.
- **Contribution graph:** the Stats page renders a 53-week GitHub-style graph from a selected year's 365/366 days of reviews and focused Pomodoro time. It includes month/weekday labels, an active-day count, hover/focus/click day details, a short explanation of how contributions are counted, and a year selector populated from the user's review/session history plus the current year.
- **Admin accounts and roles:** added `users.role`, database-backed role checks, admin-only APIs, a protected `/admin` page, role promotion/demotion with last-admin protection, and an `npm run admin:create` bootstrap script. Admins can delete non-admin accounts from `/admin`; self-delete and last-admin deletion are blocked. The account `iancabral977@gmail.com` exists as admin. All non-admin accounts were deleted in a one-off cleanup, leaving only the admin account.

### Remaining platform work

- **Account-backed Cram history:** move recent plans and past sessions off device-local storage into authenticated, per-user storage with a schema/API for Cram plans and session results, migration/import from the existing JSON bundle, and merge/conflict behavior. Keep local history as a fallback or offline cache until live database QA passes.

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
│           ├── cram/cram.ts               # Deterministic exam-cram planner + tests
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
    │   │   │       ├── 003_groups_quizzes.sql
    │   │   │       ├── 004_quiz_templates.sql
    │   │   │       ├── 005_quiz_modes.sql
    │   │   │       ├── 006_ready_presence.sql
    │   │   │       ├── 007_notifications.sql
    │   │   │       ├── 008_reveal_delay.sql
    │   │   │       ├── 009_group_question_bank.sql
    │   │   │       ├── 010_quiz_teams.sql
    │   │   │       ├── 011_enable_rls_quiz_teams.sql
    │   │   │       ├── 012_user_roles.sql
    │   │   │       └── 013_fix_quiz_teams_membership.sql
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
            └── features/                 # auth, decks, groups, review, cram, pomodoro, stats
```

---

## Database Schema

Defined in [`apps/api/src/db/migrations/001_initial_schema.sql`](apps/api/src/db/migrations/001_initial_schema.sql) and extended by
[`003_groups_quizzes.sql`](apps/api/src/db/migrations/003_groups_quizzes.sql) and
[`004_quiz_templates.sql`](apps/api/src/db/migrations/004_quiz_templates.sql) and
[`005_quiz_modes.sql`](apps/api/src/db/migrations/005_quiz_modes.sql):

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
| `quiz_questions` | Question prompts, four shuffled options, correct option, card snapshot, `source_type` (`card`/`custom`), per-question `opens_at` | unique `(quiz_session_id, question_index)` |
| `quiz_answers` | One answer per user/question: choice, correctness, response time, points | unique `(question_id, user_id)`; `idx_quiz_answers_user` |
| `quiz_templates` | Per-user reusable quiz snapshots (JSONB questions) | `idx_quiz_templates_creator` |
| `quiz_ready_states` | Per-user lobby readiness (JSONB-free) | `PK (quiz_id,user_id)`, `idx_quiz_ready_states_quiz` |
| `notifications` | Per-user in-app notifications (quiz starts, joins) | `idx_notifications_user_recent`, `idx_notifications_user_unread` |

---

## REST API Overview

| Method | Endpoint | Description |
| --- | --- | --- |
| `GET` | `/api/health` | Service health check |
| `GET` | `/api/auth/csrf` | Issue/read a double-submit CSRF cookie and token |
| `GET` | `/api/auth/registration-policy` | Public registration mode (`open`/`closed`) without revealing secrets |
| `POST` | `/api/auth/register` | Create account & set `HttpOnly` JWT cookie + CSRF cookie |
| `POST` | `/api/auth/login` | Authenticate & set `HttpOnly` JWT cookie + CSRF cookie |
| `POST` | `/api/auth/logout` | Clear auth and CSRF cookies |
| `GET` | `/api/auth/me` | Return current authenticated user |
| `GET` / `POST` | `/api/decks` | List decks (with new/learning/due counts) / Create deck |
| `GET` / `PATCH` / `DELETE` | `/api/decks/:id` | Get, update, or delete deck |
| `GET` / `POST` | `/api/cards` | Filter cards (`?deckId=&tag=&q=`) / Create card |
| `POST` | `/api/cards/import` | Transactional bulk card import |
| `POST` | `/api/decks/:id/documents` | Upload a PDF/DOC/DOCX/PPT/PPTX, extract text, summarize PDFs over ~12k chars (LLM or extractive fallback), and generate cards (multipart field `file`, form fields `cardCount` and `language`) |
| `PATCH` / `DELETE` | `/api/cards/:id` | Update or delete card |
| `GET` / `POST` | `/api/sessions` | List recent / log completed Pomodoro session |
| `GET` / `POST` | `/api/reviews/queue`, `/api/reviews` | *(Milestone D)* Fetch due queue / record SM-2 review |
| `GET` / `POST` | `/api/groups` | List my groups / create a group (returns invite code) |
| `POST` | `/api/groups/join` | Join a group with an invite code |
| `GET` / `DELETE` | `/api/groups/:id` | Group detail + members / leave, including `you`, weekly/all-time leaderboards (ownership transfers if the host leaves) |
| `GET` / `POST` | `/api/groups/:id/quizzes` | List quizzes (with participant count/top score) / create a deck or custom quiz with quiz settings (lobby) |
| `GET` | `/api/groups/:id/quizzes/:quizId` | Quiz state: current question, my answer, results, leaderboard |
| `GET` | `/api/groups/:id/quizzes/:quizId/results` | Finished-quiz per-question/per-player results (group members) |
| `POST` | `/api/groups/:id/quizzes/:quizId/replay` | Create a lobby replay of a finished quiz (host only) |
| `POST` | `/api/groups/:id/quizzes/:quizId/template` | Save a quiz snapshot as a template |
| `GET` | `/api/groups/:id/templates` | List my templates |
| `POST` | `/api/groups/:id/templates/:templateId/use` | Create a lobby quiz from a template |
| `POST` | `/api/groups/:id/quizzes/:quizId/ready` | Mark ready in a lobby (toggle with `DELETE`) |
| `POST` | `/api/groups/:id/quizzes/:quizId/start` | Host starts when all members are ready |
| `POST` | `/api/groups/:id/quizzes/:quizId/answer` | Submit one answer to the current question |
| `POST` | `/api/groups/:id/quizzes/:quizId/next` | Host advances (or finishes on the last question) |
| `POST` | `/api/groups/:id/quizzes/:quizId/finish` | Host ends the quiz early |
| `GET` | `/api/notifications` | List my notifications and unread count |
| `POST` | `/api/notifications/read-all` | Mark all notifications read |
| `POST` | `/api/notifications/:id/read` | Mark one notification read |
| `GET` | `/api/stats/overview` | Aggregated analytics, streaks, heatmap & forecast |
| `GET` | `/api/stats/contributions?year=YYYY` | Year-specific contribution graph, available years, and a 365/366-day heatmap |

`GET /api/reviews/queue` returns up to 200 due cards, soonest due first, plus `dueCount` — the total matching the optional `deckId` filter before the page limit. `POST /api/reviews` runs in one transaction: it locks the card row, applies the SM-2 update, and appends the `reviews` audit row together, so a failure leaves neither a partial card update nor a partial log.

`GET /api/stats/overview` returns totals (cards due/new/learning, review accuracy and rating counts, focus minutes), current/longest streaks, a 14-day daily series, a 365-day heatmap, and a 7-day due forecast. Dates are UTC calendar days; a streak counts days with at least one focus session and stays alive if today has not happened yet.

`GET /api/stats/contributions?year=YYYY` returns one UTC year's heatmap (365 days, or 366 in a leap year), the available years for the user, and the requested year. If `year` is omitted or invalid, the current UTC year is used. The available-years list includes every year with reviews or focus sessions plus the current year.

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
- Docker Compose (optional, for a local PostgreSQL 17 service)

### Local PostgreSQL (optional)

From the repo root:

```bash
docker compose up -d
docker compose exec postgres createdb -U postgres study_planner_test
```

Then point `apps/api/.env` at `postgresql://postgres:postgres@localhost:5432/study_planner`
(or use the Supabase Session Pooler URI). The compose file uses a local
`postgres` password for development only; change it before sharing the environment.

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
| `REGISTRATION_MODE` | `apps/api/.env` | `open` (default) allows new accounts; `closed` allows sign-in/admin accounts only |
| `VITE_API_URL` | `apps/web/.env` | Optional in dev (uses Vite proxy); set to deployed API URL in production |

### Registration policy

Set `REGISTRATION_MODE=open` (the default) to allow new email accounts, or `closed` to restrict registration to sign-in and admin-created accounts. The policy is read by the API at request time and by the auth page through `GET /api/auth/registration-policy`.

- `open` (default): `POST /api/auth/register` creates accounts and the auth page shows **Create an account**.
- `closed`: `POST /api/auth/register` returns `403 REGISTRATION_CLOSED`; the auth page hides **Create an account** and shows **Registration is closed.** Existing users can still sign in, and Google sign-in can link existing accounts but cannot create new ones while closed.
- Change the value in the API environment (`apps/api/.env` locally, or the Vercel API service settings in production), restart/redeploy, and confirm `/api/auth/registration-policy` shows the new mode.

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
# With a migrated local test database:
INTEGRATION_TEST_DB=1 DATABASE_URL='postgresql://postgres:postgres@localhost:5432/study_planner_test' npm test
```
The default suite is **120 passed / 2 skipped**: the migration/RLS and group-quiz integration tests skip unless `INTEGRATION_TEST_DB=1` and `DATABASE_URL` points at a real database. With the flag, the suite is **122 passed**. CI uses Postgres 17 and the opt-in flag.

---

## Deployment Plan

2. **Vercel (web + serverless API)**: Import the repository with **Root Directory = repo root**, Framework Preset **Other**, Build Command `npm run build`, and Output Directory `apps/web/dist`. Add `DATABASE_URL`, `JWT_SECRET`, `NODE_ENV=production`, and `REGISTRATION_MODE=open` (default; set `closed` only to restrict new email registrations) plus optional `CORS_ORIGIN`. The committed `vercel.json` routes `/api/*` to the `api` service (`apps/api`, entrypoint `src/index.ts`); do **not** set `VITE_API_URL` for this setup. Vercel does not run migrations, so run them against Supabase before first use.
3. **Check the deploy**: `/api/health` → 200, `/api/health/db` → 200, sign up, create a group and a quiz, and confirm the live room/leaderboard. A 503 from `/api/health/db` means the DB URI or Supabase connection is wrong; a missing `users` table means the migration did not run.

See [DEPLOYMENT.md](DEPLOYMENT.md) for the full guide, including Supabase pooler setup, environment variables, cookie/CORS notes, post-deploy smoke tests, and troubleshooting. The separate Render/Railway API + Vercel frontend option is still documented there for a split deployment; that setup requires `VITE_API_URL` and CORS.

## Documentation

- [Deployment guide](DEPLOYMENT.md)
- [Verification notes](docs/VERIFICATION.md)
- [Group study & quiz design](docs/GROUP_STUDY.md)
- [Interview talking points](docs/INTERVIEW.md)

---

## Planned Feature Plans

Group study and quiz battles are implemented. Ideas 1–6 are implemented.

### Roadmap at a glance

| Priority | Plan | Status | Notes |
| --- | --- | --- | --- |
| P0 | Runtime QA for migrations `003`–`007` and the two-account group checklist | Done for the core flow: Postgres 17 migrations `001`–`013`, group quiz integration test, and a two-account browser smoke; remote CI run remains | The smoke covered signup, deck/group creation, join, ready/start, five answers, finish, results, and missed-card copy; other modes remain manual |
| P1 | Group quiz history & replay | Implemented (UI/API); live QA pending | Reuses existing quiz list/results; filter by status and show finished-quiz summary/host actions |
| P2 | Team quiz mode | Implemented (settings/UI/results); live QA pending | Team size 2–4, persisted teams, team leaderboards, and team results |
| P3 | Sudden-death and reveal-delay modes | Implemented (reveal delay); sudden death planned | Reveal delay uses `quiz_answers.created_at`; sudden death remains |
| P4 | Mixed deck + custom quizzes and a shared/host question bank | Implemented (API/UI) | Custom + deck mixing and a host-owned group bank with bank-only quizzes |
| P5 | SSE/WebSockets or reduced polling | Implemented (reduced polling); SSE deferred | Polling stops when the tab is hidden; 2s/3s active/lobby cadence |
| P6 | Email/push notifications | Implemented (browser notifications); email/push server planned | Desktop alerts for new unread notifications when permission is granted and the tab is visible |
| P7 | Achievements, streaks, or weekly challenges | Implemented (weekly challenge, streaks, quiz achievements); more achievement rules planned | Weekly/all-time leader card, badges, week streaks, and perfect/winner/cleanup quiz badges |
| P8 | Dark mode, offline-first review, goals/reminders, markdown flashcards, deck sharing | Backlog | Unrelated/small improvements |

Recommended order: finish P0 first, then P6–P7 as the next feature batch.

## Improvement Plan

This is the working improvement plan, ordered by leverage rather than novelty.

1. **Close the runtime/integration gap first** (mostly done for the core quiz flow)
   - Real Postgres 17 migrations `001`–`013` are applied to a dedicated `study_planner_test` database.
   - Automated: create/join group → create deck/quiz → ready → start → answer → next → finish → results → add missed → review → session. The test uses bearer tokens, a two-member team, and truncates the test database before each run.
   - Completed: a local two-account browser smoke passed on the test database — signup, deck/group creation, invite join, ready/start, five answers, finish, results, and missed-card copy. Remaining: a remote CI run. The GitHub Actions job starts Postgres 17, sets `INTEGRATION_TEST_DB=1`, and runs the full suite with the database-gated tests enabled.
   - Why: unit tests and mocked API can miss SQL, RLS, transaction, and permission bugs.

2. **Make replay and “Create again” exact**
   - Replay copies saved questions, but source metadata is not consistently stored; mixed sessions and derived team snapshots can lose intent.
   - Persist a quiz-source snapshot (deck IDs, custom questions, bank IDs, settings, team mode/size) on creation and use it for replay/create-again.
   - Add a migration plus tests and fix any lossy replay path.

3. **Enforce quiz rules server-side**
   - Validate team size/composition, answer timing, reveal-delay cutoffs, and host-only actions on the server.
   - Team mode should not rely only on client-derived teams; persist or validate the authoritative composition.
   - Why: fairness, cheating resistance, and consistent results.

4. **Polish the live room for mobile and accessibility**
   - Sticky timer/reveal countdown, large touch targets, keyboard shortcuts, screen-reader announcements for answer/reveal/leaderboard changes, reduced-motion support, and clear connection/offline states.
   - High visibility because group study often happens on phones.

5. **Strengthen the learning loop**
   - “Study what I missed” exists; add due-review counts, daily goals/reminders, weak-topic summaries, and printable/offline review.
   - Keep it tied to real quiz data rather than another generic streak feature.

6. **Performance and reliability basics**
   - Add targeted indexes, paginate history/templates, back off polling, code-split heavy routes, and benchmark with seeded data.
   - Add rate limiting, authorization tests, error monitoring, backups/restore, and migration rollback checks.

7. **Choose the next feature batch after P0**
   - Recommended next: mobile/accessibility polish after P0; team results and team scoring are now included in the results dashboard.
      - Keep sudden death, email/push infrastructure, and broader achievement rules as follow-ups.

### Idea 1 — Post-quiz review + “Study what I missed”

**Status:** Implemented (backend + review UI); live two-account database QA
pending. No migration is needed.

**Goal:** After a quiz finishes, every member gets a full review and can add
their own missed cards to a personal study deck, then review them in the existing
`/review` flow.

**Recommended scope / assumptions**

- “Missed” = answered incorrectly or did not answer.
- Each user gets a personal **“Quiz Misses”** deck, created on first use. Not a
  shared group deck.
- Missed cards are copied with fresh SM-2 state (`interval 0`, ease `2.5`,
  repetitions `0`, due now) so they appear immediately in the normal review queue.
- Duplicates are prevented within that deck by comparing trimmed/lowercased
  `front` + `back`. Adding twice the second time adds nothing.
- If the source card was deleted after the quiz (`card_id` is null), the review
  still shows the question text, but the card is skipped and reported.
- No new tables or migration for v1; reuse `quiz_questions.card_id`,
  `quiz_answers`, `decks`, and `cards`.

**User flow**

1. Host finishes the quiz; everyone sees the final leaderboard.
2. A **Review quiz** section lists every question: prompt, your answer or
   “No answer,” the correct answer, whether you were correct, and your points.
   An “Everyone’s answers” subsection is collapsible.
3. A button, **“Add my missed cards to Quiz Misses”**, appears only when you have
   misses.
4. On success, show added/skipped counts and an **Open review** action to
   `/review`.
5. With no misses, show “No missed cards” and hide/disable the action. If all
   misses were already added, show “Already added” rather than duplicating.

**Backend changes**

1. Extend `GET /api/groups/:groupId/quizzes/:quizId` so a **finished** quiz
   includes a `review` payload: each question’s prompt/options/correct answer,
   your answer, and all participants’ answers, plus your missed question/card
   IDs. Return `review: null` for lobby/active so correct answers stay hidden
   before the finish.
2. Add `POST /api/groups/:groupId/quizzes/:quizId/review/add-missed`:
   - requires auth, group membership, and `status = 'finished'`;
   - selects the current user’s missed questions;
   - gets distinct non-null `card_id`s;
   - gets or creates the user’s “Quiz Misses” deck;
   - in one transaction, loads existing cards in that deck, inserts only new
     missed cards with fresh SM-2 fields, and returns
     `{ added, alreadyHave, skippedUnavailable }`;
   - is idempotent under repeated clicks/tabs.
3. Keep authorization strict: only group members can read review/add; only the
   current user’s own misses are added.

**Frontend changes**

1. Extract a `QuizReview` component from `QuizRoom`’s finished state so the room
   stays readable.
2. Show the review list, per-question result, and collapsible participants’
   answers.
3. Add the add-missed button with pending/success/error states.
4. After adding, refetch quiz state so the button changes to “Already added” or
   “Open review.”
5. Use a polite live region for the add result; keep “Play again” and
   “Back to group” working.

**Verification**

- `typecheck`, `build`, and existing tests; add a unit test if any helper is
  extracted (dedupe/normalization).
- No migration needed, so the Supabase schema stays unchanged.
- Manual two-account test:
  1. One player gets one question wrong; the other gets it right.
  2. Finish; confirm the wrong question is highlighted with the correct answer
     and both players’ choices.
  3. Add missed cards; confirm “Quiz Misses” exists and `/review` contains the
     card.
  4. Rate the copied card and confirm SM-2 updates.
  5. Add missed again; confirm 0 added / no duplicate.
  6. Confirm an active quiz does not show correct answers or the add action.
  7. Optional: delete a source card before finishing; confirm the review shows
     the question but skips the copy.

**Edge cases / notes**

- Copied cards duplicate the source card in the user’s library; acceptable for
  missed-card review in v1.
- Fresh SM-2 loses the original card’s scheduling history; copying history is a
  possible v2.
- A quiz can have up to 20 questions, so the review payload stays small.
- If the source card is deleted, `card_id` becomes null; handle gracefully.

**Implementation order**

1. Backend review payload + idempotent add-missed endpoint — implemented in
   `apps/api/src/routes/groups.ts`.
2. Build/typecheck/test the API path — pass; new route returns 401 without auth.
3. Quiz review UI + add button — implemented in `QuizRoom.tsx` /
   `QuizReview.tsx`; refresh refetches state and switches to “Open review.”
4. API-level integration — the group quiz test now covers the finished-quiz review and add-missed path; the two-account browser UI check remains.
5. Update verification docs, commit.

### Idea 2 — Host-authored questions and question reuse

**Status:** Implemented (backend + UI); migrations `004_quiz_templates.sql`
and `009_group_question_bank.sql` are required. Live two-account QA is
pending; the core group quiz test does not cover templates or the bank.

**Goal:** Let a host write custom quiz questions and reuse a good quiz as a
template/question bank, instead of relying only on cards.

**Scope**

- Add a quiz builder step: add/edit/delete a question with prompt, four options,
  correct option, and optional explanation.
- Allow custom questions alongside card-generated questions.
- Save a quiz as a reusable template and load it into a new group quiz.
- Later: a group/host question bank.

**Implemented scope**

- v1 supports a deck, custom questions, a mix of both, or a bank-only quiz.
  Mixed quizzes place custom questions first, then deck cards.
- The builder validates a non-empty prompt, four non-empty unique options, and
  a valid correct option before calling the API.
- Templates are per-user snapshots. Card questions re-link to the source card
  when it still exists; otherwise the snapshot is stored as a custom question.
- Saving a finished quiz stores its current questions; using a template creates
  a new lobby quiz and re-links available card sources.
- The group question bank is host-only for writes, readable by members, and can
  create a bank-only quiz from the 20 most recent items.

**Notes**

- This needs a schema change (e.g. custom question fields or a template table)
  and a quiz-creation refactor, unlike Idea 1. Migration `004` adds
  `quiz_questions.source_type` and the `quiz_templates` table.
- Validation enforces four unique options and one correct option; a live preview
  before creation is still a nice-to-have.
- Explanations, mixed deck/custom quizzes, and a shared group question bank are
  no longer deferred: mixed quizzes and the bank are implemented.

**Verification**

- `typecheck`, `build`, and 122 tests pass with the database-gated suite
  (120 without); the new schema tests cover
  custom-only input, duplicate options, mixed deck+custom rejection without a
  total count, mixed acceptance with a count, bank-only and bank+deck rejection,
  bank-question input, and deck+custom settings.
- The built API returns 401 for custom-quiz creation, template save/list/use
  without a session.
- Migration `004_quiz_templates.sql` adds `source_type` and `quiz_templates`.
- Live two-account/custom/template QA is still pending; the core group quiz
  integration test does not cover templates or the question bank.

### Idea 3 — More quiz modes, including teams

**Status:** Implemented (backend + UI); migrations `005_quiz_modes.sql` and
`008_reveal_delay.sql` are required. API-level team/start coverage is in the
integration test; browser reveal/settings QA remains.

**Goal:** Add host-configurable quiz modes: per-question timer, shuffle
questions/options, hide the leaderboard until the end, sudden death, and team
mode.

**Scope**

- Solo modes first: optional timer, shuffle, reveal delay, sudden-death final.
- Team mode: split members into teams, combine scores, show a team leaderboard.
- Settings live in the lobby; host can change before start (and possibly during
  a quiz with clear rules).

**Implemented scope**

- v1 implements the solo modes: a 30–300 second per-question timer, shuffling
  questions and options at creation, and a leaderboard hidden until the quiz
  finishes. Settings are chosen when the lobby is created and reused by
  “Play again”.
- The timer is enforced server-side: answers after the deadline return
  `409 QUIZ_TIME_UP`; scoring still starts from the server-side `opens_at`.
- Shuffle options re-maps the correct option; shuffle questions re-indexes the
  saved questions.
- The quiz API returns effective settings and a `timerEndsAt` for the active
  question; the UI shows a live countdown and disables options at zero.
- Templates store and restore quiz settings.
- Team mode v1: settings include `teamsEnabled` and `teamSize` (2–4). The lobby
  form exposes them; the room derives teams from the current member order and
  sums individual scores into team totals. Active/final sidebars and the final
  leaderboard switch to a **Team leaderboard** when team mode is on.
- Reveal delay: settings accept 0–60 seconds. The API records the last answer's
  `created_at`, returns a `revealAt` timestamp when the question is fully
  answered, and the UI hides the correct answer/round results until that time,
  showing a live countdown.
- Mixed quizzes place custom questions first, then deck cards, with a total
  question count; mixed sessions do not store the deck ID, so recreate them
  from their parts instead of using “Create again”.
- Shared/host question banks are still planned; templates remain personal.

**Notes**

- Team mode is v1 and is derived from the current member order; it is not a
  persisted team snapshot. Joining/leaving during a quiz can change team
  composition. A dedicated team table/snapshot is a follow-up.
- Timer needs server-side deadlines and a clear “time up” behavior; clients must
  not be trusted for scoring.
- Settings are fixed at creation/Play again in v1; changing them mid-quiz is a
  follow-up. Polling/SSE assumptions still apply.

**Verification**

- `typecheck`, `build`, and 122 tests pass with the database-gated suite
  (120 without); the new tests cover settings
  defaults/null timers, the 600-second clamp, settings with custom quizzes,
  mixed deck+custom input, and team splitting/scoring.
- Migration `005_quiz_modes.sql` adds `quiz_sessions.settings` and
  `quiz_templates.settings`; team settings live in that JSONB, so no new
  migration is required.
- Migration `008_reveal_delay.sql` adds `quiz_answers.created_at` and an index
  for reveal timing.
- The Postgres integration test now starts a two-member team quiz and checks
  the persisted team rows and team results. Browser reveal/settings QA remains.

### Idea 4 — Better live feel: ready state, presence, and lighter updates

**Status:** Implemented (backend + UI); migration `006_ready_presence.sql` is
required. API-level ready/start coverage is in the integration test; browser
presence/UI QA remains.

**Goal:** Make the live room feel faster and more coordinated: ready-up,
presence, and updates closer to real-time.

**Scope**

- “I’m ready” button; host can start when everyone is ready (or with a minimum
  count).
- Presence/last-seen in the lobby/room.
- Replace 2-second polling with SSE where practical, or reduce polling to ~1s.
- Keep polling as a fallback for reconnects/Vercel constraints.

**Implemented scope**

- Any member can mark ready or cancel in the lobby; the lobby polls every 3
  seconds so readiness changes appear without an SSE connection. Active quizzes
  keep the existing 2-second poll.
- The host can start only after every member (including the host) is ready;
  otherwise the Start button reports how many members are still waiting.
- `group_members.last_seen_at` is updated on group loads and ready actions; the
  lobby and group member lists show “Online” within 90 seconds or a last-seen
  age.
- SSE/WebSockets remain deferred; polling is the Vercel-safe fallback.

**Notes**

- SSE/WebSockets are not practical for the current Vercel serverless setup;
  polling remains the fallback and the next optimization.
- Ready requires every current member, including the host; there is no minimum
  count in v1.
- Ready rows are deleted when a quiz or user is deleted, and stale rows are
  ignored by membership queries when a member leaves; eager cleanup on leave is
  a follow-up.

**Verification**

- `typecheck`, `build`, and 122 tests pass with the database-gated suite
  (120 without).
- Migration `006_ready_presence.sql` adds `quiz_ready_states` and
  `group_members.last_seen_at`.
- The Postgres integration test marks both members ready and starts a quiz.
  Browser presence/UI QA remains.

### Idea 5 — Social and engagement features

**Status:** Implemented (backend + UI); migration `007_notifications.sql` is
required. API-level leaderboard coverage is in the integration test; browser
notification/share QA remains.

**Goal:** Make groups easier to invite and more likely to come back.

**Scope**

- Invite links with the code prefilled (and copy-link button).
- In-app notifications when a quiz starts or a group invites you.
- Weekly group leaderboard / simple achievements or streaks.
- Optional shareable results summary.

**Implemented scope**

- The group page has **Copy** for the code and **Copy link** for a
  `/groups?invite=CODE` URL; opening that URL prefills the join form.
- A notifications bell in the app shell polls every 30 seconds. Starting a quiz
  notifies other group members, and joining a group notifies existing members.
  Users can mark notifications read or mark all read.
- The group page shows a **Leaderboard** with a **This week** / **All time**
  toggle: points from finished quizzes in the last 7 days, and all-time points
  from every finished quiz, with completed-quiz counts.
- Finished quizzes have a **Share results** button that copies a one-line
  summary (leader, score, player count).

**Notes**

- Notifications are in-app only; email/push is a follow-up. Notifications cascade
  with user/group deletion.
- Weekly points are the sum of individual answer points; there is no team scoring.
- The share summary is clipboard text, not a hosted URL or image.
- Polling remains the Vercel-safe update strategy.

**Verification**

- `typecheck`, `build`, and 122 tests pass with the database-gated suite
  (120 without).
- Migration `007_notifications.sql` adds the `notifications` table and unread index.
- The Postgres integration test finishes a quiz and checks the group leaderboard
  points. Browser invite/notification/share QA remains.

### Idea 6 — Host results dashboard

**Status:** Implemented (backend + UI); no new migration required.
API-level results coverage is in the integration test; export/UI QA remains.

**Goal:** Give the host (and ideally everyone) insight into how the quiz went.

**Scope**

- Per-question statistics: answer distribution, percent correct, average response
  time, most-missed option.
- Common wrong answers and a per-player breakdown.
- CSV/JSON export of results.

**Implemented scope**

- Added a group-member-only `GET /api/groups/:id/quizzes/:quizId/results`
  endpoint, available only after the quiz finishes. It reuses
  `quiz_questions`/`quiz_answers` and returns per-question counts, option
  distribution, percent correct, average response time, and most-missed option,
  plus a per-player points/correctness/timing breakdown.
- The host sees a **Results dashboard** on the finished quiz screen with both
  tables and **Questions CSV**, **Players CSV**, and **JSON** download buttons.
- Shared aggregation logic is unit-tested, including unanswered questions.

**Notes**

- The results API is group-member-only; the dashboard UI is host-only.
- Export is client-side download, not a public URL; no new migration is needed.
- Per-question timing is response time, not time spent on the question.

**Verification**

- `typecheck`, `build`, and 122 tests pass with the database-gated suite
  (120 without); the new shared tests cover question
  aggregation and unanswered questions.
- The Postgres integration test starts a team quiz and checks the results payload.
  CSV/JSON export and the browser dashboard remain.

### Group quiz history & replay

**Status:** Implemented (backend + UI); no new migration required.
Live two-account history QA pending.

**Goal:** Let everyone review past group quizzes and let the host reopen the
results dashboard for a finished quiz.

**Scope**

- Add a “Recent finished quizzes” section (or a finished/all filter) to the group
  page, showing title, host, finished date, player count, and top score.
- Host sees “View results” and can open the finished quiz and its results
  dashboard; non-hosts see the summary and may open the review/leaderboard.
- Optional “Use as template” from history, reusing the existing template flow.
- No live replay; history is read-only.

**Implemented scope**

- `GET /api/groups/:id/quizzes` now returns `participantCount` and `topScore` for
  each quiz using aggregate subqueries over `quiz_answers`.
- The group page has an **All / Lobby / Live / Finished** filter. Finished quizzes
  show player count, top score, and finish date.
- The host sees a **View results** action on finished quizzes; non-hosts see
  **Open quiz** for the review/leaderboard. The results dashboard remains
  host-only.
- **Create again** (host-only, finished quizzes) copies the questions and
  settings into a new lobby titled “{quiz} (again)” and opens it.
- Template use from history is deferred; the existing template flow still works
  from a finished quiz.

**Implementation notes**

- Reuses the existing quiz list and results endpoints; no new table.
- The aggregate subqueries run per quiz in the list response; add an index on
  `(group_id, status, finished_at)` only if list latency becomes a problem.
- No new migration is required.

**Verification**

- `typecheck`, `build`, and 122 tests pass with the database-gated suite
  (120 without).
- Manual QA: create/finish two quizzes, filter to **Finished**, confirm player
  count/top score/date, host sees **View results** and **Create again**, and
  **Create again** opens a lobby with the same questions/settings. Non-hosts
  cannot create a replay, and replaying a non-finished quiz returns 409.
- The Postgres integration test covers the results payload for a finished team
  quiz; history filtering and replay UI remain manual.

---

## Small Improvements / Backlog

- Dark mode theme toggle with persisted system preference
- Offline-first review queue & background sync (PWA + IndexedDB)
- Daily study goals and scheduled review reminders
- Markdown & code-block syntax highlighting on flashcards
- Deck sharing / public read-only deck links
