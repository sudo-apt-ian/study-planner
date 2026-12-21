# Deployment Guide

Study Planner is a three-part deployment:

| Piece | Host | Notes |
| --- | --- | --- |
| Web app | Vercel | Static Vite build in `apps/web` |
| API | Same Vercel project (serverless function) | Express in `apps/api/src/index.ts` (configured by `vercel.json`); a separate Render/Railway API is supported as an alternative |
| Database | Supabase (PostgreSQL) | Session Pooler connection string |

The web app calls the API with `credentials: 'include'`, so the API must allow the web origin with credentials and must be served over HTTPS in production. The auth cookie is `HttpOnly`, `Secure`, and `SameSite=None` when `NODE_ENV=production`, which supports a cross-origin web/API setup.

---

## 1. Database (Supabase)

1. Create a Supabase project and note the region.
2. Open **Project Settings → Database → Connection string / Connection pooling** and copy the **Session Pooler** URI (port `5432`). Use the session pooler for migrations and the API; it is the safer fit for a small Node `pg` pool.
3. Copy the URI into a local `.env` or your deploy secret store as `DATABASE_URL`. URL-encode special characters in the password if the URI was assembled by hand.
4. Apply migrations before the first API boot:

```bash
DATABASE_URL='<supabase-session-pooler-uri>' \
  npm run db:migrate -w @study-planner/api
```

The runner records applied files in `schema_migrations`, so it is safe to re-run. It applies `001_initial_schema.sql` (users, decks, cards, reviews, study sessions), `003_groups_quizzes.sql` (groups, memberships, quiz sessions/questions/answers), `004_quiz_templates.sql` (custom question source type and quiz templates), `005_quiz_modes.sql` (quiz/template settings), and `006_ready_presence.sql` (ready states and last-seen timestamps), and `007_notifications.sql` (notifications), and `008_reveal_delay.sql` (answer timestamps for reveal delays) and `009_group_question_bank.sql` (shared bank) and `010_quiz_teams.sql` (persisted team composition) and `012_user_roles.sql` (user roles). The stats endpoint only reads the base tables; the new group routes need migrations `003` through `011`, and role-based APIs use `012`.

5. Confirm the migration output ends with `All migrations up to date.` and that Supabase shows the tables.

> Do not commit real connection strings or `JWT_SECRET` values. Use the platform's secret/environment UI.

---

## 2. API (Render or Railway — optional split deployment)

Use the repository root as the service root so npm workspaces resolve. If your platform requires `apps/api` as the root, run the install/build from the workspace root instead or adjust the commands.

**Build command**

```bash
npm install && npm run build -w @study-planner/shared && npm run build -w @study-planner/api
```

The shared package is consumed from its built `dist` output, so it must be built before the API.

**Start command**

```bash
npm run start -w @study-planner/api
```

That runs `node dist/index.js`.

**Environment variables**

| Variable | Required | Value |
| --- | --- | --- |
| `NODE_ENV` | Yes | `production` |
| `DATABASE_URL` | Yes | Supabase Session Pooler URI |
| `JWT_SECRET` | Yes | Random value, at least 32 characters (`openssl rand -base64 48`) |
| `REGISTRATION_MODE` | No | `closed` (default) or `open` for the registration policy |
| `CORS_ORIGIN` | Yes | Exact web origin, e.g. `https://study-planner.vercel.app` (no trailing slash) |
| `PORT` | Usually no | Let the platform inject it; the API reads `process.env.PORT` and defaults to `4000` |

**Checks**

- `GET /api/health` returns `{"status":"ok",...}` once the process is listening.
- `GET /api/health/db` returns 200 only when PostgreSQL responds to `SELECT 1`; it returns 503 with the connection error otherwise. `/api/health` does not query the database, so use `/api/health/db` to distinguish “API process is up” from “database is reachable.”
- The first boot does not run migrations automatically. Run the migration step in CI or as a release command before restarting the API.

---

## 3. Web app (Vercel)

1. Import the repository and set **Root Directory** to `apps/web`.
2. Framework preset: Vite. Build command: `npm run build`. Output directory: `dist`.
3. Add the build-time environment variable:

```
VITE_API_URL=https://<api-host>/api
```

`VITE_API_URL` is inlined by Vite at build time, so changing it requires a new deployment.

4. Deploy. Open the site, register or sign in, and verify the API health indicator in the sidebar shows **API connected**.

**CORS:** set the API's `CORS_ORIGIN` to the exact Vercel domain (including the subdomain, no trailing slash). If you use a custom domain for the web app, update it there too.

**Same-origin option:** if you proxy `/api/*` through Vercel to the API (for example a `vercel.json` rewrite), set `VITE_API_URL` to `/api` and keep the API on its own host for CORS/health. A rewrite keeps browser requests same-origin, which avoids some third-party-cookie restrictions; verify login and authenticated requests after enabling it.

### Option: Vercel single project (web + serverless API)

The included `vercel.json` builds shared → API → web, outputs `apps/web/dist`, and routes `/api/*` to the `api` service (`apps/api`, entrypoint `src/index.ts`), which wraps the Express app. Use this when you want one Vercel project.

Vercel project settings:

