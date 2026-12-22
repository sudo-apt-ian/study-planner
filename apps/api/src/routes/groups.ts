import { randomInt } from 'node:crypto';
import { Router } from 'express';
import {
  answerQuizSchema,
  calculateQuizPoints,
  createGroupSchema,
  createQuestionBankSchema,
  createQuizSchema,
  createTemplateSchema,
  joinGroupSchema,
  normalizeQuizSettings,
  buildQuizResults,
  buildQuizTeams,
  calculateWeeklyStreak,
  type QuizTeam,
  type Group,
  type GroupDetail,
  type GroupMember,
  type GroupQuiz,
  type GroupSummary,
  type QuizLeaderboardEntry,
  type PublicQuizQuestion,
  type QuizAnswer,
  type QuizQuestionSource,
  type QuizReview,
  type QuizReviewAnswer,
  type QuizSettings,
  type QuizState,
  type QuizTemplate,
  type QuizTemplateQuestion,
} from '@study-planner/shared';
import { query, withTransaction } from '../db/pool.js';
import { requireAuth } from '../middleware/auth.js';
import { AppError } from '../middleware/errorHandler.js';
import { validateBody } from '../middleware/validate.js';

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

const INVITE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const MISSES_DECK_NAME = 'Quiz Misses';
const MISSES_DECK_COLOR = '#1B6B52';

function requireUuid(value: string, label: string): string {
  if (!UUID_RE.test(value)) {
    throw new AppError(400, 'INVALID_ID', `Invalid ${label}`);
  }
  return value;
}

function generateInviteCode(): string {
  let code = '';
  for (let index = 0; index < 8; index += 1) {
    code += INVITE_ALPHABET[randomInt(INVITE_ALPHABET.length)]!;
  }
  return code;
}

function cardKey(front: string, back: string): string {
  return `${front.trim().toLowerCase()}\u0000${back.trim().toLowerCase()}`;
}

function shuffle<T>(items: readonly T[]): T[] {
  const result = [...items];
  for (let index = result.length - 1; index > 0; index -= 1) {
    const swapIndex = randomInt(index + 1);
    [result[index], result[swapIndex]] = [result[swapIndex]!, result[index]!]
  }
  return result;
}

function applyQuizSettings(
  questions: NewQuizQuestion[],
  settings: QuizSettings,
): NewQuizQuestion[] {
  let result = settings.shuffleQuestions
    ? shuffle(questions)
    : questions.map((question) => ({ ...question }));

  if (settings.shuffleOptions) {
    result = result.map((question) => {
      const options = shuffle(question.options);
      return {
        ...question,
        options,
        correctOption: options.indexOf(question.correctAnswer),
      };
    });
  }

  return result.map((question, index) => ({ ...question, index }));
}

interface GroupRow {
  id: string;
  name: string;
  invite_code: string;
  created_by: string;
  created_at: Date;
}

interface MemberRow {
  user_id: string;
  user_name: string;
  role: string;
  joined_at: Date;
  last_seen_at: Date | null;
}

interface QuizMemberRow extends MemberRow {
  is_ready: boolean;
}

interface GroupSummaryRow {
  id: string;
  name: string;
  my_role: string;
  member_count: number;
  created_at: Date;
}

interface WeeklyLeaderboardRow {
  user_id: string;
  user_name: string;
  points: number;
  quizzes_completed: number;
}

interface MemberWeekRow {
  user_id: string;
  week_start: string;
}

interface QuizTeamMemberRow {
  team_key: string;
  user_id: string;
}

interface QuizResultsQuestionRow {
  id: string;
  question_index: number;
  prompt: string;
  options: string[];
  correct_option: number;
}

interface QuizResultsAnswerRow {
  question_id: string;
  user_id: string;
  user_name: string;
  selected_option: number;
  is_correct: boolean;
  points: number;
  response_time_ms: number;
}

interface GroupQuizRow {
  id: string;
  title: string;
  status: string;
  deck_id: string | null;
  question_count: number;
  current_question: number;
  created_by: string;
  host_name: string;
  answered_count: number;
  participant_count?: number;
  top_score?: number;
  created_at: Date;
  started_at: Date | null;
  finished_at: Date | null;
}

interface QuizRow {
  id: string;
  group_id: string;
  created_by: string;
  deck_id: string | null;
  title: string;
  question_count: number;
  status: string;
  current_question: number;
  started_at: Date | null;
  finished_at: Date | null;
  settings: QuizSettings;
}

interface QuizQuestionRow {
  id: string;
  quiz_session_id: string;
  question_index: number;
  prompt: string;
  correct_answer: string;
  options: string[];
  correct_option: number;
  card_id: string | null;
  source_type: QuizQuestionSource;
  opens_at: Date | null;
}

interface QuizTemplateQuestionRow {
  source_type: QuizQuestionSource;
  card_id: string | null;
  prompt: string;
  options: string[];
  correct_option: number;
}

interface QuizTemplateRow {
  id: string;
  name: string;
  questions: QuizTemplateQuestion[];
  settings: QuizSettings;
  created_at: Date;
}

interface NewQuizQuestion {
  index: number;
  prompt: string;
  correctAnswer: string;
  options: string[];
  correctOption: number;
  cardId: string | null;
  sourceType: QuizQuestionSource;
}

interface QuizAnswerRow {
  question_id: string;
  user_id: string;
  user_name: string;
  selected_option: number;
  is_correct: boolean;
  points: number;
  response_time_ms: number;
}

interface ReviewQuestionRow {
  id: string;
  question_index: number;
  prompt: string;
  correct_answer: string;
  options: string[];
  correct_option: number;
  card_id: string | null;
  source_type: QuizQuestionSource;
  source_front: string | null;
  source_back: string | null;
}

interface ReviewAnswerRow {
  question_id: string;
  user_id: string;
  user_name: string;
  selected_option: number;
  is_correct: boolean;
  points: number;
  response_time_ms: number;
}

interface CardRow {
  id: string;
  front: string;
  back: string;
}

function mapGroup(row: GroupRow): Group {
  return {
    id: row.id,
    name: row.name,
    inviteCode: row.invite_code,
    createdBy: row.created_by,
    createdAt: row.created_at.toISOString(),
  };
}

function mapMember(row: MemberRow): GroupMember {
  return {
    userId: row.user_id,
    userName: row.user_name,
    role: row.role as GroupMember['role'],
    joinedAt: row.joined_at.toISOString(),
    lastSeenAt: row.last_seen_at?.toISOString() ?? null,
  };
}

function mapSummary(row: GroupSummaryRow): GroupSummary {
  return {
    id: row.id,
    name: row.name,
    memberCount: row.member_count,
    myRole: row.my_role as GroupSummary['myRole'],
    createdAt: row.created_at.toISOString(),
  };
}

function mapQuiz(row: GroupQuizRow): GroupQuiz {
  return {
    id: row.id,
    title: row.title,
    status: row.status as GroupQuiz['status'],
    deckId: row.deck_id,
    questionCount: row.question_count,
    currentQuestion: row.current_question,
    createdBy: row.created_by,
    hostName: row.host_name,
    answeredCount: row.answered_count,
    participantCount: row.participant_count ?? 0,
    topScore: row.top_score ?? 0,
    createdAt: row.created_at.toISOString(),
    startedAt: row.started_at?.toISOString() ?? null,
    finishedAt: row.finished_at?.toISOString() ?? null,
  };
}

function mapQuizQuestion(row: QuizQuestionRow): PublicQuizQuestion {
  return {
    id: row.id,
    index: row.question_index,
    prompt: row.prompt,
    options: row.options,
  };
}

function mapQuizTemplate(row: QuizTemplateRow): QuizTemplate {
  return {
    id: row.id,
    name: row.name,
    createdAt: row.created_at.toISOString(),
    questionCount: row.questions.length,
    questions: row.questions,
    settings: normalizeQuizSettings(row.settings),
  };
}

function parseTemplateQuestions(value: unknown): QuizTemplateQuestion[] {
  if (!Array.isArray(value) || value.length < 1 || value.length > 20) {
    throw new AppError(500, 'INVALID_TEMPLATE', 'Quiz template has invalid questions');
  }

  return value.map((entry) => {
    if (typeof entry !== 'object' || entry === null) {
      throw new AppError(500, 'INVALID_TEMPLATE', 'Quiz template has invalid questions');
    }
    const candidate = entry as Partial<QuizTemplateQuestion>;
    const sourceType = candidate.sourceType;
    if (sourceType !== 'card' && sourceType !== 'custom') {
      throw new AppError(500, 'INVALID_TEMPLATE', 'Quiz template has invalid questions');
    }
    if (
      typeof candidate.prompt !== 'string' ||
      candidate.prompt.trim().length === 0
    ) {
      throw new AppError(500, 'INVALID_TEMPLATE', 'Quiz template has invalid questions');
    }

    const rawOptions = candidate.options;
    if (
      !Array.isArray(rawOptions) ||
      rawOptions.length !== 4 ||
      rawOptions.some(
        (option) => typeof option !== 'string' || option.trim().length === 0,
      )
    ) {
      throw new AppError(500, 'INVALID_TEMPLATE', 'Quiz template has invalid questions');
    }
    const options = rawOptions as string[];
    if (new Set(options.map((option) => option.trim().toLowerCase())).size !== 4) {
      throw new AppError(500, 'INVALID_TEMPLATE', 'Quiz template has invalid questions');
    }

    if (
      typeof candidate.correctOption !== 'number' ||
      !Number.isInteger(candidate.correctOption) ||
      candidate.correctOption < 0 ||
      candidate.correctOption > 3
    ) {
      throw new AppError(500, 'INVALID_TEMPLATE', 'Quiz template has invalid questions');
    }

    return {
      sourceType,
      cardId:
        sourceType === 'card' &&
        typeof candidate.cardId === 'string' &&
        UUID_RE.test(candidate.cardId)
          ? candidate.cardId
          : null,
      prompt: candidate.prompt.trim(),
      options: options.map((option) => option.trim()),
      correctOption: candidate.correctOption,
    };
  });
}

