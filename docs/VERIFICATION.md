# Verification Notes

This file records how the current build was checked and what still needs
browser/CI verification.

## Automated checks (run from the repo root)

```bash
npm run typecheck
npm run build
npm test
# with a real test database:
INTEGRATION_TEST_DB=1 DATABASE_URL='postgresql://postgres@127.0.0.1:5432/study_planner_test' npm test
```

Latest result: **all pass**.

- `typecheck`: shared, API, and web TypeScript projects exit 0.
- `build`: shared → API → web production builds succeed; the web bundle builds with Vite.
- `test`: **122 tests** with `INTEGRATION_TEST_DB=1` and a migrated Postgres
  test database; **120 passed / 2 skipped** without the opt-in. The skipped
  tests are the migration/RLS and group-quiz integration tests.
  - 65 shared tests
  - 27 API tests with the database-gated suite (25 passed / 2 skipped without)
  - 30 web tests
  - 7 Cram planner tests (`packages/shared/src/cram/cram.test.ts`): priority ordering, time limits, mixed check, empty queues, the ten-minute fallback, tag filtering, and exam-time math
  - 6 Cram storage tests (`apps/web/src/features/cram/cramPlanStorage.test.ts`): valid plan parsing, tag/legacy handling, history parsing, session-result parsing, session-history parsing, and malformed-data rejection
  - 6 contribution-grid helper tests (`apps/web/src/features/stats/contributionGraph.test.ts`): level thresholds, 53-week placement, mid-month first labels, empty data, and active-day counts
  - 4 year-day helper tests (`packages/shared/src/stats/overview.test.ts`): normal/leap-year lengths, century leap rules, and invalid/out-of-range years
  - 15 SM-2 scheduler edge-case tests (`packages/shared/src/sm2/index.test.ts`)
  - 17 stats helper tests (`packages/shared/src/stats/overview.test.ts`): date ranges, year lengths, streaks, accuracy, and zero-fill behavior
  - 3 quiz scoring tests (`packages/shared/src/quiz/scoring.test.ts`): wrong answers, speed bonuses, and the 50-point floor
  - 5 create-quiz schema/settings tests (`packages/shared/src/schemas/groups.test.ts`): custom-only input, duplicate options, deck+custom rejection, settings defaults/clamping, and settings with custom quizzes
  - 2 quiz results aggregation tests (`packages/shared/src/quiz/results.test.ts`): question/player aggregation and unanswered questions
  - 2 team helper tests (`packages/shared/src/quiz/teams.test.ts`): sequential team splitting/scoring and empty/clamped cases
  - 3 API auth tests (`apps/api/src/lib/auth.test.ts`)
  - 5 document parser tests (`apps/api/src/lib/documentParser.test.ts`): PDF/DOCX/PPTX detection and text extraction, legacy `.doc`/`.ppt` rejection, and a PDF fixture
  - 2 local document-card tests (`apps/api/src/lib/localDocumentCards.test.ts`): heading/body sectioning and card-count limits
    - 2 extractive summarize-document tests (`apps/api/src/lib/summarizeDocument.test.ts`): short-text passthrough and glossary avoidance in long lessons
    - 3 web CSV parser tests (`apps/web/src/lib/csv.test.ts`)

  ## Real Postgres 17 integration

  A local PostgreSQL 17 cluster was initialized with `initdb`, and a dedicated
  `study_planner_test` database was created. The full migration chain `001`–`013`
  was applied from a freshly dropped/recreated database, then the full suite was
  run with the database-gated tests enabled:

  ```bash
  createdb study_planner_test
  DATABASE_URL='postgresql://postgres@127.0.0.1:5432/study_planner_test' \
    npm run db:migrate -w @study-planner/api
  INTEGRATION_TEST_DB=1 \
    DATABASE_URL='postgresql://postgres@127.0.0.1:5432/study_planner_test' \
    npm test
  ```

  Verified:

  - `001_initial_schema.sql` through `013_fix_quiz_teams_membership.sql` all apply.
  - The migration test records `013_fix_quiz_teams_membership.sql`, confirms the
    `quiz_teams_session_team_user_key` unique constraint, RLS on `quiz_teams`,
    the `users.role` default, and the migration state.
  - The group quiz integration test passes: two users, group create/join, deck +
    four cards, quiz creation with a two-member team, ready/start, correct first
    answer, wrong second answer, finish, results (2 questions/2 players/1 team),
    add-missed (creates `Quiz Misses`), a review update, a study session, and the
    group leaderboard.
  - This test caught and fixed two real bugs:
    - `POST /api/groups/join` selected `group_members.id` instead of `user_id`
      and returned 500; the query now selects `user_id`.
    - Starting a team quiz inserted duplicate `(quiz_session_id, team_key)` rows
      because the original unique key allowed only one member per team. Migration
      `013` replaces that key with `(quiz_session_id, team_key, user_id)`.
  - Without the opt-in, the suite is **120 passed / 2 skipped**; the integration
    tests never run against the placeholder Supabase URL.

## Two-account browser smoke (local)

A clean run was driven through the real UI with two isolated browser sessions against the local API (`localhost:4001`, `study_planner_test`) and Vite (`localhost:5181`). Both accounts were newly signed up.

