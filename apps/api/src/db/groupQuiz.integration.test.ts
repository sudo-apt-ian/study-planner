import { once } from 'node:events';
import type { Server } from 'node:http';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createApp } from '../app.js';
import { closePool, query } from '../db/pool.js';
import { databaseTestsEnabled } from './integrationTestEnv.js';
import { hashPassword, signAccessToken } from '../lib/auth.js';

const hasDatabase = databaseTestsEnabled;

function resetDatabase() {
  return query<{ tablename: string }>(
    `SELECT tablename
     FROM pg_tables
     WHERE schemaname = 'public'
       AND tablename <> 'schema_migrations'`,
  ).then(({ rows }) => {
    if (rows.length === 0) return;
    const tables = rows.map((row) => `"${row.tablename}"`).join(', ');
    return query(`TRUNCATE TABLE ${tables} RESTART IDENTITY CASCADE`);
  });
}

async function createUser(email: string, name: string): Promise<string> {
  const passwordHash = await hashPassword('password123');
  const { rows } = await query<{ id: string }>(
    `INSERT INTO users (email, name, password_hash, role)
     VALUES ($1, $2, $3, 'member')
     RETURNING id`,
    [email, name, passwordHash],
  );
  return rows[0]!.id;
}

describe.skipIf(!hasDatabase)('database-backed group quiz flow', () => {
  let server: Server;
  let baseUrl = '';

  beforeAll(async () => {
    await resetDatabase();

    const app = createApp();
    server = app.listen(0, '127.0.0.1');
    await once(server, 'listening');

    const address = server.address();
    if (!address || typeof address === 'string') {
      throw new Error('Could not determine integration test port');
    }
    baseUrl = `http://127.0.0.1:${address.port}`;
  });

  afterAll(async () => {
    await new Promise<void>((resolve, reject) => {
      server.close((error) => (error ? reject(error) : resolve()));
    });
    await closePool();
  });

  async function api(
    path: string,
    options: {
      method?: 'GET' | 'POST' | 'PATCH' | 'DELETE';
      token?: string;
      body?: unknown;
    } = {},
  ): Promise<any> {
    const response = await fetch(`${baseUrl}${path}`, {
      method: options.method ?? 'GET',
      headers: {
        ...(options.body === undefined ? {} : { 'content-type': 'application/json' }),
        ...(options.token ? { authorization: `Bearer ${options.token}` } : {}),
      },
      body: options.body === undefined ? undefined : JSON.stringify(options.body),
    });

    const text = await response.text();
    let payload: unknown = text;
    if (text.length > 0) {
      try {
        payload = JSON.parse(text);
      } catch {
        // Keep the raw response for error messages.
      }
    }

    if (!response.ok) {
      throw new Error(
        `${options.method ?? 'GET'} ${path} -> ${response.status}: ${JSON.stringify(payload)}`,
      );
    }
    return payload;
  }

  it(
    'creates a group, runs a quiz, records misses, reviews, and a session',
    async () => {
    const hostId = await createUser('qa.host@example.test', 'QA Host');
    const memberId = await createUser('qa.member@example.test', 'QA Member');
    const hostToken = signAccessToken(hostId, 'qa.host@example.test');
    const memberToken = signAccessToken(memberId, 'qa.member@example.test');

    const deck = await api('/api/decks', {
      method: 'POST',
      token: hostToken,
      body: {
        name: 'Integration Deck',
        description: 'Deck used by the database integration test',
        color: '#2563eb',
      },
    });
    const deckId = deck.deck.id as string;

    const cards: Array<{ id: string; front: string; back: string }> = [];
    for (let index = 1; index <= 4; index += 1) {
      const card = await api('/api/cards', {
        method: 'POST',
        token: hostToken,
        body: {
          deckId,
          front: `Integration Q${index}`,
          back: `Integration A${index}`,
          tags: ['integration'],
        },
      });
      cards.push(card.card);
    }
    const frontToBack = new Map(cards.map((card) => [card.front, card.back]));

    const group = await api('/api/groups', {
      method: 'POST',
      token: hostToken,
      body: { name: 'Integration Group' },
    });
    const groupId = group.group.id as string;

    await api('/api/groups/join', {
      method: 'POST',
      token: memberToken,
      body: { inviteCode: group.group.inviteCode },
    });

    const quiz = await api(`/api/groups/${groupId}/quizzes`, {
      method: 'POST',
      token: hostToken,
      body: {
        title: 'Integration quiz',
        deckId,
        questionCount: 2,
        settings: { teamsEnabled: true, teamSize: 2 },
      },
    });
    const quizId = quiz.quiz.id as string;

    await api(`/api/groups/${groupId}/quizzes/${quizId}/ready`, {
      method: 'POST',
      token: hostToken,
    });
    await api(`/api/groups/${groupId}/quizzes/${quizId}/ready`, {
      method: 'POST',
      token: memberToken,
    });

    let state = await api(`/api/groups/${groupId}/quizzes/${quizId}/start`, {
      method: 'POST',
      token: hostToken,
    });
    expect(state.quiz.status).toBe('active');
    expect(state.question).not.toBeNull();
    expect(state.teams).toHaveLength(1);
    expect(state.teams[0]?.memberIds).toHaveLength(2);

    const answerQuestion = async (
      token: string,
      question: { id: string; options: string[]; prompt: string },
      selectedOption: number,
    ) =>
      api(`/api/groups/${groupId}/quizzes/${quizId}/answer`, {
        method: 'POST',
        token,
        body: { questionId: question.id, selectedOption },
      });

    const firstCorrect = state.question.options.indexOf(
      frontToBack.get(state.question.prompt)!,
    );
    await answerQuestion(hostToken, state.question, firstCorrect);

    state = await api(`/api/groups/${groupId}/quizzes/${quizId}/next`, {
      method: 'POST',
      token: hostToken,
    });
    expect(state.question).not.toBeNull();

    const secondCorrect = state.question.options.indexOf(
      frontToBack.get(state.question.prompt)!,
    );
    const wrongOption = secondCorrect === 0 ? 1 : 0;
    await answerQuestion(memberToken, state.question, wrongOption);

    const finished = await api(`/api/groups/${groupId}/quizzes/${quizId}/finish`, {
      method: 'POST',
      token: hostToken,
    });
    expect(finished.quiz.status).toBe('finished');

    const results = await api(`/api/groups/${groupId}/quizzes/${quizId}/results`, {
      token: hostToken,
    });
    expect(results.questions).toHaveLength(2);
    expect(results.players).toHaveLength(2);
    expect(results.teams).toHaveLength(1);
    expect(results.teams[0]?.memberIds).toHaveLength(2);
    expect(
      results.questions.every((question: { answers: number }) => question.answers > 0),
    ).toBe(true);
    expect(results.summary.totalPoints).toBeGreaterThan(0);

    const missed = await api(
      `/api/groups/${groupId}/quizzes/${quizId}/review/add-missed`,
      { method: 'POST', token: hostToken },
    );
    expect(missed.added).toBeGreaterThanOrEqual(1);
    expect(missed.deckId).toBeTruthy();

    const missesDeck = await api(`/api/decks/${missed.deckId}`, {
      token: hostToken,
    });
    expect(missesDeck.deck.totalCards).toBeGreaterThanOrEqual(1);

    const queue = await api(`/api/reviews/queue?deckId=${deckId}`, {
      token: hostToken,
    });
    expect(queue.cards.length).toBeGreaterThan(0);
    const review = await api('/api/reviews', {
      method: 'POST',
      token: hostToken,
      body: { cardId: queue.cards[0].id, rating: 1 },
    });
    expect(review.card.interval).toBeGreaterThan(0);
    expect(review.review.id).toBeTruthy();

    const session = await api('/api/sessions', {
      method: 'POST',
      token: hostToken,
      body: {
        deckId,
        startedAt: new Date().toISOString(),
        durationSeconds: 60,
        mode: 'focus',
      },
    });
    expect(session.session.id).toBeTruthy();

    const detail = await api(`/api/groups/${groupId}`, { token: memberToken });
    expect(detail.members).toHaveLength(2);
    expect(detail.weeklyLeaderboard.length).toBe(2);
    expect(
      detail.weeklyLeaderboard.some(
        (entry: { points: number }) => entry.points > 0,
      ),
    ).toBe(true);
    },
    20_000,
  );
});