function mapAnswer(row: QuizAnswerRow): QuizAnswer {
  return {
    questionId: row.question_id,
    userId: row.user_id,
    userName: row.user_name,
    selectedOption: row.selected_option,
    isCorrect: row.is_correct,
    points: row.points,
    responseTimeMs: row.response_time_ms,
  };
}

async function assertGroupMember(groupId: string, userId: string): Promise<GroupRow> {
  const { rows } = await query<GroupRow>(
    `SELECT g.id, g.name, g.invite_code, g.created_by, g.created_at
     FROM groups g
     JOIN group_members m ON m.group_id = g.id AND m.user_id = $1
     WHERE g.id = $2`,
    [userId, groupId],
  );
  const group = rows[0];
  if (!group) {
    throw new AppError(404, 'GROUP_NOT_FOUND', 'Group not found');
  }
  return group;
}

async function getGroupDetail(groupId: string, userId: string): Promise<GroupDetail> {
  const group = await assertGroupMember(groupId, userId);
  await query(
    `UPDATE group_members SET last_seen_at = NOW()
     WHERE group_id = $1 AND user_id = $2`,
    [groupId, userId],
  );
  const { rows } = await query<MemberRow>(
    `SELECT gm.user_id, u.name AS user_name, gm.role, gm.joined_at, gm.last_seen_at
     FROM group_members gm
     JOIN users u ON u.id = gm.user_id
     WHERE gm.group_id = $1
     ORDER BY (gm.role = 'owner') DESC, gm.joined_at ASC`,
    [groupId],
  );
  const { rows: weeklyRows } = await query<WeeklyLeaderboardRow>(
    `SELECT u.id AS user_id,
            u.name AS user_name,
            COUNT(DISTINCT qs.id)::int AS quizzes_completed,
            COALESCE(SUM(qa.points), 0)::int AS points
     FROM quiz_answers qa
     JOIN quiz_questions qq ON qq.id = qa.question_id
     JOIN quiz_sessions qs ON qs.id = qq.quiz_session_id
     JOIN group_members gm
       ON gm.group_id = qs.group_id AND gm.user_id = qa.user_id
     JOIN users u ON u.id = qa.user_id
     WHERE qs.group_id = $1
       AND qs.status = 'finished'
       AND qs.finished_at >= NOW() - INTERVAL '7 days'
     GROUP BY u.id, u.name
     ORDER BY points DESC, quizzes_completed DESC, u.name ASC
     LIMIT 10`,
    [groupId],
  );

  const { rows: allTimeRows } = await query<WeeklyLeaderboardRow>(
    `SELECT u.id AS user_id,
            u.name AS user_name,
            COUNT(DISTINCT qs.id)::int AS quizzes_completed,
            COALESCE(SUM(qa.points), 0)::int AS points
     FROM quiz_answers qa
     JOIN quiz_questions qq ON qq.id = qa.question_id
     JOIN quiz_sessions qs ON qs.id = qq.quiz_session_id
     JOIN group_members gm
       ON gm.group_id = qs.group_id AND gm.user_id = qa.user_id
     JOIN users u ON u.id = qa.user_id
     WHERE qs.group_id = $1
       AND qs.status = 'finished'
     GROUP BY u.id, u.name
     ORDER BY points DESC, quizzes_completed DESC, u.name ASC
     LIMIT 20`,
    [groupId],
  );

  const { rows: memberWeekRows } = await query<MemberWeekRow>(
    `SELECT qa.user_id,
            DATE_TRUNC('week', qs.finished_at)::date::text AS week_start
     FROM quiz_answers qa
     JOIN quiz_questions qq ON qq.id = qa.question_id
     JOIN quiz_sessions qs ON qs.id = qq.quiz_session_id
     JOIN group_members gm ON gm.group_id = qs.group_id AND gm.user_id = qa.user_id
     WHERE qs.group_id = $1
       AND qs.status = 'finished'
       AND qs.finished_at IS NOT NULL
     GROUP BY qa.user_id, week_start`,
    [groupId],
  );

  const weeksByUser = new Map<string, string[]>();
  for (const row of memberWeekRows) {
    const weeks = weeksByUser.get(row.user_id) ?? [];
    weeks.push(row.week_start);
    weeksByUser.set(row.user_id, weeks);
  }
  const streakFor = (userId: string) =>
    calculateWeeklyStreak(weeksByUser.get(userId) ?? []);

  return {
    group: mapGroup(group),
    you: userId,
    members: rows.map(mapMember),
    weeklyLeaderboard: weeklyRows.map((row) => ({
      userId: row.user_id,
      userName: row.user_name,
      points: row.points,
      quizzesCompleted: row.quizzes_completed,
      streak: streakFor(row.user_id),
    })),
    allTimeLeaderboard: allTimeRows.map((row) => ({
      userId: row.user_id,
      userName: row.user_name,
      points: row.points,
      quizzesCompleted: row.quizzes_completed,
      streak: streakFor(row.user_id),
    })),
  };
}

async function notifyGroupMembers(
  groupId: string,
  excludeUserId: string,
  type: string,
  title: string,
  body: string,
): Promise<void> {
  await query(
    `INSERT INTO notifications (user_id, group_id, type, title, body)
     SELECT u.id, $1, $3, $4, $5
     FROM group_members gm
     JOIN users u ON u.id = gm.user_id
     WHERE gm.group_id = $1 AND u.id <> $2`,
    [groupId, excludeUserId, type, title, body],
  );
}

async function getQuizRow(groupId: string, quizId: string): Promise<QuizRow> {
  const { rows } = await query<QuizRow>(
    `SELECT id, group_id, created_by, deck_id, title, question_count, status,
            current_question, started_at, finished_at, settings
     FROM quiz_sessions
     WHERE id = $1 AND group_id = $2`,
    [quizId, groupId],
  );
  const quiz = rows[0];
  if (!quiz) {
    throw new AppError(404, 'QUIZ_NOT_FOUND', 'Quiz not found');
  }
  return quiz;
}

function mapQuizStateQuiz(row: QuizRow, userId: string): QuizState['quiz'] {
  return {
    id: row.id,
    title: row.title,
    status: row.status as QuizState['quiz']['status'],
    deckId: row.deck_id,
    questionCount: row.question_count,
    currentQuestion: row.current_question,
    startedAt: row.started_at?.toISOString() ?? null,
    finishedAt: row.finished_at?.toISOString() ?? null,
    createdBy: row.created_by,
    isHost: row.created_by === userId,
    settings: normalizeQuizSettings(row.settings),
  };
}

async function getLeaderboard(groupId: string, quizId: string) {
  const { rows } = await query<QuizLeaderboardRow>(
    `SELECT u.id AS user_id,
            u.name AS user_name,
            COALESCE(SUM(a.points), 0)::int AS score,
            COUNT(a.id) FILTER (WHERE a.is_correct)::int AS correct_count,
            COUNT(a.id)::int AS answered_count
     FROM group_members gm
     JOIN users u ON u.id = gm.user_id
     LEFT JOIN quiz_answers a ON a.quiz_session_id = $1 AND a.user_id = gm.user_id
     WHERE gm.group_id = $2
     GROUP BY u.id, u.name
     ORDER BY score DESC, correct_count DESC, u.name ASC`,
    [quizId, groupId],
  );
  return rows.map((row) => ({
    userId: row.user_id,
    userName: row.user_name,
    score: row.score,
    correctCount: row.correct_count,
    answeredCount: row.answered_count,
  }));
}

interface QuizLeaderboardRow {
  user_id: string;
  user_name: string;
  score: number;
  correct_count: number;
  answered_count: number;
}

function mapReviewAnswer(row: ReviewAnswerRow): QuizReviewAnswer {
  return {
    userId: row.user_id,
    userName: row.user_name,
    selectedOption: row.selected_option,
    isCorrect: row.is_correct,
    points: row.points,
    responseTimeMs: row.response_time_ms,
  };
}

function emptyReviewAnswer(userId: string, userName: string): QuizReviewAnswer {
  return {
    userId,
    userName,
    selectedOption: null,
    isCorrect: false,
    points: 0,
    responseTimeMs: 0,
  };
}

