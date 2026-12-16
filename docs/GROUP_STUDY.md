# Group Study & Quiz Battles

Group study lets a group of users create a shared space, invite each other with a
code, and run a competitive multiple-choice quiz where everyone answers the same
questions and competes on a leaderboard.

The implementation is intentionally polling-based rather than WebSocket-based so
it works on Vercel's serverless function. Each client polls the quiz state every
2 seconds while a quiz is active.

## Flow

1. **Create a group** from `Groups → Create a group`. The creator becomes the
   owner/host and receives an 8-character invite code.
2. **Join** from `Groups → Join with a code` on another account/browser. The
   user becomes a member. Invite codes are random, unambiguous, and unique.
3. **Create a quiz** from the group page. Choose one of your own decks and a
   question count (5–20), or use the custom-question builder to write prompts,
   four options, and a correct answer. Optional settings include a per-question
   timer, question/option shuffling, and hiding the leaderboard until the end.
   The API snapshots the questions, applies the chosen shuffles, and stores the
   quiz in `lobby` state. A finished quiz can be saved as a template and reused
   later with its settings. Starting the quiz notifies the other group members;
   joining a group notifies existing members, and both appear in the app bell.
4. **Start** the quiz from the lobby (host only). Every member, including the
   host, must be ready first; the host then opens the first question.
5. **Answer** the current question. Answers are stored once per user/question;
   points use `calculateQuizPoints`: 100 minus one point per second, floored at
   50, and 0 for a wrong answer. If a per-question timer is enabled, the server
   rejects answers after the deadline with `409 QUIZ_TIME_UP`.
6. **Reveal** when every group member has answered. The correct answer and each
   person's selected option/points appear. The host can advance early instead.
7. **Advance** with the host's `Next question` button (or `End quiz`). On the
   last question, advancing finishes the quiz and shows the final leaderboard.
8. **Play again** starts a new lobby from the same deck and question count.

If the host leaves a group with an in-progress quiz, ownership transfers to the
oldest remaining member and any hosted lobby/active quizzes change hosts. If the
last member leaves, the group and its quizzes are deleted.

## Data model

All new tables are in `apps/api/src/db/migrations/003_groups_quizzes.sql`;
`004_quiz_templates.sql` adds host-authored question support and templates;
`005_quiz_modes.sql` adds quiz/template settings:

- `groups` — name, unique 8-char `invite_code`, creator.
- `group_members` — `(group_id, user_id)` primary key, `owner`/`member` role,
  `joined_at`, and `last_seen_at` for presence.
- `quiz_ready_states` — one lobby readiness row per member/quiz
  (`quiz_id`, `user_id`, `ready_at`), cascaded with quiz/user deletion.
- `notifications` — per-user in-app notifications (`type`, `title`, `body`,
  `read_at`, `created_at`), cascaded with user/group deletion.
- `quiz_sessions` — group, host, deck snapshot, title, question count, status
  (`lobby`, `active`, `finished`), current question, start/finish times, and
  `settings` (timer, shuffles, leaderboard visibility).
- `quiz_questions` — frozen prompt/correct answer/options/correct option and
  the source card; `opens_at` is set when the question becomes current.
  `source_type` is `card` or `custom`; custom questions have a null `card_id`.
- `quiz_answers` — one row per `(question_id, user_id)`, with selection,
  correctness, response time, and points.
- `quiz_templates` — per-user name and a JSONB snapshot of questions and
  settings, used to recreate a quiz later.

`correct_answer` and `correct_option` are never returned by `GET
/api/groups/:groupId/quizzes/:quizId` until all members have answered, at which
point the state includes `correctAnswer` and the current round's answers.

## API

