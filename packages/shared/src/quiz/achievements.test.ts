import { describe, expect, it } from 'vitest';
import { getQuizAchievements } from './achievements.js';

describe('getQuizAchievements', () => {
  it('returns perfect and winner badges', () => {
    expect(
      getQuizAchievements({
        correctCount: 5,
        totalQuestions: 5,
        answeredCount: 5,
        rank: 1,
        participantCount: 3,
      }),
    ).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ id: 'perfect-round' }),
        expect.objectContaining({ id: 'winner' }),
      ]),
    );
  });

  it('returns cleanup for a strong non-perfect round', () => {
    expect(
      getQuizAchievements({
        correctCount: 4,
        totalQuestions: 5,
        answeredCount: 5,
        rank: 2,
        participantCount: 4,
      }).map((achievement) => achievement.id),
    ).toEqual(['cleanup']);
  });

  it('returns no achievements for a low score or solo win', () => {
    expect(
      getQuizAchievements({
        correctCount: 1,
        totalQuestions: 5,
        answeredCount: 5,
        rank: 1,
        participantCount: 1,
      }),
    ).toEqual([]);
  });
});