async function getQuizReview(
  quizId: string,
  userId: string,
  memberRows: MemberRow[],
): Promise<QuizReview> {
  const { rows: questionRows } = await query<ReviewQuestionRow>(
    `SELECT q.id, q.question_index, q.prompt, q.correct_answer, q.options,
            q.correct_option, q.card_id, q.source_type,
            CASE WHEN q.source_type = 'custom' THEN q.prompt ELSE c.front END AS source_front,
            CASE WHEN q.source_type = 'custom' THEN q.correct_answer ELSE c.back END AS source_back
     FROM quiz_questions q
     LEFT JOIN cards c ON c.id = q.card_id
     WHERE q.quiz_session_id = $1
     ORDER BY q.question_index ASC`,
    [quizId],
  );

  const { rows: answerRows } = await query<ReviewAnswerRow>(
    `SELECT a.question_id, a.user_id, u.name AS user_name, a.selected_option,
            a.is_correct, a.points, a.response_time_ms
     FROM quiz_answers a
     JOIN users u ON u.id = a.user_id
     WHERE a.quiz_session_id = $1`,
    [quizId],
  );

  const { rows: missesDeck } = await query<{ id: string }>(
    `SELECT id
     FROM decks
     WHERE user_id = $1 AND name = $2
     ORDER BY created_at DESC
     LIMIT 1`,
    [userId, MISSES_DECK_NAME],
  );

  const addedKeys = new Set<string>();
  if (missesDeck[0]) {
    const { rows: targetCards } = await query<{ front: string; back: string }>(
      `SELECT front, back
       FROM cards
       WHERE deck_id = $1`,
      [missesDeck[0].id],
    );
    for (const card of targetCards) {
      addedKeys.add(cardKey(card.front, card.back));
    }
  }

  const answersByQuestion = new Map<string, ReviewAnswerRow[]>();
  for (const row of answerRows) {
    const list = answersByQuestion.get(row.question_id) ?? [];
    list.push(row);
    answersByQuestion.set(row.question_id, list);
  }

  const questions = questionRows.map((question) => {
    const questionAnswers = answersByQuestion.get(question.id) ?? [];
    const yourRow = questionAnswers.find((row) => row.user_id === userId);
    const yourAnswer = yourRow ? mapReviewAnswer(yourRow) : null;

    const answers = memberRows.map((member) => {
      const row = questionAnswers.find((answer) => answer.user_id === member.user_id);
      return row ? mapReviewAnswer(row) : emptyReviewAnswer(member.user_id, member.user_name);
    });

    const missed = !yourAnswer || !yourAnswer.isCorrect;
    let addedToQuizMisses = false;
    if (
      missed &&
      question.card_id !== null &&
      question.source_front !== null &&
      question.source_back !== null
    ) {
      addedToQuizMisses = addedKeys.has(
        cardKey(question.source_front, question.source_back),
      );
    }

    return {
      id: question.id,
      index: question.question_index,
      prompt: question.prompt,
      options: question.options,
      correctOption: question.correct_option,
      correctAnswer: question.correct_answer,
      yourAnswer,
      answers,
      missedCardId: missed ? question.card_id : null,
      addedToQuizMisses,
      sourceType: question.source_type,
    };
  });

  const missedQuestions = questions.filter(
    (question) => question.yourAnswer === null || !question.yourAnswer.isCorrect,
  );

  return {
    questions,
    missedCount: missedQuestions.length,
    missedCardIds: [
      ...new Set(
        missedQuestions
          .map((question) => question.missedCardId)
          .filter((cardId): cardId is string => cardId !== null),
      ),
    ],
    allMissesAdded:
      missedQuestions.length === 0 ||
      missedQuestions.every((question) => question.addedToQuizMisses),
  };
}

function buildLiveTeams(
  teamRows: QuizTeamMemberRow[],
  memberRows: QuizMemberRow[],
  leaderboard: QuizLeaderboardEntry[],
): QuizTeam[] {
  const memberIdsByTeam = new Map<string, string[]>();
  for (const row of teamRows) {
    const memberIds = memberIdsByTeam.get(row.team_key) ?? [];
    memberIds.push(row.user_id);
    memberIdsByTeam.set(row.team_key, memberIds);
  }

  return [...memberIdsByTeam.entries()].map(([teamKey, memberIds]) => {
    const members = memberRows.filter((member) =>
      memberIds.includes(member.user_id),
    );
    const scores = memberIds
      .map((userId) => leaderboard.find((entry) => entry.userId === userId))
      .filter((entry): entry is QuizLeaderboardEntry => entry !== undefined);
    return {
      id: teamKey,
      name: teamKey.startsWith('team-')
        ? `Team ${teamKey.slice('team-'.length)}`
        : teamKey,
      memberIds,
      memberNames: members.map((member) => member.user_name),
      score: scores.reduce((total, entry) => total + entry.score, 0),
      correctCount: scores.reduce((total, entry) => total + entry.correctCount, 0),
      answeredCount: scores.reduce(
        (total, entry) => total + entry.answeredCount,
        0,
      ),
    };
  });
}

async function getQuizState(
  groupId: string,
  quizId: string,
  userId: string,
): Promise<QuizState> {
  await assertGroupMember(groupId, userId);
  const quiz = await getQuizRow(groupId, quizId);
  const [{ rows: memberRows }, leaderboard, { rows: teamRows }] =
    await Promise.all([
      query<QuizMemberRow>(
        `SELECT gm.user_id, u.name AS user_name, gm.role, gm.joined_at,
                gm.last_seen_at,
                EXISTS (
                  SELECT 1 FROM quiz_ready_states r
                  WHERE r.quiz_id = $2 AND r.user_id = gm.user_id
                ) AS is_ready
         FROM group_members gm
         JOIN users u ON u.id = gm.user_id
         WHERE gm.group_id = $1
         ORDER BY (gm.role = 'owner') DESC, gm.joined_at ASC`,
        [groupId, quizId],
      ),
      getLeaderboard(groupId, quizId),
      query<QuizTeamMemberRow>(
        `SELECT team_key, user_id
         FROM quiz_teams
         WHERE quiz_session_id = $1
         ORDER BY team_key, user_id`,
        [quizId],
      ),
    ]);

  const settings = normalizeQuizSettings(quiz.settings);
  const leaderboardVisible = quiz.status === 'finished' || !settings.hideLeaderboard;
  const teams = settings.teamsEnabled
    ? buildLiveTeams(teamRows, memberRows, leaderboard)
    : [];

  const base = {
    quiz: mapQuizStateQuiz(quiz, userId),
    you: userId,
    members: memberRows.map((row) => ({
      userId: row.user_id,
      userName: row.user_name,
      ready: row.is_ready,
      lastSeenAt: row.last_seen_at?.toISOString() ?? null,
    })),
    leaderboard: leaderboardVisible ? leaderboard : [],
    leaderboardVisible,
    teams,
    revealAt: null,
  };

  const review = quiz.status === 'finished'
    ? await getQuizReview(quizId, userId, memberRows)
    : null;

  if (quiz.status !== 'active') {
    return {
      ...base,
      review,
      question: null,
      correctAnswer: null,
      allAnswered: false,
      myAnswer: null,
      currentAnswers: [],
      timerEndsAt: null,
      revealAt: null,
    };
  }

  const { rows: currentRows } = await query<QuizQuestionRow>(
    `SELECT id, quiz_session_id, question_index, prompt, correct_answer, options,
            correct_option, card_id, opens_at
     FROM quiz_questions
     WHERE quiz_session_id = $1 AND question_index = $2`,
    [quizId, quiz.current_question],
  );
  const current = currentRows[0];
  if (!current) {
    throw new AppError(409, 'QUIZ_NOT_ACTIVE', 'This quiz is no longer accepting answers');
  }

  const [{ rows: answerRows }, { rows: myAnswerRows }, { rows: lastAnswerRows }] =
    await Promise.all([
      query<QuizAnswerRow>(
        `SELECT a.question_id, a.user_id, u.name AS user_name, a.selected_option,
                a.is_correct, a.points, a.response_time_ms
         FROM quiz_answers a
         JOIN users u ON u.id = a.user_id
         WHERE a.quiz_session_id = $1 AND a.question_id = $2
         ORDER BY u.name ASC`,
        [quizId, current.id],
      ),
      query<QuizAnswerRow>(
        `SELECT a.question_id, a.user_id, u.name AS user_name, a.selected_option,
                a.is_correct, a.points, a.response_time_ms
         FROM quiz_answers a
         JOIN users u ON u.id = a.user_id
         WHERE a.quiz_session_id = $1 AND a.question_id = $2 AND a.user_id = $3`,
        [quizId, current.id, userId],
      ),
      query<{ last_answer_at: Date | null }>(
        `SELECT MAX(created_at) AS last_answer_at
         FROM quiz_answers
         WHERE quiz_session_id = $1 AND question_id = $2`,
        [quizId, current.id],
      ),
    ]);

  const myAnswerRowData = myAnswerRows[0];
  const allAnswered = answerRows.length >= memberRows.length;
  const lastAnswerAt = lastAnswerRows[0]?.last_answer_at ?? null;
  const revealAt =
    allAnswered && settings.revealDelaySeconds && lastAnswerAt
      ? new Date(
          lastAnswerAt.getTime() + settings.revealDelaySeconds * 1000,
        ).toISOString()
      : null;

  return {
    ...base,
    review,
    question: mapQuizQuestion(current),
    correctAnswer: allAnswered ? current.correct_answer : null,
    allAnswered,
    myAnswer: myAnswerRowData
      ? {
          questionId: myAnswerRowData.question_id,
          selectedOption: myAnswerRowData.selected_option,
          isCorrect: myAnswerRowData.is_correct,
          points: myAnswerRowData.points,
        }
      : null,
    currentAnswers: answerRows.map(mapAnswer),
    timerEndsAt:
      settings.timerSeconds && current.opens_at
        ? new Date(
            current.opens_at.getTime() + settings.timerSeconds * 1000,
          ).toISOString()
        : null,
    revealAt,
  };
}