Verified flow:

1. A created a five-card deck and a group; B signed up and joined with the invite code.
2. A created a five-question deck quiz; both marked ready; A started it.
3. A and B answered all five questions (A correct every time, B wrong every time), the host advanced through each round, and A finished the quiz.
4. Both accounts saw the results screen: A 353 points / 5 correct, B 0 points / 0 correct, 2 players, 353 total points. B saw five missed questions and clicked **Add my missed cards to Quiz Misses**; the new deck contained all five cards.
5. No console errors were observed on either account during the lobby, active quiz, results, or deck verification.

Bug found and fixed during this run: the quiz room rendered blank with
`Rendered more hooks than during the previous render`. The keyboard-listener
`useEffect` was placed after the loading/error early returns, so its hook count
changed when quiz state arrived. It was moved above those returns, with a
comment explaining the constraint; the lobby, active question, results, and
missed-card flows were re-verified after the fix. A small source-order test now
fails if a hook is added after the loading early return again.

The pre-existing API on port 4000 was pointed at a different database and
returned a 500 on start; the clean run used a dedicated API on 4001 with the
test database. That is an environment/process issue, not a failure of the fixed
quiz-room path.

## API smoke checks

Run the built API and exercise it with a signed test token for unauthenticated
and validation edge cases; database-backed tests use the opt-in setup above.

- `GET /api/reviews/queue` without a session → `401 UNAUTHORIZED`
- `POST /api/reviews` with `rating: 9` → `400 VALIDATION_ERROR`
- `POST /api/reviews` with a non-UUID `cardId` → `400 VALIDATION_ERROR`
- `GET /api/reviews/queue?deckId=not-a-uuid` → `400 INVALID_DECK_ID`
- `GET /api/stats/overview` without a session → `401 UNAUTHORIZED`
- `GET /api/stats/contributions?year=2026` without a session → `401 UNAUTHORIZED`
- `GET /api/groups` without a session → `401 UNAUTHORIZED`
- `POST /api/groups/:groupId/quizzes/:quizId/review/add-missed` without a
  session → `401 UNAUTHORIZED` (verified against the built API on `:4010`)
- `POST /api/groups/:groupId/quizzes` with custom questions without a session
  → `401 UNAUTHORIZED`
- `GET /api/groups/:groupId/templates` without a session → `401 UNAUTHORIZED`
- `POST /api/groups/:groupId/quizzes/:quizId/ready` without a session → `401 UNAUTHORIZED`
- `DELETE /api/groups/:groupId/quizzes/:quizId/ready` without a session → `401 UNAUTHORIZED`
- `POST /api/groups/:groupId/quizzes/:quizId/start` without a session → `401 UNAUTHORIZED`
- `GET /api/groups/:groupId/quizzes/:quizId/results` without a session → `401 UNAUTHORIZED`
- `GET /api/notifications` without a session → `401 UNAUTHORIZED`
- `POST /api/notifications/read-all` without a session → `401 UNAUTHORIZED`
- `POST /api/notifications/:id/read` without a session → `401 UNAUTHORIZED`
- `POST /api/groups/:groupId/quizzes/:quizId/template` without a session →
  `401 UNAUTHORIZED`
- `GET /api/health/db` → `503` with `getaddrinfo ENOTFOUND db.YOUR_PROJECT_REF.supabase.co` while the placeholder is still set. `/api/health` remains 200 because it only checks that the process is listening; `/api/health/db` is the DB-specific check.

The `apps/api/.env` still contains a placeholder Supabase project
(`db.YOUR_PROJECT_REF.supabase.co`). Database-backed paths are now executed
against a local PostgreSQL 17 test database through the opt-in integration
suite. That suite covers group create/join, deck/quiz creation, ready/start,
two-member teams, answers, finish, results, add-missed, review updates, study
sessions, and the group leaderboard.

Still not runtime-covered by the integration suite: custom-question creation,
template save/use, custom missed-card copying, timer/reveal settings, presence
timestamps, notifications, the stats aggregation endpoints, and the browser UI
for those flows. Those need a real `DATABASE_URL` and the remaining manual
checklist items.

## UI verification

The dashboard was rendered in headless Chrome with 14 daily points, 365 heatmap days, a 7-day forecast, and populated totals. The rendered DOM included:

- Both chart SVGs plus icon SVGs (12 `<svg>` elements total)
- 365 interactive contribution buttons plus 6 empty placeholders (53 weeks × 7 days)
- Key summary values (`1,240` reviews, `79%` accuracy, `6d` current streak, `42d` longest streak)
- Section headings for reviews, accuracy, contribution graph, forecast, review breakdown, and the daily data table
- Month labels (`Jan`–`Dec`), weekday labels (`Mon`/`Wed`/`Fri`), and an active-day count
- Clicking an active day updates the detail line with reviews and focused minutes; the **Learn how we count contributions** toggle reveals the counting rule

### Contribution graph year-selector local check

