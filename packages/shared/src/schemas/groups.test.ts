import { describe, expect, it } from 'vitest';
import {
  createQuestionBankSchema,
  createQuizSchema,
  defaultQuizSettings,
  normalizeQuizSettings,
} from './groups.js';

const question = {
  prompt: 'What is 2 + 2?',
  options: ['3', '4', '5', '6'],
  correctOption: 1,
};

describe('createQuizSchema', () => {
  it('accepts a custom-only quiz', () => {
    const result = createQuizSchema.safeParse({
      customQuestions: [question],
    });
    expect(result.success).toBe(true);
  });

  it('rejects duplicate options', () => {
    const result = createQuizSchema.safeParse({
      customQuestions: [
        {
          ...question,
          options: ['4', '4', '5', '6'],
        },
      ],
    });
    expect(result.success).toBe(false);
  });

  it('rejects a deck and custom questions without a total question count', () => {
    const result = createQuizSchema.safeParse({
      deckId: '123e4567-e89b-12d3-a456-426614174000',
      customQuestions: [question],
    });
    expect(result.success).toBe(false);
  });

  it('accepts a mixed deck + custom quiz with a total count', () => {
    const result = createQuizSchema.safeParse({
      deckId: '123e4567-e89b-12d3-a456-426614174000',
      customQuestions: [question],
      questionCount: 8,
    });
    expect(result.success).toBe(true);
  });

  it('accepts a bank-only quiz and rejects bank + deck', () => {
    const bankIds = ['123e4567-e89b-12d3-a456-426614174000'];
    expect(
      createQuizSchema.safeParse({ bankQuestionIds: bankIds }).success,
    ).toBe(true);
    expect(
      createQuizSchema.safeParse({
        bankQuestionIds: bankIds,
        deckId: '123e4567-e89b-12d3-a456-426614174001',
      }).success,
    ).toBe(false);
  });

  it('accepts a group bank question', () => {
    expect(createQuestionBankSchema.safeParse(question).success).toBe(true);
  });

  it('normalizes defaults and clamps the timer', () => {
    expect(normalizeQuizSettings(null)).toEqual(defaultQuizSettings);
    expect(normalizeQuizSettings({ timerSeconds: 0 })).toEqual(
      defaultQuizSettings,
    );
    expect(normalizeQuizSettings({ timerSeconds: 999 }).timerSeconds).toBe(600);
  });

  it('accepts quiz settings with a custom quiz', () => {
    const result = createQuizSchema.safeParse({
      customQuestions: [question],
      settings: {
        timerSeconds: 60,
        shuffleQuestions: true,
        shuffleOptions: false,
        hideLeaderboard: true,
      },
    });
    expect(result.success).toBe(true);
  });
});