async function createGroupWithOwner(name: string, userId: string): Promise<GroupRow> {
  for (let attempt = 0; attempt < 3; attempt += 1) {
    const inviteCode = generateInviteCode();
    try {
      return await withTransaction(async (client) => {
        const { rows } = await client.query<GroupRow>(
          `INSERT INTO groups (name, invite_code, created_by)
           VALUES ($1, $2, $3)
           RETURNING id, name, invite_code, created_by, created_at`,
          [name, inviteCode, userId],
        );
        const group = rows[0];
        if (!group) {
          throw new AppError(500, 'GROUP_CREATE_FAILED', 'Could not create group');
        }
        await client.query(
          `INSERT INTO group_members (group_id, user_id, role)
           VALUES ($1, $2, 'owner')`,
          [group.id, userId],
        );
        return group;
      });
    } catch (error) {
      const code = (error as { code?: string }).code;
      if (code === '23505' && attempt < 2) continue;
      throw error;
    }
  }
  throw new AppError(500, 'GROUP_CREATE_FAILED', 'Could not create group');
}

export const groupsRouter = Router();
groupsRouter.use(requireAuth);

groupsRouter.get('/', async (req, res) => {
  const { rows } = await query<GroupSummaryRow>(
    `SELECT g.id, g.name, m.role AS my_role, g.created_at,
            (SELECT COUNT(*)::int FROM group_members gm WHERE gm.group_id = g.id) AS member_count
     FROM groups g
     JOIN group_members m ON m.group_id = g.id AND m.user_id = $1
     ORDER BY g.created_at DESC`,
    [req.user!.id],
  );
  res.json({ groups: rows.map(mapSummary) });
});

groupsRouter.post(
  '/',
  validateBody(createGroupSchema),
  async (req, res) => {
    const group = await createGroupWithOwner(req.body.name, req.user!.id);
    res.status(201).json(await getGroupDetail(group.id, req.user!.id));
  },
);

// Must stay before /:groupId.
groupsRouter.post('/join', validateBody(joinGroupSchema), async (req, res) => {
  const { rows } = await query<GroupRow>(
    `SELECT id, name, invite_code, created_by, created_at
     FROM groups
     WHERE invite_code = $1`,
    [req.body.inviteCode],
  );
  const group = rows[0];
  if (!group) {
    throw new AppError(404, 'GROUP_NOT_FOUND', 'Invalid invite code');
  }

  const existing = await query<{ user_id: string }>(
    'SELECT user_id FROM group_members WHERE group_id = $1 AND user_id = $2',
    [group.id, req.user!.id],
  );
  if (existing.rows.length === 0) {
    try {
      await query(
        `INSERT INTO group_members (group_id, user_id, role)
         VALUES ($1, $2, 'member')`,
        [group.id, req.user!.id],
      );
      await notifyGroupMembers(
        group.id,
        req.user!.id,
        'member_joined',
        'New member',
        `Someone joined ${group.name}.`,
      );
    } catch (error) {
      if ((error as { code?: string }).code !== '23505') throw error;
    }
  }

  res.status(201).json(await getGroupDetail(group.id, req.user!.id));
});

groupsRouter.get('/:groupId', async (req, res) => {
  const groupId = requireUuid(req.params.groupId, 'group id');
  res.json(await getGroupDetail(groupId, req.user!.id));
});

groupsRouter.delete('/:groupId/leave', async (req, res) => {
  const groupId = requireUuid(req.params.groupId, 'group id');
  const userId = req.user!.id;

  const membership = await query<{ role: string }>(
    'SELECT role FROM group_members WHERE group_id = $1 AND user_id = $2',
    [groupId, userId],
  );
  if (membership.rows.length === 0) {
    throw new AppError(404, 'GROUP_NOT_FOUND', 'Group not found');
  }

  await withTransaction(async (client) => {
    let nextOwnerId: string | null = null;

    if (membership.rows[0]!.role === 'owner') {
      const { rows } = await client.query<{ user_id: string }>(
        `SELECT user_id
         FROM group_members
         WHERE group_id = $1 AND user_id <> $2
         ORDER BY joined_at ASC
         LIMIT 1`,
        [groupId, userId],
      );

      if (rows.length === 0) {
        await client.query('DELETE FROM groups WHERE id = $1', [groupId]);
      } else {
        nextOwnerId = rows[0]!.user_id;
        await client.query(
          `UPDATE group_members
           SET role = 'owner'
           WHERE group_id = $1 AND user_id = $2`,
          [groupId, nextOwnerId],
        );

        const { rows: hostedQuizzes } = await client.query<{ id: string }>(
          `SELECT id
           FROM quiz_sessions
           WHERE group_id = $1 AND created_by = $2
             AND status IN ('lobby', 'active')`,
          [groupId, userId],
        );
        for (const quiz of hostedQuizzes) {
          await client.query(
            `UPDATE quiz_sessions
             SET created_by = $2
             WHERE id = $1`,
            [quiz.id, nextOwnerId],
          );
        }
      }
    }

    await client.query(
      'DELETE FROM group_members WHERE group_id = $1 AND user_id = $2',
      [groupId, userId],
    );
  });

  res.json({ left: true });
});

groupsRouter.get('/:groupId/quizzes', async (req, res) => {
  const groupId = requireUuid(req.params.groupId, 'group id');
  await assertGroupMember(groupId, req.user!.id);
  const { rows } = await query<GroupQuizRow>(
    `SELECT q.id, q.title, q.status, q.deck_id, q.question_count, q.current_question,
            q.created_by, u.name AS host_name,
            (SELECT COUNT(DISTINCT a.user_id)::int
             FROM quiz_answers a
             WHERE a.quiz_session_id = q.id) AS participant_count,
            (SELECT COALESCE(MAX(total), 0)::int
             FROM (
               SELECT SUM(a2.points) AS total
               FROM quiz_answers a2
               WHERE a2.quiz_session_id = q.id
               GROUP BY a2.user_id
             ) totals) AS top_score,
            q.created_at, q.started_at, q.finished_at
     FROM quiz_sessions q
     JOIN users u ON u.id = q.created_by
     WHERE q.group_id = $1
     ORDER BY q.created_at DESC`,
    [groupId],
  );
  res.json({ quizzes: rows.map(mapQuiz) });
});

interface GroupQuestionBankRow {
  id: string;
  prompt: string;
  options: string[];
  correct_option: number;
  created_by: string;
  created_at: Date;
}

groupsRouter.get(
  '/:groupId/question-bank',
  async (req, res) => {
    const groupId = requireUuid(req.params.groupId, 'group id');
    await assertGroupMember(groupId, req.user!.id);
    const { rows } = await query<GroupQuestionBankRow>(
      `SELECT id, prompt, options, correct_option, created_by, created_at
       FROM group_question_bank
       WHERE group_id = $1
       ORDER BY created_at DESC`,
      [groupId],
    );
    res.json({
      questions: rows.map((row) => ({
        id: row.id,
        prompt: row.prompt,
        options: row.options,
        correctOption: row.correct_option,
        createdBy: row.created_by,
        createdAt: row.created_at.toISOString(),
      })),
    });
  },
);

groupsRouter.post(
  '/:groupId/question-bank',
  validateBody(createQuestionBankSchema),
  async (req, res) => {
    const groupId = requireUuid(req.params.groupId, 'group id');
    const userId = req.user!.id;
    const group = await assertGroupMember(groupId, userId);
    if (group.created_by !== userId) {
      throw new AppError(403, 'HOST_ONLY', 'Only the group owner can add bank questions');
    }
    const { rows } = await query<GroupQuestionBankRow>(
      `INSERT INTO group_question_bank
         (group_id, created_by, prompt, options, correct_option)
       VALUES ($1, $2, $3, $4::jsonb, $5)
       RETURNING id, prompt, options, correct_option, created_by, created_at`,
      [groupId, userId, req.body.prompt, JSON.stringify(req.body.options), req.body.correctOption],
    );
    const row = rows[0];
    if (!row) throw new AppError(500, 'BANK_INSERT_FAILED', 'Could not add bank question');
    res.status(201).json({
      question: {
        id: row.id,
        prompt: row.prompt,
        options: row.options,
        correctOption: row.correct_option,
        createdBy: row.created_by,
        createdAt: row.created_at.toISOString(),
      },
    });
  },
);

groupsRouter.delete(
  '/:groupId/question-bank/:itemId',
  async (req, res) => {
    const groupId = requireUuid(req.params.groupId, 'group id');
    const itemId = requireUuid(req.params.itemId, 'question bank item id');
    const userId = req.user!.id;
    const group = await assertGroupMember(groupId, userId);
    if (group.created_by !== userId) {
      throw new AppError(403, 'HOST_ONLY', 'Only the group owner can delete bank questions');
    }
    const { rowCount } = await query(
      'DELETE FROM group_question_bank WHERE id = $1 AND group_id = $2',
      [itemId, groupId],
    );
    if (!rowCount) throw new AppError(404, 'BANK_QUESTION_NOT_FOUND', 'Bank question not found');
    res.status(204).send();
  },
);