| Method | Path | Notes |
| --- | --- | --- |
| GET / POST | `/api/groups` | List my groups / create one |
| POST | `/api/groups/join` | Join by invite code |
| GET / POST | `/api/groups/:id` | Detail/members/leave (`you`, leaderboards) / leave |
| GET / POST | `/api/groups/:id/quizzes` | List quizzes (with participant count/top score) / create deck or custom quiz with settings (lobby) |
| GET | `/api/groups/:id/quizzes/:quizId` | Pollable state |
| GET | `/api/groups/:id/quizzes/:quizId/results` | Finished-quiz per-question/per-player results (group members) |
| POST | `/api/groups/:id/quizzes/:quizId/replay` | Create a lobby replay of a finished quiz (host only) |
| POST | `/api/groups/:id/quizzes/:quizId/template` | Save a quiz snapshot as a template |
| GET | `/api/groups/:id/templates` | List my templates |
| POST | `/api/groups/:id/templates/:templateId/use` | Create a lobby quiz from a template |
| `POST` / `DELETE` | `/api/groups/:id/quizzes/:quizId/ready` | Mark/cancel lobby readiness (returns ready/member counts) |
| `GET` / `POST` | `/api/notifications` | List my notifications / unread count |
| `POST` | `/api/notifications/read-all` | Mark all notifications read |
| `POST` | `/api/notifications/:id/read` | Mark one notification read |
| `POST` | `/api/groups/:id/quizzes/:quizId/start` | Host starts; requires every member ready |
| POST | `/api/groups/:id/quizzes/:quizId/answer` | Answer current question |
| POST | `/api/groups/:id/quizzes/:quizId/next` | Host advances/finishes |
| POST | `/api/groups/:id/quizzes/:quizId/finish` | Host ends early |

All routes require a valid session cookie and group membership. Quiz creation
requires the deck to belong to the requesting user. The quiz host is
`quiz_sessions.created_by`; only that user can start/next/finish.

## Scoring

`packages/shared/src/quiz/scoring.ts`:

```
correct: max(50, 100 - floor(responseTimeMs / 1000))
wrong:   0
```

Response time is measured from the question's `opens_at` (server time when it
became current), not from when the client rendered it.

## Security / correctness notes

- Group membership is checked in SQL for every route; users cannot read or
  answer another group's quiz.
- Invite codes are not user-supplied secrets beyond the 8-character code, but
  they are bearer access to a group. Treat them like invites, not passwords.
- Answers are unique per user/question, and a stale `questionId` returns
  `409 STALE_QUESTION` if the host has advanced.
- The API generates and shuffles options server-side; the client never sends a
  correct answer or receives one before the reveal.
- Leaving during a quiz is allowed. The host-leave path transfers hosted quizzes;
  non-host leavers simply stop participating.

## Manual two-account test

1. Sign in in browser A, create a group, and copy the invite code.
2. Sign in in an incognito window as a second user (browser B), join with the
   code, and open the group.
3. In A, create a quiz from a deck with at least 5 cards, then start it.
4. In B, answer the first question. In A, answer too. Confirm the leaderboard
   updates and, once all members have answered, the correct answer/round results
   appear.
5. As host, advance. Confirm B sees the next question and that the previous
   round is no longer editable.
6. Finish the quiz and confirm the final leaderboard; use Play again to confirm
   a new lobby is created.
7. Optional: leave as host with an active quiz and confirm the other member
   becomes host and can continue.
8. Create a custom quiz with at least two questions, start/answer it, finish
   it, save it as a template, and use that template in the group. Confirm the
   new lobby has the same questions and a working start/answer flow.
9. Miss a custom question, add missed cards, and confirm the prompt/correct
   answer card appears in “Quiz Misses” and `/review`.

## Known limitations

- Polling granularity is 2 seconds; there is no sub-second push or offline
  synchronization.
- A quiz must have a deck with at least the chosen number of cards, and the
  group must have at least four distinct card backs to build four-option
  questions.
- v1 creates a quiz from either a deck or custom questions, not a mix in one
  quiz; mixing both is a follow-up.
- Quiz settings are fixed at creation/Play again; changing them mid-quiz is a
  follow-up.
- Starting requires every current member, including the host, to be ready; there
  is no minimum-count or solo auto-start in v1.
- Ready rows are cascaded with quiz/user deletion and ignored for members who
  leave, but are not eagerly purged on leave.
- SSE/WebSockets are not implemented; polling remains the Vercel-safe fallback.
- Notifications are in-app only, and the app bell polls every 30 seconds; there
  is no email/push or real-time push.
- The weekly leaderboard sums individual answer points over finished quizzes in
  the last 7 days; it is not team-based.
- Share results copies clipboard text; it is not a hosted URL/image.
- Templates are per-user snapshots, and explanations are not stored yet.
- The quiz uses the host's deck as the source; other members' decks are used
  only for distractor answers.
- There is no email/SMS invitation or real-time presence indicator; membership
  is by invite code.