The Stats page was rendered against the local API with 9 focus sessions in 2025 and 10 in 2026, plus 2 reviews. `GET /api/stats/contributions?year=YYYY` returned 365-day heatmaps for 2025 and 2026 with `availableYears: [2026, 2025]`. The UI showed both year buttons; 2026 showed **11 active days** and 365 contribution buttons; selecting 2025 showed **9 active days**; selecting 2026 returned to 11. An active-day click showed `Dec 1, 2026: 0 reviews · 15m focused`. The help toggle revealed the contribution definition. The seeded sessions were removed afterward; the local DB was left with its pre-existing 2 reviews and 0 study sessions.

### Accessibility fixes included in this pass

- Pomodoro settings modal: initial focus on the close button, `Tab`/`Shift+Tab` focus trap, `Escape` to close, and focus restoration to the Settings button on close.
- Cram Mode: keyboard shortcuts are implemented (`Space` flips, `1`–`4` rate after flipping), with a polite live region for card position and flip state. Verify these with a keyboard-only pass and a screen reader.
- Review screen: a polite live region announces the current card position; the inactive 3D face is `aria-hidden` so screen readers do not read both sides of the card.
- Charts: `role="img"` with descriptive labels, plus a visually available daily data table; the heatmap exposes a summary label.

### Touch target and keyboard polish (local)

- Added a keyboard skip link to `#main-content` in `AppShell`; a full reload + Tab then Enter moves focus from the skip link to `<main id="main-content">`, and the link is 44px tall when focused.
- Brought interactive controls up to a 44px minimum: sidebar quick-jump/nav/sign-out, theme/help/ambient buttons, timer control, daily-goal edit/options, deck card actions, tag pills, retry/start buttons, Cram/Feynman/Admin/Groups/Pomodoro controls, and the Stats year selector (`2026` is now 64×44). The Feynman **Import notes** button is now 123×44. The only deliberate exception is the compact 14×14 desktop heatmap grid, which uses 44×44 cells with week paging on touch/mobile layouts.
- The Decks page at 1280×900 and 390×844 shows zero contrast failures, zero sub-44 interactive targets, and no horizontal overflow. `/review`, `/groups`, and `/pomodoro` also passed the same audit; `/feynman` had one 38px control before this pass and now passes.
- The contribution graph is responsive: below 1100px it shows 44×44 day cells in a width-based week window (about 6 weeks at 390px, 7 at 768px, 12 at 1024px) with 44px previous/next pager buttons and an `aria-live` week range; at 1100px and above it shows all 53 weeks at 14×14. On a 390×844 phone the pager moves from `Weeks 1–6` to `Weeks 7–12`, all visible day cells and pager buttons measure 44×44, and the mobile `/stats` audit reports zero contrast failures, zero sub-44 interactive targets, and no horizontal overflow.
- `impeccable detect` returns `[]` for `/auth` at 1280×900 and 390×844.

### Remaining manual a11y pass

Run an automated scan (for example axe DevTools or `@axe-core/cli`) against `/decks`, `/review`, `/pomodoro`, and `/stats`, then test with a keyboard-only and screen-reader pass. Pay particular attention to:

- Focus visibility on the custom 3D card and chart controls.
- The 14×14 compact desktop heatmap is mouse-oriented; phone/tablet layouts use 44×44 cells with week paging. Test a very wide touch device at ≥1100px if compact desktop cells matter there.
- Screen-reader order in the review session (flip → rate → next card).

## End-to-end manual checklist

With the API and web running (and a real database for full coverage):