groupsRouter.post(
  '/:groupId/quizzes',
  validateBody(createQuizSchema),
  async (req, res) => {
    const groupId = requireUuid(req.params.groupId, 'group id');
    const userId = req.user!.id;
    await assertGroupMember(groupId, userId);

    const deckId = req.body.deckId as string | undefined;
    const customQuestions = req.body.customQuestions as
      | Array<{ prompt: string; options: string[]; correctOption: number }>
      | undefined;
    const bankQuestionIds = req.body.bankQuestionIds as string[] | undefined;
    const settings = normalizeQuizSettings(
      req.body.settings as Partial<QuizSettings> | undefined,
    );
    const hasDeck = Boolean(deckId);
    const hasCustom = Boolean(customQuestions?.length);
    const hasBank = Boolean(bankQuestionIds?.length);
    const customCount = customQuestions?.length ?? 0;
    const requestedCount = hasBank
      ? bankQuestionIds!.length
      : hasDeck
        ? (req.body.questionCount ?? (hasCustom ? customCount : 5))
        : (customCount || req.body.questionCount || 5);
    const deckCount = hasDeck ? requestedCount - customCount : 0;

    if (hasBank && (hasDeck || hasCustom)) {
      throw new AppError(
        400,
        'INVALID_QUIZ',
        'Bank questions cannot be combined with a deck or custom questions',
      );
    }

    if (hasDeck && hasCustom && deckCount < 1) {
      throw new AppError(
        400,
        'INVALID_QUIZ',
        'Mixed quizzes need at least one deck question',
      );
    }
    if (hasDeck && hasCustom && (req.body.questionCount ?? customCount) < customCount) {
      throw new AppError(
        400,
        'INVALID_QUIZ',
        'Mixed quiz total cannot be smaller than the custom question count',
      );
    }

    let questions: NewQuizQuestion[];
    let deckName: string | null = null;
    let sessionDeckId: string | null = null;

    if (hasBank) {
      const { rows: bankRows } = await query<GroupQuestionBankRow>(
        `SELECT id, prompt, options, correct_option
         FROM group_question_bank
         WHERE group_id = $1 AND id = ANY($2::uuid[])`,
        [groupId, bankQuestionIds!],
      );
      if (bankRows.length !== bankQuestionIds!.length) {
        throw new AppError(
          404,
          'BANK_QUESTION_NOT_FOUND',
          'One or more question bank items were not found',
        );
      }
      questions = bankRows.map((row, index) => ({
        index,
        prompt: row.prompt,
        correctAnswer: row.options[row.correct_option]!,
        options: row.options,
        correctOption: row.correct_option,
        cardId: null,
        sourceType: 'custom',
      }));
    } else if (hasCustom) {
      questions = customQuestions!.map((question, index) => ({
        index,
        prompt: question.prompt,
        correctAnswer: question.options[question.correctOption]!,
        options: question.options,
        correctOption: question.correctOption,
        cardId: null,
        sourceType: 'custom',
      }));
    } else {
      questions = [];
    }

    if (hasDeck && !hasBank) {
      if (!deckId) {
        throw new AppError(
          400,
          'INVALID_QUIZ',
          'Provide a deck or at least one custom question',
        );
      }

      const { rows: deckRows } = await query<{ id: string; name: string }>(
        'SELECT id, name FROM decks WHERE id = $1 AND user_id = $2',
        [deckId, userId],
      );
      const deck = deckRows[0];
      if (!deck) {
        throw new AppError(404, 'DECK_NOT_FOUND', 'Deck not found');
      }

      const { rows: cardRows } = await query<CardRow>(
        'SELECT id, front, back FROM cards WHERE deck_id = $1 ORDER BY random()',
        [deckId],
      );
      if (cardRows.length < deckCount) {
        throw new AppError(
          400,
          'DECK_TOO_SMALL',
          `This deck has ${cardRows.length} cards; it needs at least ${deckCount} for this quiz`,
        );
      }

      const { rows: poolRows } = await query<{ back: string }>(
        `SELECT DISTINCT c.back
         FROM cards c
         JOIN decks d ON d.id = c.deck_id
         JOIN group_members gm ON gm.user_id = d.user_id AND gm.group_id = $1`,
        [groupId],
      );
      const pool = [...new Set(poolRows.map((row) => row.back))];

      if (pool.length < 4) {
        throw new AppError(
          400,
          'NOT_ENOUGH_ANSWERS',
          'The group needs at least 4 distinct card backs to make multiple-choice questions',
        );
      }

      const selectedCards = shuffle(cardRows).slice(0, deckCount);
      questions.push(
        ...selectedCards.map((card, index) => {
          const distractors = shuffle(pool.filter((back) => back !== card.back))
            .slice(0, 3)
            .map((back) => back);
          const options = shuffle([card.back, ...distractors]);
          return {
            index,
            prompt: card.front,
            correctAnswer: card.back,
            options,
            correctOption: options.indexOf(card.back),
            cardId: card.id,
            sourceType: 'card' as const,
          };
        }),
      );
      deckName = deck.name;
      if (!hasCustom) sessionDeckId = deckId;
    }

    if (questions.length === 0) {
      throw new AppError(400, 'INVALID_QUIZ', 'Provide a deck or custom questions');
    }

    questions = applyQuizSettings(questions, settings);
    questions = questions.map((question, index) => ({ ...question, index }));

    const title =
      req.body.title?.trim() ||
      (hasDeck
        ? hasCustom
          ? `${deckName} + custom quiz`
          : `${deckName} quiz`
        : 'Custom quiz');
    const finalQuestionCount = questions.length;

    const created = await withTransaction(async (client) => {
      const { rows } = await client.query<QuizRow>(
        `INSERT INTO quiz_sessions
           (group_id, created_by, deck_id, title, question_count, status, current_question, settings)
         VALUES ($1, $2, $3, $4, $5, 'lobby', 0, $6::jsonb)
         RETURNING id, group_id, created_by, deck_id, title, question_count,
                   status, current_question, started_at, finished_at, settings`,
        [groupId, userId, sessionDeckId, title, finalQuestionCount, JSON.stringify(settings)],
      );
      const quiz = rows[0];
      if (!quiz) {
        throw new AppError(500, 'QUIZ_CREATE_FAILED', 'Could not create quiz');
      }

      for (const question of questions) {
        await client.query(
          `INSERT INTO quiz_questions
             (quiz_session_id, question_index, prompt, correct_answer, options, correct_option, card_id, source_type)
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`,
          [
            quiz.id,
            question.index,
            question.prompt,
            question.correctAnswer,
            question.options,
            question.correctOption,
            question.cardId,
            question.sourceType,
          ],
        );
      }

      return quiz;
    });

    const { rows } = await query<GroupQuizRow>(
      `SELECT q.id, q.title, q.status, q.deck_id, q.question_count, q.current_question,
              q.created_by, u.name AS host_name, 0 AS answered_count,
              q.created_at, q.started_at, q.finished_at
       FROM quiz_sessions q
       JOIN users u ON u.id = q.created_by
       WHERE q.id = $1`,
      [created.id],
    );
    const quizRow = rows[0];
    if (!quizRow) {
      throw new AppError(500, 'QUIZ_CREATE_FAILED', 'Could not load quiz');
    }

    res.status(201).json({ quiz: mapQuiz(quizRow) });
  },
);

groupsRouter.post(
  '/:groupId/quizzes/:quizId/template',
  validateBody(createTemplateSchema),
  async (req, res) => {
    const groupId = requireUuid(req.params.groupId, 'group id');
    const quizId = requireUuid(req.params.quizId, 'quiz id');
    const userId = req.user!.id;
    await assertGroupMember(groupId, userId);
    const quiz = await getQuizRow(groupId, quizId);

    const { rows } = await query<QuizTemplateQuestionRow>(
      `SELECT source_type, card_id, prompt, options, correct_option
       FROM quiz_questions
       WHERE quiz_session_id = $1
       ORDER BY question_index ASC`,
      [quizId],
    );

    const questions: QuizTemplateQuestion[] = rows.map((row) => ({
      sourceType: row.source_type,
      cardId: row.card_id,
      prompt: row.prompt,
      options: row.options,
      correctOption: row.correct_option,
    }));

    const { rows: templateRows } = await query<QuizTemplateRow>(
      `INSERT INTO quiz_templates (created_by, name, questions, settings)
       VALUES ($1, $2, $3::jsonb, $4::jsonb)
       RETURNING id, name, questions, settings, created_at`,
      [
        userId,
        req.body.name,
        JSON.stringify(questions),
        JSON.stringify(normalizeQuizSettings(quiz.settings)),
      ],
    );

    const template = templateRows[0];
    if (!template) {
      throw new AppError(500, 'TEMPLATE_CREATE_FAILED', 'Could not create template');
    }

    res.status(201).json({ template: mapQuizTemplate(template) });
  },
);