- **Root Directory:** the repository root (where `package.json` and `vercel.json` are), **not** `apps/web`.
- **Framework Preset:** Other.
- **Build Command:** `npm run build` (or leave the value from `vercel.json`).
- **Output Directory:** `apps/web/dist`.
- **Install Command:** `npm install`.

Environment variables for Production/Preview:

- `DATABASE_URL` — Supabase Session Pooler URI.
- `JWT_SECRET` — random value, at least 32 characters.
- `REGISTRATION_MODE` — `closed` (default) or `open` to allow/deny new email registrations.
- `NODE_ENV` — `production`.
- `CORS_ORIGIN` — the Vercel domain (optional; the API also adds `VERCEL_URL`/`VERCEL_PROJECT_PRODUCTION_URL` to allowed origins).

Do **not** set `VITE_API_URL` for this setup: the web app calls `/api`, and the rewrite forwards it to the serverless function. If you set it to a separate API, use the Render/Railway option instead and keep CORS configured.

Run the schema migration against Supabase before first use (Vercel's build does not run migrations):

```bash
DATABASE_URL='<supabase-session-pooler-uri>' \
  npm run db:migrate -w @study-planner/api
```

After deploying, check:

- `https://<project>/api/health` → 200.
- `https://<project>/api/health/db` → 200 with `database: "connected"` (503 shows the database error).
- Sign in and open `/decks`, `/review`, `/pomodoro`, and `/stats`.

If the build fails in `npm run build -w @study-planner/shared`, the Vercel Root Directory is almost certainly set to `apps/web` instead of the repository root; the npm workspaces are defined at the root. Also keep the `api` service entrypoint (`apps/api/src/index.ts`) and the `vercel.json` service config committed — the `/api` rewrite depends on them; do not create a root `api/index.mjs`.

---

## 4. Post-deploy smoke test

1. `GET /api/health` on the API → 200.
2. `GET /api/health/db` on the API → 200 with `database: "connected"` (503 means the `DATABASE_URL`/Supabase connection is wrong).
3. Open the web app → **API connected** in the sidebar.
4. Register a new user (or sign in).
5. Create a deck and add two cards (or import a small CSV).
6. Open **Review**, rate the first card, and confirm the next card appears; finish the queue and see **Queue complete**.
7. Open **Pomodoro**, start/pause/reset, then open **Settings**, change focus minutes, save, and confirm the timer resets.
8. Open **Stats** and confirm summary cards and the 14-day chart render. With no data yet, the page should show zeros/empty states rather than errors.
9. Create a group, copy its invite code, join from a second browser/account, create a quiz from a deck with at least 5 cards. Enable a 30-second timer, shuffle questions/options, and hide the leaderboard; start/answer from both accounts and confirm the countdown, shuffled options, hidden leaderboard during play, late-answer rejection or host advance, and reveal/leaderboard after finish. Repeat with defaults and confirm scoring/reveal/host advance. After finishing, add missed cards, confirm “Quiz Misses” is created and `/review` contains the copied cards, then add again and confirm 0 added/no duplicate.
10. Create a custom quiz with at least two questions, start/answer it, finish it, save it as a template, use that template in the group, and confirm the new lobby has the same questions and a working start/answer flow. Miss a custom question and confirm its prompt/correct-answer card appears in “Quiz Misses.”
11. Confirm the auth cookie is `HttpOnly; Secure; SameSite=None` in the browser's application storage (production only).

---

## 5. Troubleshooting

| Symptom | Likely cause / fix |
| --- | --- |
| API health is green, all data endpoints 500 | `DATABASE_URL` wrong, DNS/SSL failure, Supabase project paused, or pooler exhausted. Test `/api/health/db`, check `DATABASE_URL`, DNS/SSL, and pooler limits, then re-run migrations. |
| `/api/health/db` returns 503 for `db.YOUR_PROJECT_REF...` | `DATABASE_URL` still contains the placeholder. Replace it with the Supabase Session Pooler URI from Project Settings → Database. |
| Using the Supabase anon/publishable key as `DATABASE_URL` | This API speaks PostgreSQL with `pg`, not Supabase REST/JS. Use the Postgres connection string, not the project API key. |
| CORS error in the browser | `CORS_ORIGIN` does not exactly match the web origin, or the request is not using credentials. Set the exact origin and keep `credentials: 'include'`. |
| Login works, then requests return 401 | Cookie is not being stored/sent: check HTTPS, `Secure`, `SameSite=None`, third-party cookie blocking, and that `VITE_API_URL` points to the API. |
| Build fails in `@study-planner/api` | The shared package was not built first, or `dist` is stale. Run the shared build before the API build. |
| Everyone is logged out after a deploy | `JWT_SECRET` changed or the API restarted with a different secret. Rotate intentionally, not accidentally. |
| Vercel shows the old API URL | `VITE_API_URL` is build-time; redeploy after changing it. |

---

## 6. Rollback and operations

- Keep the previous deployment artifact available and roll back the web/API independently if either breaks.
- Back up Supabase before destructive migrations; this project currently has one additive schema migration.
- Rotate `JWT_SECRET` only on purpose (it invalidates all sessions).
- Monitor API error logs and the `/api/health` endpoint; watch Supabase connection/pooler limits under load.