1. Register/sign in; the sidebar shows **API connected**.
2. Create a deck and cards; confirm deck counts.
3. Review a card: flip with `Space`/click, rate `1`–`4`, confirm the next card and the progress counter.
4. Complete a small queue and confirm **Queue complete**.
5. Start/pause/reset the Pomodoro timer; confirm the countdown changes while running and stays stable while paused.
6. Open Pomodoro settings, change values, save, and confirm the timer resets to the new focus duration.
7. Complete a focus/break session and confirm it is logged (Today card and stats focus time).
8. Open Stats and confirm the forecast and contribution graph reflect recent activity, including the year selector, active-day count, and per-day details.
9. Create a group, copy its invite code, join from a second browser/account, create a quiz from a deck with at least 5 cards. Enable a 30-second timer, shuffle questions/options, and hide the leaderboard, then start/answer from both accounts. Confirm the countdown, server-rejected late answers (or host advance), shuffled options, hidden leaderboard during play, and reveal/leaderboard after finish. Repeat with defaults and confirm scoring, reveal, and host advance.
10. Create a lobby quiz. Have both accounts mark ready; confirm the host sees “Waiting for 1 ready” until both are ready and Start is disabled, then both click ready, Start enables, and starting succeeds. Cancel readiness and confirm the host waits again. Check lobby member chips show online/last-seen and ready status; after 90s absence the label should move to last seen. Confirm active quizzes still poll every 2 seconds and finished quizzes stop polling.
11. After finishing, confirm the review shows the wrong question with the correct answer and both players’ choices; add missed cards and confirm a “Quiz Misses” deck is created and `/review` contains the card; add missed again and confirm 0 added/no duplicate. Then leave the group and confirm membership/ownership behavior (or test host leave with an active quiz and confirm the host transfers).
12. Create a custom quiz with at least two questions, start/answer it, and confirm the review and scoring. Finish it, save it as a template, use that template in the group, and confirm the new lobby has the same questions and a working start/answer flow. Miss a custom question, add missed cards, and confirm the prompt/correct-answer card appears in “Quiz Misses” and `/review`.
13. Copy the group invite link, open it in a second account, and confirm the join code is prefilled. Join and confirm existing members receive a notification in the app bell. Start a quiz with everyone ready, confirm other members receive a “Quiz started” notification, mark one read and mark all read. After finishing, confirm the share-results text and the group page “This week” leaderboard include the completed quiz points.
14. As host, finish a quiz and open the results dashboard. Confirm per-question counts/distribution/most-missed and per-player points/correct/timing; download Questions CSV, Players CSV, and JSON; confirm non-hosts do not see the dashboard. Confirm the endpoint returns 409 before completion and 401 without a session.
15. Open the group page, switch the leaderboard from “This week” to “All time”, and confirm the all-time ranking includes the finished quiz(s). Then filter quizzes to **Finished**, confirm player count/top score/finish date, host sees **View results** and **Create again**, and non-hosts do not. As host, create a replay and confirm the new lobby has the same questions/settings.
16. Create a quiz with Team mode on and team size 2, start it, and confirm the room shows a team leaderboard with correct member names/sums; finish it and confirm the final team leaderboard. Create another quiz with team mode off and confirm the normal individual leaderboard returns.
17. Create a quiz with a 5-second reveal delay, start it, and have everyone answer. Before the delay expires, confirm the correct answer and round results are hidden with a countdown; after it expires, confirm they reveal. Create a quiz with no delay and confirm immediate reveal.
18. Create a mixed quiz with 2 custom questions and 3 deck questions, confirm the lobby shows 5 questions and both source types, play through, and confirm the results reflect all 5. If available, confirm “Create again” behavior for mixed sessions; recreate mixed quizzes from their parts if the deck ID is not stored.
19. Keep a quiz room open in one tab and switch to another tab, then return. Confirm polling resumes only while the room is visible and the room does not issue active/lobby refreshes while hidden; reopening the tab shows current state within the normal 2s/3s cadence.
20. As owner, add bank questions, confirm members can see the list, and confirm a non-owner cannot add/delete (403). Create a bank-only quiz, confirm its question count/source, play it through, and verify results. Delete a bank question and confirm the list updates.
21. Open the group page and confirm the weekly challenge card shows the weekly leader, points, quiz count, and all-time leader; switch to All time and confirm the leader badge moves. Finish another quiz and confirm the weekly leader updates. If finished quizzes fall in consecutive weeks, confirm the leaderboard shows a week streak; a week with no finished quizzes should reset it to 1.
22. Finish a quiz and open the host results dashboard. Confirm achievement badges appear for a perfect/winner/cleanup player and that no badge appears for a low-scoring solo result.
23. Open the notifications bell, click **Enable alerts**, grant browser permission, and confirm **Desktop alerts on**. Allow a second account to start a quiz or invite you; with the tab visible, confirm a desktop notification arrives for the new unread notification. Deny permission and confirm the bell still lists notifications and shows **Alerts blocked**.
24. Start a team quiz with team size 2, finish it, and open the host results dashboard. Confirm the **Team results** table shows persisted teams, member names, summed scores, correct counts, and answered counts, and that individual player rows still match.
25. During a live team quiz, confirm the room sidebar shows persisted teams and that team scores update as members answer. Finish the quiz and confirm the final team scores match the results dashboard.
26. After a mixed/custom/bank quiz finishes, open the room and click **Play again**. Confirm it creates a new quiz via replay instead of being blocked by the missing deck ID, and that the new quiz loads in the lobby.
27. During an active question with no answer submitted, press **1–4** and confirm the corresponding option is selected and submitted. Confirm the shortcuts do not fire while focus is in an input/textarea/select, and that the answer feedback is announced politely to assistive technology.
28. With reduced motion enabled, confirm the live status pulse and loading spinners do not animate. Tab to an answer option and confirm a visible focus ring appears. Confirm the team and player leaderboards are exposed as labelled lists to assistive technology.
29. On a narrow/mobile viewport during an active question, confirm a sticky bar shows question number, remaining time (or “No timer”), and answered count. Confirm it stays visible while scrolling the leaderboard/answers and does not overlap interactive controls.
30. Start a quiz with a reveal delay, let everyone answer, wait past the reveal time, then attempt a late answer from a client. Confirm the API rejects it as revealed and the score/leaderboard does not change.
31. Finish a group quiz as host. Confirm the other members receive an unread **Quiz finished** notification in the bell, and that the host does not receive a duplicate self-notification.
32. Build the web app and confirm lazy route chunks are emitted for CramModePage, GroupDetailPage, GroupsPage, ReviewPage, PomodoroPage, and StatsPage, with a Suspense loading fallback. The CramModePage chunk should be about 16 kB raw; note that the pre-existing main chunk is still about 556 kB and still emits Vite’s large-chunk warning.
33. With `INTEGRATION_TEST_DB=1` and a migrated Postgres test database, run the API suite and confirm the migration/RLS and group-quiz integration tests pass: migrations `001`–`013`, the `013` team-membership constraint, `quiz_teams.relrowsecurity`, and the full group-quiz flow. Without the opt-in, confirm the suite reports **120 passed / 2 skipped** and never touches the placeholder Supabase URL.
34. Open or push a GitHub Actions run and confirm the CI job starts Postgres 17, sets `INTEGRATION_TEST_DB=1`, runs typecheck, build, migrations `001`–`013`, then the full suite with the database-gated tests enabled.
35. Confirm CSRF protection: a cookie-authenticated `POST` without `X-CSRF-Token` (or with a mismatched token) returns `403 CSRF_MISSING`; a request with the `sp_csrf` cookie and matching header succeeds. Confirm login/register fetch `/api/auth/csrf` when needed, refresh the CSRF cookie after login, and logout clears both cookies. Confirm `Authorization: Bearer` requests skip the CSRF check.
36. Open **Cram** and enter an exam ~2 hours out with 1 hour available. Confirm the plan shows one priority sprint plus a mixed check, lists the expected due cards, and stays within the hour. Start a block, rate each card `1`–`4` by button or keyboard, and confirm the next card/progress counter and the completion state. Exit and confirm you return to the plan.
37. Use **10-minute fallback** and confirm it builds a single 10-minute block with a 5-card cap, no break, and a warning when cards are left out. Regenerate with a short window and confirm the emergency-block warning; with no due cards, confirm the plan says there are no cards to review.
38. Generate a Cram plan, reload the Cram page, and confirm it restores with the “Restored your last Cram plan” banner. Confirm **Start fresh** clears the saved plan and returns to the empty state. Reload again after generating a new plan to confirm the new plan replaces the old one.
39. Select a topic tag, generate a plan, and confirm only matching cards are planned and the summary says “matching due cards.” Reload and confirm the selected topics and plan restore together. Clear the selection and confirm the plan clears.
40. Complete a block with at least one Again or Hard rating. Confirm the summary shows Again/Hard counts and the weak-card list, then use **Review N weak cards again** and confirm a new block containing only those cards opens.
41. Enter an hours value larger than the time remaining before the exam and confirm the plan is rejected with a clear message. Confirm the plan summary shows time remaining.
42. Generate two Cram plans with different hours, confirm **Recent plans** lists both with their card/block counts, load the older one, and confirm its hours and block layout return. Confirm **Clear history** empties the list.
43. Start a block and use **Skip card** or `S` on several cards. Confirm the next card appears, and that finishing the block shows the skipped count in the summary.
44. Complete at least one block, return to the plan, and confirm **Session summary** shows the block count, rated/skipped totals, Again/Hard counts, and accuracy. Use **Clear results** to reset the session.
45. Complete a block, reload the Cram page, and confirm the session summary is restored. Use **Clear results**, reload, and confirm the summary is gone.
46. Use **Save session**, reload, and confirm **Past sessions** lists the snapshot. Use **Clear history** and confirm the list empties.
47. Save a session, generate a different plan, then use **Load** on the saved past session. Confirm the old plan hours/blocks and session summary are restored.
48. Start a block and watch the elapsed timer/progress bar. Use **Pause timer**, wait a few seconds, and confirm the elapsed time stops; use **Resume timer** and confirm it continues.
49. Complete a block, then use **Copy summary**. Confirm the clipboard text starts with `Cram session summary`, includes the exam/time totals, and lists each block with its card counts and rated/skipped totals.
51. Create a recent plan and a past session, then use each entry’s trash control. Confirm the confirmation dialog appears, **Delete** removes only that entry, and the remaining list entries stay intact. Confirm **Clear history** still empties each list.
53. Save two past sessions. Confirm **Past sessions** shows the aggregate counts (`2 sessions`, `2 blocks`, rated/skipped totals) and an average accuracy when ratings exist.
54. Start a block, skip one card, and reload. Confirm a **Resume Cram block?** prompt shows the current card, skip count, and elapsed time. Use **Resume block** to continue at that card, then reload and use **Discard block** to clear the saved progress and return to the plan.
55. Export **History backup**, clear the local history, reload, import the JSON file, and confirm the plans/sessions are merged back with an import notice.
56. Create a plan and recent/past entries, then use **Clear all data** and confirm. Confirm the current plan, recent plans, past sessions, and session results are gone and an **All Cram data cleared.** notice appears.
57. Complete two blocks in one session, save it, expand **Details**, and confirm both **Block 1** and **Block 2** show their card counts and rated/skipped totals.
58. Open **Keyboard shortcuts** from the plan toolbar, confirm the Space / 1–4 / S entries, then close it with Escape.
59. Complete two blocks in one session and confirm the **Session summary** shows per-block lines for **Block 1** and **Block 2** with their card counts and rated/skipped totals.
60. Use **Export CSV** in **History backup**, confirm the CSV header and a `recent_plan` row, and verify the success notice.
61. Import a JSON bundle containing one valid entry and one invalid entry. Confirm the notice reports `Imported ... · skipped 1 invalid entry` and only the valid entry appears.
62. Export a recent plan with **Export**, clear Recent plans, reload, then use **Import plan** with that file. Confirm the notice and the plan reappear in Recent plans.
63. Seed two Feynman recent notes, use **Clear history** → **Confirm**, and verify the count resets to `0 saved` and the empty-state message appears.
64. Open the command palette with Ctrl+K, search `Cram`, select **Open Cram Mode (exam prep)**, and confirm the app navigates to `/cram`.
65. Seed two Feynman notes, use **Export notes**, clear localStorage, reload, then use **Import notes** with the exported file. Verify the count returns to `2 saved` and the success toast appears.
66. Import a Feynman export containing one valid pair plus one malformed entry. Verify two notes restore and the toast reports `skipped 1 invalid entry`.
67. Seed one Cram session with two blocks (3 ratings, 1 skipped) and two Feynman notes, then open **Stats**. Verify the **Cram & Feynman activity** section shows `1` Cram session / `2` blocks, `3` rated / `1 skipped · 67% Good/Easy`, `2` Feynman notes / `Average score 85%`, and `3` total practice.
68. Export the active deck with **Export deck**, then confirm the JSON contains the deck name and its card count. (Manual import: use **Import deck** with the exported file and verify the new deck and card count.)
69. Save a Feynman note, open its **Edit** action, change the explanation, and re-check. Verify one recent note updates with the new score and pass count, the editing banner disappears, and the change persists after reload.
70. Import a deck export with **Import deck** and verify a new deck and card count. (Manual browser check; the headless file picker does not attach files.)
71. Log in with the admin account, confirm the **Admin** navigation item appears, open **/admin**, and verify the account list and role selector. Change another account’s role and confirm the table updates; attempt to demote the last admin and confirm the API/UI rejects it.
72. Log in as a normal account, confirm the **Admin** navigation item is absent, directly open **/admin**, and verify the app redirects to **/decks** with no admin page content.
73. Log in as an admin, open **/admin**, click **Delete** on a non-admin account, confirm in the dialog, and verify the row disappears and login for that email returns `INVALID_CREDENTIALS`. Verify the admin’s own delete button is disabled and the last admin cannot be deleted.
74. With the default `REGISTRATION_MODE=open` (or set it explicitly), call `GET /api/auth/registration-policy` to confirm `allowRegistration: true`. Open `/auth`, confirm **Create an account** is visible, register a new account, and confirm login/use succeeds.
75. Set `REGISTRATION_MODE=closed`, restart the API, and confirm the policy endpoint returns `allowRegistration: false`. Open `/auth` and confirm **Create an account** is hidden and **Registration is closed.** is shown; confirm `POST /api/auth/register` returns `403 REGISTRATION_CLOSED` and the existing admin can still sign in. If Google OAuth is configured, confirm a brand-new Google account is redirected with `authError=registration_closed` while an existing linked account can still sign in.