groupsRouter.post(
  '/:groupId/quizzes/:quizId/replay',
  async (req, res) => {
    const groupId = requireUuid(req.params.groupId, 'group id');
    const quizId = requireUuid(req.params.quizId, 'quiz id');
    const userId = req.user!.id;
    await assertGroupMember(groupId, userId);

    const quiz = await getQuizRow(groupId, quizId);
    if (quiz.status !== 'finished') {
      throw new AppError(409, 'INVALID_STATE', 'Only finished quizzes can be replayed');
    }
    if (quiz.created_by !== userId) {
      throw new AppError(403, 'NOT_HOST', 'Only the quiz host can create a replay');
    }

    const { rows } = await query<QuizQuestionRow>(
      `SELECT source_type, card_id, prompt, correct_answer, options, correct_option
       FROM quiz_questions
       WHERE quiz_session_id = $1
       ORDER BY question_index ASC`,
      [quizId],
    );
    if (rows.length === 0) {
      throw new AppError(409, 'QUIZ_HAS_QUESTIONS', 'This quiz has no questions to replay');
    }

    const created = await withTransaction(async (client) => {
      const { rows: quizRows } = await client.query<QuizRow>(
        `INSERT INTO quiz_sessions
           (group_id, created_by, deck_id, title, question_count, status, current_question, settings)
         VALUES ($1, $2, NULL, $3, $4, 'lobby', 0, $5::jsonb)
         RETURNING id, group_id, created_by, deck_id, title, question_count,
                   status, current_question, started_at, finished_at, settings`,
        [
          groupId,
          userId,
          `${quiz.title} (again)`,
          rows.length,
          JSON.stringify(normalizeQuizSettings(quiz.settings)),
        ],
      );
      const createdQuiz = quizRows[0];
      if (!createdQuiz) {
        throw new AppError(500, 'QUIZ_CREATE_FAILED', 'Could not create replay quiz');
      }

      for (const [index, question] of rows.entries()) {
        await client.query(
          `INSERT INTO quiz_questions
             (quiz_session_id, question_index, prompt, correct_answer, options,
              correct_option, card_id, source_type)
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`,
          [
            createdQuiz.id,
            index,
            question.prompt,
            question.correct_answer,
            question.options,
            question.correct_option,
            question.card_id,
            question.source_type,
          ],
        );
      }

      return createdQuiz;
    });

    const { rows: quizRows } = await query<GroupQuizRow>(
      `SELECT q.id, q.title, q.status, q.deck_id, q.question_count, q.current_question,
              q.created_by, u.name AS host_name, 0 AS answered_count,
              0 AS participant_count, 0 AS top_score,
              q.created_at, q.started_at, q.finished_at
       FROM quiz_sessions q
       JOIN users u ON u.id = q.created_by
       WHERE q.id = $1`,
      [created.id],
    );
    const quizRow = quizRows[0];
    if (!quizRow) {
      throw new AppError(500, 'QUIZ_CREATE_FAILED', 'Could not load replay quiz');
    }

    res.status(201).json({ quiz: mapQuiz(quizRow) });
  },
);

groupsRouter.get('/:groupId/templates', async (req, res) => {
  const groupId = requireUuid(req.params.groupId, 'group id');
  await assertGroupMember(groupId, req.user!.id);

  const { rows } = await query<QuizTemplateRow>(
    `SELECT id, name, questions, settings, created_at
     FROM quiz_templates
     WHERE created_by = $1
     ORDER BY created_at DESC`,
    [req.user!.id],
  );

  res.json({ templates: rows.map(mapQuizTemplate) });
});

groupsRouter.post('/:groupId/templates/:templateId/use', async (req, res) => {
  const groupId = requireUuid(req.params.groupId, 'group id');
  const templateId = requireUuid(req.params.templateId, 'template id');
  const userId = req.user!.id;
  await assertGroupMember(groupId, userId);

  const { rows } = await query<QuizTemplateRow>(
    `SELECT id, name, questions, settings, created_at
     FROM quiz_templates
     WHERE id = $1 AND created_by = $2`,
    [templateId, userId],
  );
  const template = rows[0];
  if (!template) {
    throw new AppError(404, 'TEMPLATE_NOT_FOUND', 'Template not found');
  }

  const questions = parseTemplateQuestions(template.questions);
  const cardIds = questions
    .filter((question) => question.sourceType === 'card' && question.cardId !== null)
    .map((question) => question.cardId as string);
  const { rows: cardRows } = await query<{ id: string }>(
    'SELECT id FROM cards WHERE id = ANY($1::uuid[])',
    [cardIds],
  );
  const availableCards = new Set(cardRows.map((row) => row.id));

  const created = await withTransaction(async (client) => {
    const { rows } = await client.query<QuizRow>(
      `INSERT INTO quiz_sessions
         (group_id, created_by, deck_id, title, question_count, status, current_question, settings)
       VALUES ($1, $2, NULL, $3, $4, 'lobby', 0, $5::jsonb)
       RETURNING id, group_id, created_by, deck_id, title, question_count,
                 status, current_question, started_at, finished_at, settings`,
      [groupId, userId, template.name, questions.length, JSON.stringify(normalizeQuizSettings(template.settings))],
    );
    const quiz = rows[0];
    if (!quiz) {
      throw new AppError(500, 'QUIZ_CREATE_FAILED', 'Could not create quiz');
    }

    for (const [index, question] of questions.entries()) {
      const cardId =
        question.sourceType === 'card' &&
        question.cardId !== null &&
        availableCards.has(question.cardId)
          ? question.cardId
          : null;
      const sourceType: QuizQuestionSource = cardId ? 'card' : 'custom';

      await client.query(
        `INSERT INTO quiz_questions
           (quiz_session_id, question_index, prompt, correct_answer, options, correct_option, card_id, source_type)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`,
        [
          quiz.id,
          index,
          question.prompt,
          question.options[question.correctOption]!,
          question.options,
          question.correctOption,
          cardId,
          sourceType,
        ],
      );
    }

    return quiz.id;
  });

  const { rows: quizRows } = await query<GroupQuizRow>(
    `SELECT q.id, q.title, q.status, q.deck_id, q.question_count, q.current_question,
            q.created_by, u.name AS host_name, 0 AS answered_count,
            q.created_at, q.started_at, q.finished_at
     FROM quiz_sessions q
     JOIN users u ON u.id = q.created_by
     WHERE q.id = $1`,
    [created],
  );
  const quizRow = quizRows[0];
  if (!quizRow) {
    throw new AppError(500, 'QUIZ_CREATE_FAILED', 'Could not load quiz');
  }

  res.status(201).json({ quiz: mapQuiz(quizRow) });
});

groupsRouter.post('/:groupId/quizzes/:quizId/ready', async (req, res) => {
  const groupId = requireUuid(req.params.groupId, 'group id');
  const quizId = requireUuid(req.params.quizId, 'quiz id');
  const userId = req.user!.id;
  await assertGroupMember(groupId, userId);
  const quiz = await getQuizRow(groupId, quizId);
  if (quiz.status !== 'lobby') {
    throw new AppError(409, 'INVALID_STATE', 'Ready is only available in the lobby');
  }

  await query(
    `INSERT INTO quiz_ready_states (quiz_id, user_id)
     VALUES ($1, $2)
     ON CONFLICT (quiz_id, user_id) DO UPDATE SET ready_at = NOW()`,
    [quizId, userId],
  );
  await query(
    `UPDATE group_members SET last_seen_at = NOW()
     WHERE group_id = $1 AND user_id = $2`,
    [groupId, userId],
  );

  const { rows: readinessRows } = await query<{ total: number; ready: number }>(
    `SELECT COUNT(*)::int AS total,
            COUNT(DISTINCT CASE WHEN r.user_id IS NOT NULL THEN gm.user_id END)::int AS ready
     FROM group_members gm
     LEFT JOIN quiz_ready_states r
       ON r.quiz_id = $2 AND r.user_id = gm.user_id
     WHERE gm.group_id = $1`,
    [groupId, quizId],
  );
  const readiness = readinessRows[0];
  if (!readiness) {
    throw new AppError(500, 'READY_COUNT_FAILED', 'Could not read readiness');
  }

  res.json({
    ready: true,
    readyCount: readiness.ready,
    memberCount: readiness.total,
  });
});

groupsRouter.delete('/:groupId/quizzes/:quizId/ready', async (req, res) => {
  const groupId = requireUuid(req.params.groupId, 'group id');
  const quizId = requireUuid(req.params.quizId, 'quiz id');
  const userId = req.user!.id;
  await assertGroupMember(groupId, userId);
  const quiz = await getQuizRow(groupId, quizId);
  if (quiz.status !== 'lobby') {
    throw new AppError(409, 'INVALID_STATE', 'Ready is only available in the lobby');
  }

  await query(
    'DELETE FROM quiz_ready_states WHERE quiz_id = $1 AND user_id = $2',
    [quizId, userId],
  );

  const { rows: readinessRows } = await query<{ total: number; ready: number }>(
    `SELECT COUNT(*)::int AS total,
            COUNT(DISTINCT CASE WHEN r.user_id IS NOT NULL THEN gm.user_id END)::int AS ready
     FROM group_members gm
     LEFT JOIN quiz_ready_states r
       ON r.quiz_id = $2 AND r.user_id = gm.user_id
     WHERE gm.group_id = $1`,
    [groupId, quizId],
  );
  const readiness = readinessRows[0];
  if (!readiness) {
    throw new AppError(500, 'READY_COUNT_FAILED', 'Could not read readiness');
  }

  res.json({
    ready: false,
    readyCount: readiness.ready,
    memberCount: readiness.total,
  });
});

