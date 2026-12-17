import { describe, expect, it } from 'vitest';
import { buildQuizResults } from './results.js';

const questions = [
  {
    id: 'q1',
    index: 0,
    prompt: 'What is 2 + 2?',
    options: ['3', '4', '5', '6'],
    correctOption: 1,
  },
  {
    id: 'q2',
    index: 1,
    prompt: 'What is the capital of France?',
    options: ['Berlin', 'Paris', 'Rome', 'Madrid'],
    correctOption: 1,
  },
];

const answers = [
  {
    questionId: 'q1',
    userId: 'u1',
    userName: 'Ada',
    selectedOption: 1,
    isCorrect: true,
    points: 100,
    responseTimeMs: 1000,
  },
  {
    questionId: 'q1',
    userId: 'u2',
    userName: 'Grace',
    selectedOption: 0,
    isCorrect: false,
    points: 0,
    responseTimeMs: 3000,
  },
  {
    questionId: 'q1',
    userId: 'u3',
    userName: 'Lin',
    selectedOption: 3,
    isCorrect: false,
    points: 0,
    responseTimeMs: 2000,
  },
  {
    questionId: 'q2',
    userId: 'u1',
    userName: 'Ada',
    selectedOption: 1,
    isCorrect: true,
    points: 80,
    responseTimeMs: 2000,
  },
];

describe('buildQuizResults', () => {
  it('aggregates question and player results', () => {
    const results = buildQuizResults({
      title: 'Practice',
      isHost: true,
      questions,
      answers,
    });

    expect(results.summary).toEqual({
      questionCount: 2,
      participantCount: 3,
      totalPoints: 180,
    });

    const firstQuestion = results.questions[0]!;
    expect(firstQuestion).toBeDefined();
    expect(firstQuestion.answers).toBe(3);
    expect(firstQuestion.correct).toBe(1);
    expect(firstQuestion.percentCorrect).toBe(33);
    expect(firstQuestion.optionCounts).toEqual([1, 1, 0, 1]);
    expect(firstQuestion.incorrectCounts).toEqual([1, 0, 0, 1]);
    expect(firstQuestion.mostMissedOptionIndex).toBe(0);
    expect(firstQuestion.mostMissedOption).toBe('3');
    expect(firstQuestion.averageResponseMs).toBe(2000);

    expect(results.players[0]).toMatchObject({
      userId: 'u1',
      answers: 2,
      correct: 2,
      points: 180,
    });
    expect(results.players[1]).toMatchObject({
      userId: 'u2',
      answers: 1,
      correct: 0,
      points: 0,
    });
  });

  it('handles a question with no answers', () => {
    const results = buildQuizResults({
      title: 'Empty',
      isHost: false,
      questions,
      answers: [answers[0]!],
    });

    const unanswered = results.questions[1]!;
    expect(unanswered).toBeDefined();
    expect(unanswered.answers).toBe(0);
    expect(unanswered.percentCorrect).toBe(0);
    expect(unanswered.mostMissedOptionIndex).toBeNull();
    expect(unanswered.mostMissedOption).toBeNull();
    expect(unanswered.optionCounts).toEqual([0, 0, 0, 0]);
  });

  it('aggregates team results from player scores', () => {
    const results = buildQuizResults({
      title: 'Teams',
      isHost: true,
      questions,
      answers,
      teams: [
        { id: 'team-1', name: 'Team 1', memberIds: ['u1', 'u2'] },
        { id: 'team-2', name: 'Team 2', memberIds: ['u3'] },
      ],
    });

    expect(results.teams).toEqual([
      expect.objectContaining({
        id: 'team-1',
        name: 'Team 1',
        memberNames: ['Ada', 'Grace'],
        score: 180,
        correctCount: 2,
        answeredCount: 3,
      }),
      expect.objectContaining({
        id: 'team-2',
        name: 'Team 2',
        memberNames: ['Lin'],
        score: 0,
        correctCount: 0,
        answeredCount: 1,
      }),
    ]);
  });

  it('returns an empty team list when no teams are supplied', () => {
    const results = buildQuizResults({
      title: 'Solo',
      isHost: true,
      questions,
      answers,
    });

    expect(results.teams).toEqual([]);
  });
});