76. Open **Decks** → **Import document** → choose a PDF with a text layer. Confirm the modal shows the AI-disabled notice when no key is configured, the uploaded filename, and **Generate cards**; submit and verify the modal closes and the deck card count increases by the generated cards. Verified locally: `sample.pdf` added `What does the document say about PostgreSQL study guide?` (1 card, provider `local`). Also verified with a generated 25,079-character lesson PDF containing a glossary: the API returned `summarized: true`, `summaryProvider: "extractive"`, `summaryChars: 12475`, and 11 cards with no glossary cards.
77. Import `sample.docx` into a clean deck. Confirm two cards (`PostgreSQL indexes`, `Foreign keys`) appear and the response includes `textChars` and `provider: "local"`. Verified locally: 2 cards imported through the modal.
78. Import `sample.pptx` into a clean deck. Confirm slide paragraphs become cards; verified locally the `Indexes` slide added a card while the `Foreign keys` slide was deduplicated against an existing card. Repeat into a clean deck to confirm both PPTX topics import.
79. Try a renamed `.doc` file. Confirm the API returns `415 UNSUPPORTED_FILE_TYPE` with the message to save a copy as `.docx`, and the modal shows that message instead of silently succeeding.
80. Re-import the same PDF into the same deck. Confirm the API returns `422 ALL_CARDS_DUPLICATE` and the modal shows `Every card generated from this document already exists in this deck.`
81. Confirm the document modal's file picker accepts `.pdf`, `.doc`, `.docx`, `.ppt`, and `.pptx`, and that the UI explains the 10 MB client cap while the API enforces its larger server cap.
82. Configure `GEMINI_API_KEY` or `GROQ_API_KEY` in a deployed environment, restart the API, and import a document. Confirm the response has `provider: "ai"` and AI-authored cards; without a key, confirm `provider: "local"` and the modal's AI-disabled notice. The AI success path was not runtime-tested without a key in this environment.