groupsRouter.post('/:groupId/quizzes/:quizId/start', async (req, res) => {
  const groupId = requireUuid(req.params.groupId, 'group id');
  const quizId = requireUuid(req.params.quizId, 'quiz id');
  const userId = req.user!.id;
  await assertGroupMember(groupId, userId);

  const quiz = await getQuizRow(groupId, quizId);
  if (quiz.created_by !== userId) {
    throw new AppError(403, 'NOT_HOST', 'Only the quiz host can start the quiz');
  }
  if (quiz.status !== 'lobby') {
    throw new AppError(409, 'INVALID_STATE', 'Quiz is already started or finished');
  }

  const { rows: readinessRows } = await query<{ total: number; ready: number }>(
    `SELECT COUNT(*)::int AS total,
            COUNT(DISTINCT CASE WHEN r.user_id IS NOT NULL THEN gm.user_id END)::int AS ready
     FROM group_members gm
     LEFT JOIN quiz_ready_states r
       ON r.quiz_id = $1 AND r.user_id = gm.user_id
     WHERE gm.group_id = $2`,
    [quizId, groupId],
  );
  const readiness = readinessRows[0];
  if (!readiness || readiness.ready < readiness.total) {
    throw new AppError(
      409,
      'NOT_ALL_READY',
      `Waiting for ${Math.max(0, (readiness?.total ?? 0) - (readiness?.ready ?? 0))} member(s) to ready up`,
    );
  }

  const { rows: startMemberRows } = await query<{ user_id: string; user_name: string }>(
    `SELECT gm.user_id, u.name AS user_name
     FROM group_members gm
     JOIN users u ON u.id = gm.user_id
     WHERE gm.group_id = $1
     ORDER BY (gm.role = 'owner') DESC, gm.joined_at ASC`,
    [groupId],
  );
  const startSettings = normalizeQuizSettings(quiz.settings);
  const startTeams = buildQuizTeams(
    startMemberRows.map((member) => ({
      userId: member.user_id,
      userName: member.user_name,
    })),
    [],
    startSettings.teamSize,
  );

  await withTransaction(async (client) => {
    await client.query(
      `UPDATE quiz_sessions
       SET status = 'active', current_question = 0,
           started_at = COALESCE(started_at, NOW())
       WHERE id = $1`,
      [quizId],
    );
    await client.query(
      `UPDATE quiz_questions
       SET opens_at = NOW()
       WHERE quiz_session_id = $1 AND question_index = 0`,
      [quizId],
    );
    for (const team of startTeams) {
      for (const memberId of team.memberIds) {
        await client.query(
          `INSERT INTO quiz_teams (quiz_session_id, team_key, user_id)
           VALUES ($1, $2, $3)`,
          [quizId, team.id, memberId],
        );
      }
    }
  });

  await notifyGroupMembers(
    groupId,
    quiz.created_by,
    'quiz_started',
    'Quiz started',
    `${quiz.title} is live.`,
  );

  res.json(await getQuizState(groupId, quizId, userId));
});

groupsRouter.get('/:groupId/quizzes/:quizId', async (req, res) => {
  const groupId = requireUuid(req.params.groupId, 'group id');
  const quizId = requireUuid(req.params.quizId, 'quiz id');
  res.json(await getQuizState(groupId, quizId, req.user!.id));
});

groupsRouter.get(
  '/:groupId/quizzes/:quizId/results',
  requireAuth,
  async (req, res) => {
    const groupId = requireUuid(req.params.groupId, 'group id');
    const quizId = requireUuid(req.params.quizId, 'quiz id');
    const userId = req.user!.id;
    await assertGroupMember(groupId, userId);

    const quiz = await getQuizRow(groupId, quizId);
    if (quiz.status !== 'finished') {
      throw new AppError(409, 'QUIZ_NOT_FINISHED', 'Results are available after the quiz finishes');
    }

    const { rows: questionRows } = await query<QuizResultsQuestionRow>(
      `SELECT id, question_index, prompt, options, correct_option
       FROM quiz_questions
       WHERE quiz_session_id = $1
       ORDER BY question_index ASC`,
      [quizId],
    );
    const { rows: answerRows } = await query<QuizResultsAnswerRow>(
      `SELECT a.question_id, a.user_id, u.name AS user_name,
              a.selected_option, a.is_correct, a.points, a.response_time_ms
       FROM quiz_answers a
       JOIN quiz_questions qq ON qq.id = a.question_id
       JOIN users u ON u.id = a.user_id
       WHERE qq.quiz_session_id = $1`,
      [quizId],
    );

    const { rows: teamRows } = await query<{ team_key: string; user_id: string }>(
      `SELECT team_key, user_id
       FROM quiz_teams
       WHERE quiz_session_id = $1
       ORDER BY team_key, user_id`,
      [quizId],
    );
    const memberIdsByTeam = new Map<string, string[]>();
    for (const row of teamRows) {
      const memberIds = memberIdsByTeam.get(row.team_key) ?? [];
      memberIds.push(row.user_id);
      memberIdsByTeam.set(row.team_key, memberIds);
    }
    const teams = [...memberIdsByTeam.entries()].map(([teamKey, memberIds]) => ({
      id: teamKey,
      name: teamKey.startsWith('team-')
        ? `Team ${teamKey.slice('team-'.length)}`
        : teamKey,
      memberIds,
    }));

    res.json(
      buildQuizResults({
        title: quiz.title,
        isHost: quiz.created_by === userId,
        questions: questionRows.map((row) => ({
          id: row.id,
          index: row.question_index,
          prompt: row.prompt,
          options: row.options,
          correctOption: row.correct_option,
        })),
        answers: answerRows.map((row) => ({
          questionId: row.question_id,
          userId: row.user_id,
          userName: row.user_name,
          selectedOption: row.selected_option,
          isCorrect: row.is_correct,
          points: row.points,
          responseTimeMs: row.response_time_ms,
        })),
        teams,
      }),
    );
  },
);

groupsRouter.post(
  '/:groupId/quizzes/:quizId/answer',
  validateBody(answerQuizSchema),
  async (req, res) => {
    const groupId = requireUuid(req.params.groupId, 'group id');
    const quizId = requireUuid(req.params.quizId, 'quiz id');
    const userId = req.user!.id;
    await assertGroupMember(groupId, userId);

    const quiz = await getQuizRow(groupId, quizId);
    if (quiz.status !== 'active') {
      throw new AppError(409, 'QUIZ_NOT_ACTIVE', 'This quiz is not accepting answers');
    }

    const { rows: currentRows } = await query<QuizQuestionRow>(
      `SELECT id, quiz_session_id, question_index, prompt, correct_answer, options,
              correct_option, card_id, opens_at
       FROM quiz_questions
       WHERE quiz_session_id = $1 AND question_index = $2`,
      [quizId, quiz.current_question],
    );
    const current = currentRows[0];
    if (!current) {
      throw new AppError(409, 'QUIZ_NOT_ACTIVE', 'This quiz is not accepting answers');
    }
    if (req.body.questionId !== current.id) {
      throw new AppError(409, 'STALE_QUESTION', 'That question is no longer current');
    }

    const { rows: existingRows } = await query<QuizAnswerRow>(
      `SELECT question_id, user_id, '' AS user_name, selected_option, is_correct,
              points, response_time_ms
       FROM quiz_answers
       WHERE question_id = $1 AND user_id = $2`,
      [current.id, userId],
    );
    if (existingRows.length > 0) {
      const row = existingRows[0]!;
      res.json({
        answer: {
          questionId: row.question_id,
          userId,
          userName: '',
          selectedOption: row.selected_option,
          isCorrect: row.is_correct,
          points: row.points,
          responseTimeMs: row.response_time_ms,
        },
        leaderboard: await getLeaderboard(groupId, quizId),
      });
      return;
    }

    const timerSeconds = normalizeQuizSettings(quiz.settings).timerSeconds;
    const { rows: answerCountRows } = await query<{
      answer_count: number;
      last_answer_at: Date | null;
    }>(
      `SELECT COUNT(*)::int AS answer_count, MAX(created_at) AS last_answer_at
       FROM quiz_answers
       WHERE question_id = $1`,
      [current.id],
    );
    const { rows: memberCountRows } = await query<{ member_count: number }>(
      `SELECT COUNT(*)::int AS member_count
       FROM group_members
       WHERE group_id = $1`,
      [groupId],
    );
    const answerCount = answerCountRows[0]?.answer_count ?? 0;
    const memberCount = memberCountRows[0]?.member_count ?? 0;
    const revealDelaySeconds =
      normalizeQuizSettings(quiz.settings).revealDelaySeconds ?? 0;
    const revealAt =
      answerCount > 0 &&
      answerCount >= memberCount &&
      memberCount > 0 &&
      revealDelaySeconds > 0 &&
      answerCountRows[0]?.last_answer_at
        ? new Date(
            answerCountRows[0].last_answer_at.getTime() +
              revealDelaySeconds * 1000,
          )
        : null;

    if (revealAt && Date.now() >= revealAt.getTime()) {
      throw new AppError(
        409,
        'QUIZ_REVEALED',
        'This question has already been revealed',
      );
    }

    if (
      timerSeconds &&
      current.opens_at &&
      Date.now() >= current.opens_at.getTime() + timerSeconds * 1000
    ) {
      throw new AppError(409, 'QUIZ_TIME_UP', 'Time is up for this question');
    }

    const opensAt = current.opens_at?.getTime() ?? Date.now();
    const responseTimeMs = Math.max(0, Date.now() - opensAt);
    const isCorrect = req.body.selectedOption === current.correct_option;
    const points = calculateQuizPoints(isCorrect, responseTimeMs);

    try {
      const { rows } = await query<QuizAnswerRow>(
        `INSERT INTO quiz_answers
           (quiz_session_id, question_id, user_id, selected_option, is_correct,
            response_time_ms, points)
         VALUES ($1, $2, $3, $4, $5, $6, $7)
         RETURNING question_id, user_id, '' AS user_name, selected_option,
                   is_correct, points, response_time_ms`,
        [
          quizId,
          current.id,
          userId,
          req.body.selectedOption,
          isCorrect,
          responseTimeMs,
          points,
        ],
      );
      const row = rows[0];
      if (!row) {
        throw new AppError(500, 'ANSWER_SAVE_FAILED', 'Could not save answer');
      }
      res.json({
        answer: {
          questionId: row.question_id,
          userId,
          userName: '',
          selectedOption: row.selected_option,
          isCorrect: row.is_correct,
          points: row.points,
          responseTimeMs: row.response_time_ms,
        },
        leaderboard: await getLeaderboard(groupId, quizId),
      });
    } catch (error) {
      if ((error as { code?: string }).code === '23505') {
        const { rows } = await query<QuizAnswerRow>(
          `SELECT question_id, user_id, '' AS user_name, selected_option, is_correct,
                  points, response_time_ms
           FROM quiz_answers
           WHERE question_id = $1 AND user_id = $2`,
          [current.id, userId],
        );
        const row = rows[0];
        if (!row) throw error;
        res.json({
          answer: {
            questionId: row.question_id,
            userId,
            userName: '',
            selectedOption: row.selected_option,
            isCorrect: row.is_correct,
            points: row.points,
            responseTimeMs: row.response_time_ms,
          },
          leaderboard: await getLeaderboard(groupId, quizId),
        });
        return;
      }
      throw error;
    }
  },
);