## Headless end-to-end result

A headless Chrome check driving the local app with a mocked API passed:

- **Review:** first card → **Good** → second card → **Again** → **Queue complete**.
- **Pomodoro:** start (25:00 → 24:59), pause remained stable across two samples, and reset returned to 25:00.
- **Cram:** the ten-minute fallback builds a single 10-minute block with a 5-card cap; pressing `Space` on the first card revealed the answer and the live region announced “Card 1 of 5. Answer shown.”
- **Cram persistence:** generating a plan and reloading restored the plan with the “Restored your last Cram plan” banner; **Start fresh** cleared it and a reload stayed on the empty state.
- **Cram topic filter:** selecting **biology** generated a 7-card plan with “7 of 7 matching due cards covered”; reloading restored the biology selection and plan together.
- **Cram time guard:** entering 24 hours with 10h 26m remaining before the exam was rejected with a clear message instead of creating an unrealistic plan.
- **Cram recent plans:** generating 1-hour and 2-hour plans created two entries; loading the older entry restored the 2-hour/3-block plan, and **Clear history** emptied the list.
- **Cram skip:** starting a block and pressing `S` through all 8 cards produced a summary with `Skipped: 8`, `Again: 0`, and `Hard: 0`.
- **Cram session summary:** after skipping one 8-card block and returning to the plan, the session summary showed `1 block · 0 rated · 8 skipped · Again: 0 · Hard: 0` and no weak cards.
- **Cram session persistence:** reloading after that block restored the summary; **Clear results** followed by a reload removed it.
- **Cram past sessions:** saving an 8-card skip block created a **Past sessions** entry; reloading restored it, and **Clear history** removes the list.
- **Cram load past session:** after saving a 2-hour/3-block session and generating a 1-hour/2-block plan, **Load** on the past entry restored the 2-hour/3-block plan and its `1 block · 8 skipped` summary.
- **Cram block timer:** starting a block showed `Elapsed 0:00:10 of 0:25`; pausing changed the button to **Resume timer** and the elapsed time stayed at 10 seconds while time continued to pass.
- **Cram active-block resume prompt:** after skipping cards and reloading, a **Resume Cram block?** prompt showed `Card 3 of 8`, `2 skipped`, and `Elapsed 0:00:10`. **Resume block** returned to `Card 3 of 8`; **Discard block** cleared `study-planner:cram-active-block:v1` and returned to the plan.
- **Cram session summary copy:** after completing an 8-card block with all cards skipped, **Copy summary** produced text with `1 block · 0 rated · 8 skipped · Again: 0 · Hard: 0` and a `- Priority sprint: 8 cards, 0 rated, 8 skipped` line.
- **Cram per-entry delete:** with two recent plans and one past session, deleting a recent plan left one recent entry; deleting the past session removed the **Past sessions** section while the remaining recent plan stayed intact.
- **Cram past-session totals:** after saving two all-skip blocks, **Past sessions** showed `2 sessions`, `2 blocks`, `0 rated`, and `13 skipped`; average accuracy is omitted when no ratings exist.
- **Cram history backup:** export produced a bundle with one recent plan; after clearing local history and reloading, importing the file restored that plan and showed `Imported 1 plan(s) and 0 session(s).`
- **Cram clear all data:** with a generated plan and recent plan, **Clear all data** → **Clear all** showed `All Cram data cleared.`, removed the recent plan, and returned to the empty plan state.
- **Cram past-session details:** after saving a two-block session, expanding **Details** showed `Block 1: Priority sprint · 8 cards · 0 rated · 8 skipped` and `Block 2: Priority sprint · 2 cards · 0 rated · 2 skipped`.
- **Cram keyboard shortcuts modal:** the **Keyboard shortcuts** button opened a modal listing Space flip, 1–4 rate, and S skip; Escape closed the dialog (`#cram-shortcuts-title` was null afterward).
- **Cram session-summary breakdown:** after completing two blocks, **Session summary** showed `Block 1: Priority sprint · 8 cards · 0 rated · 8 skipped · Again: 0 · Hard: 0` and `Block 2: Priority sprint · 2 cards · 0 rated · 2 skipped · Again: 0 · Hard: 0`.
- **Cram CSV export:** **Export CSV** produced a header `type,id,exam_at,hours,topics,blocks,cards,rated,skipped,accuracy_percent,weak_cards,saved_at` and a `recent_plan` row; the success notice appeared.
- **Cram import skip report:** importing a bundle with one valid plan and one broken entry showed `Imported 1 plan(s) and 0 session(s). · skipped 1 invalid entry`, and only the valid plan appeared.
- **Cram single-plan export/import:** **Export** on a recent plan produced a JSON payload with `plan.plan.blocks.length === 3`; after clearing Recent plans and reloading, **Import plan** restored it and showed `Imported plan for 12/22/2026, 9:00:00 AM.`
- **Feynman clear history:** with two seeded recent notes, **Clear history** → **Confirm** changed the count to `0 saved` and showed the empty-state message.
- **Command palette Cram action:** Ctrl+K opened the palette, searching `Cram` showed **Open Cram Mode (exam prep)**, and selecting it navigated to `/cram`.
- **Feynman notes export/import:** **Export notes** produced a payload with `entries.length === 2`; after clearing localStorage and reloading, **Import notes** restored both notes and showed `Imported 2 Feynman note(s).`
- **Feynman edit-in-place:** seeded one note at `Score 80 · Pass #1`, edited its explanation, and re-checked. The UI showed `Score 95 · Pass #2`, the editing banner disappeared, and localStorage still contained exactly one entry updated to `score: 95, passes: 2`.
- **Admin login and UI:** logged in as `iancabral977@gmail.com`, confirmed the **Admin** nav item, opened `/admin`, and saw the account management table with the admin account. The API returned `admin` on login and allowed `GET /api/admin/users`; a normal account received `403 FORBIDDEN`. Role promotion and demotion were also verified: the normal account promoted to `admin` accessed the admin API, then demoted to `member` received `403 FORBIDDEN`.
- **Normal-user `/admin` guard:** logged in as `normal.admin.test@example.com`, confirmed no **Admin** nav item, directly opened `/admin`, and verified the app redirected to `/decks` with no account-management content.
- **Account cleanup:** deleted all non-admin accounts (`qa-verify-1216@example.com`, `jed@gmail.com`, `normal.admin.test@example.com`); `/api/admin/users` now returns only `iancabral977@gmail.com` with role `admin`, and login for a deleted account returns `INVALID_CREDENTIALS`.
- **Admin account deletion UI:** deleted `delete.test@example.com` from `/admin` with confirmation; the row disappeared, showed `Account deleted.`, and login returned `INVALID_CREDENTIALS`. Self-delete and last-admin delete are disabled/blocked.
- **Feynman import skip report:** importing an export with two valid notes and one malformed entry restored both notes and showed `Imported 2 Feynman note(s). · skipped 1 invalid entry`.
- **Stats local practice summary:** with one Cram session (2 blocks, 3 ratings, 1 skipped) and two Feynman notes, the **Cram & Feynman activity** section showed `1` Cram session / `2` blocks, `3` rated / `1 skipped · 67% Good/Easy`, `2` Feynman notes / `Average score 85%`, and `3` total practice.
- **Deck JSON export:** **Export deck** produced a payload with `deck.name === 'Biology'` and `cards.length === 10`.
- **Deck export parser:** valid JSON parses and normalizes cards; malformed metadata, invalid colors/tags, missing text, and non-object payloads are rejected.
- **Settings modal:** initial focus on **Close settings**; Tab from the last control wrapped to **Close settings**, Shift+Tab from **Close settings** wrapped to **Save settings**, and Escape closed the dialog and restored focus to the Settings button.
- **Registration policy — closed:** with `REGISTRATION_MODE=closed`, `GET /api/auth/registration-policy` returned `{ mode: "closed", allowRegistration: false }`, `POST /api/auth/register` returned `403 REGISTRATION_CLOSED`, `/auth` hid **Create an account** and showed **Registration is closed.**, and admin login still succeeded.
- **Production registration open:** the deployed API returned `{ mode: "open", allowRegistration: true }`, `/auth` showed **Create an account**, registration returned `201`, and the test account was deleted through the admin API.
- **Production public registration UI:** `/auth` showed **Create an account**, registering a test account redirected to `/decks`; `/auth` while signed in redirected to `/decks`; login with the new account reached `/decks`; the test account was deleted through the admin API.
- **Registration policy — open:** with `REGISTRATION_MODE=open`, the policy endpoint returned `allowRegistration: true`, `/auth` showed **Create an account**, and the UI registration flow created an account and landed on `/decks`; the test account was deleted through the admin API. Direct open-mode registration returned `201`.
- **Google OAuth new-account guard:** the callback checks the registration policy before inserting a new Google user, but this path was not runtime-tested without configured Google credentials.

This is a local verification with a mocked backend, not a CI browser pipeline.

## Known limitations

- Database transaction behavior and multi-row aggregates are verified for the
  core group-quiz flow by the Postgres integration test (create/join, ready/start,
  team rows, answers, results, add-missed, review, session, leaderboard). Other
  aggregates such as stats and notifications still need coverage.
- The add-missed endpoint is covered for a missed deck card by the integration
  test; idempotent repeat inserts and custom-question missed cards are not
  separately tested.
- Custom-question creation, template save/use, custom missed-card copying, quiz
  timer/reveal settings, presence timestamps, notifications, the stats
  aggregation endpoints, the history quiz list/replay, mixed deck+custom quizzes,
  group question bank CRUD/bank-only quizzes, team results UI, reveal delay,
  and the host results dashboard/export flow are not runtime-tested against a
  real database. Migrations `001`–`013` are applied to the local test database;
  `007`–`012` are part of that chain, but those features remain uncovered.
- Group/quiz end-to-end behavior has not been driven in a browser here; the
  manual checklist above is the remaining verification path against a real
  Supabase database.
- Group rooms poll every 2 seconds while active and every 3 seconds while in the
  lobby, rather than using WebSockets; a client opened while offline will catch
  up on the next poll, but there is no sub-second live push.
- The end-to-end checks above are local and use a mocked API; they are not wired
  into a CI browser runner yet. The GitHub Actions job now runs the database-gated
  API suite against Postgres 17, but a remote CI run has not been observed.
- Tooling audit: upgraded Vitest to `5.1.2` across all workspaces, which removed
  the last three audit findings; full `npm audit` now reports **0 vulnerabilities**.
  Added per-workspace Vitest configs that exclude `dist` so compiled test copies
  are not run. With the test database and `INTEGRATION_TEST_DB=1`, `npm test` is
  **122 passed / 0 failed**; without it, **120 passed / 2 skipped**.
- The stats endpoint's date ranges are UTC-based; users in other timezones may see day boundaries shifted by a few hours.