async function advanceQuiz(groupId: string, quizId: string, userId: string) {
  const quiz = await getQuizRow(groupId, quizId);
  if (quiz.created_by !== userId) {
    throw new AppError(403, 'NOT_HOST', 'Only the quiz host can advance the quiz');
  }
  if (quiz.status !== 'active') {
    throw new AppError(409, 'INVALID_STATE', 'Quiz is not active');
  }

  if (quiz.current_question + 1 < quiz.question_count) {
    const nextIndex = quiz.current_question + 1;
    await withTransaction(async (client) => {
      await client.query(
        `UPDATE quiz_sessions
         SET current_question = $2
         WHERE id = $1`,
        [quizId, nextIndex],
      );
      await client.query(
        `UPDATE quiz_questions
         SET opens_at = NOW()
         WHERE quiz_session_id = $1 AND question_index = $2`,
        [quizId, nextIndex],
      );
    });
  } else {
    await withTransaction(async (client) => {
      await client.query(
        `UPDATE quiz_sessions
         SET status = 'finished', finished_at = NOW()
         WHERE id = $1`,
        [quizId],
      );
    });
  }

  return getQuizState(groupId, quizId, userId);
}

groupsRouter.post('/:groupId/quizzes/:quizId/next', async (req, res) => {
  const groupId = requireUuid(req.params.groupId, 'group id');
  const quizId = requireUuid(req.params.quizId, 'quiz id');
  res.json(await advanceQuiz(groupId, quizId, req.user!.id));
});

groupsRouter.post('/:groupId/quizzes/:quizId/finish', async (req, res) => {
  const groupId = requireUuid(req.params.groupId, 'group id');
  const quizId = requireUuid(req.params.quizId, 'quiz id');
  const userId = req.user!.id;
  const quiz = await getQuizRow(groupId, quizId);
  if (quiz.created_by !== userId) {
    throw new AppError(403, 'NOT_HOST', 'Only the quiz host can finish the quiz');
  }
  if (quiz.status !== 'active') {
    throw new AppError(409, 'INVALID_STATE', 'Quiz is not active');
  }

  await withTransaction(async (client) => {
    await client.query(
      `UPDATE quiz_sessions
       SET status = 'finished', finished_at = NOW()
       WHERE id = $1`,
      [quizId],
    );

    const { rows: finishMemberRows } = await client.query<{ user_id: string }>(
      `SELECT user_id
       FROM group_members
       WHERE group_id = $1 AND user_id <> $2`,
      [groupId, userId],
    );
    for (const member of finishMemberRows) {
      await client.query(
        `INSERT INTO notifications (user_id, group_id, type, title, body)
         VALUES ($1, $2, 'quiz_finished', 'Quiz finished', $3)`,
        [member.user_id, groupId, `${quiz.title} is finished.`],
      );
    }
  });

  res.json(await getQuizState(groupId, quizId, userId));
});

groupsRouter.post(
  '/:groupId/quizzes/:quizId/review/add-missed',
  async (req, res) => {
    const groupId = requireUuid(req.params.groupId, 'group id');
    const quizId = requireUuid(req.params.quizId, 'quiz id');
    const userId = req.user!.id;
    await assertGroupMember(groupId, userId);

    const quiz = await getQuizRow(groupId, quizId);
    if (quiz.status !== 'finished') {
      throw new AppError(409, 'QUIZ_NOT_FINISHED', 'This quiz has not finished yet');
    }

    const result = await withTransaction(async (client) => {
      // Serialise concurrent "add missed" calls for this user so two tabs
      // cannot create duplicate Quiz Misses decks or insert the same card.
      await client.query('SELECT pg_advisory_xact_lock(hashtext($1)::bigint)', [
        `quiz-misses:${userId}`,
      ]);

      const { rows: missedRows } = await client.query<{
        question_id: string;
        source_type: QuizQuestionSource;
        card_id: string | null;
        prompt: string;
        correct_answer: string;
      }>(
        `SELECT q.id AS question_id, q.source_type, q.card_id, q.prompt, q.correct_answer
         FROM quiz_questions q
         LEFT JOIN quiz_answers a
           ON a.question_id = q.id AND a.user_id = $2
         WHERE q.quiz_session_id = $1
           AND (a.id IS NULL OR a.is_correct = false)
         ORDER BY q.question_index ASC`,
        [quizId, userId],
      );

      const cardMisses = missedRows.filter((row) => row.source_type === 'card');
      const customMisses = missedRows.filter((row) => row.source_type === 'custom');
      const cardIds = [
        ...new Set(
          cardMisses
            .map((row) => row.card_id)
            .filter((cardId): cardId is string => cardId !== null),
        ),
      ];

      if (cardIds.length === 0 && customMisses.length === 0) {
        return {
          added: 0,
          alreadyHave: 0,
          skippedUnavailable: missedRows.length,
          deckId: null,
        };
      }

      const existingDeck = await client.query<{ id: string }>(
        `SELECT id
         FROM decks
         WHERE user_id = $1 AND name = $2
         ORDER BY created_at DESC
         LIMIT 1`,
        [userId, MISSES_DECK_NAME],
      );

      let deckId: string | null = existingDeck.rows[0]?.id ?? null;
      if (!deckId) {
        const insertedDeck = await client.query<{ id: string }>(
          `INSERT INTO decks (user_id, name, description, color)
           VALUES ($1, $2, $3, $4)
           RETURNING id`,
          [
            userId,
            MISSES_DECK_NAME,
            'Cards you missed in group quizzes',
            MISSES_DECK_COLOR,
          ],
        );
        deckId = insertedDeck.rows[0]!.id;
      }

      const { rows: sourceCards } = await client.query<{
        id: string;
        front: string;
        back: string;
        tags: string[];
      }>(
        `SELECT id, front, back, tags
         FROM cards
         WHERE id = ANY($1::uuid[])`,
        [cardIds],
      );

      const { rows: targetCards } = await client.query<{ front: string; back: string }>(
        `SELECT front, back
         FROM cards
         WHERE deck_id = $1`,
        [deckId],
      );

      const existingKeys = new Set(
        targetCards.map((card) => cardKey(card.front, card.back)),
      );
      const seenSourceKeys = new Set<string>();
      let added = 0;
      let alreadyHave = 0;

      for (const card of sourceCards) {
        const key = cardKey(card.front, card.back);
        if (seenSourceKeys.has(key)) continue;
        seenSourceKeys.add(key);

        if (existingKeys.has(key)) {
          alreadyHave += 1;
          continue;
        }

        await client.query(
          `INSERT INTO cards (deck_id, front, back, tags)
           VALUES ($1, $2, $3, $4)`,
          [deckId, card.front, card.back, card.tags],
        );
        existingKeys.add(key);
        added += 1;
      }

      for (const row of customMisses) {
        const key = cardKey(row.prompt, row.correct_answer);
        if (seenSourceKeys.has(key)) continue;
        seenSourceKeys.add(key);

        if (existingKeys.has(key)) {
          alreadyHave += 1;
          continue;
        }

        await client.query(
          `INSERT INTO cards (deck_id, front, back)
           VALUES ($1, $2, $3)`,
          [deckId, row.prompt, row.correct_answer],
        );
        existingKeys.add(key);
        added += 1;
      }

      const foundSourceIds = new Set(sourceCards.map((card) => card.id));
      const skippedUnavailable = missedRows.filter(
        (row) =>
          row.source_type === 'card' &&
          (!row.card_id || !foundSourceIds.has(row.card_id)),
      ).length;

      return { added, alreadyHave, skippedUnavailable, deckId };
    });

    res.json(result);
  },
);