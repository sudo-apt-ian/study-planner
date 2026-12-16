import { describe, expect, it } from 'vitest';
import { buildQuizTeams } from './teams.js';

const members = [
  { userId: 'u1', userName: 'Ada' },
  { userId: 'u2', userName: 'Grace' },
  { userId: 'u3', userName: 'Lin' },
  { userId: 'u4', userName: 'Kai' },
  { userId: 'u5', userName: 'Noor' },
];

const scores = [
  { userId: 'u1', score: 100, correctCount: 2, answeredCount: 2 },
  { userId: 'u2', score: 60, correctCount: 1, answeredCount: 2 },
  { userId: 'u3', score: 0, correctCount: 0, answeredCount: 1 },
  { userId: 'u4', score: 80, correctCount: 2, answeredCount: 2 },
  { userId: 'u5', score: 40, correctCount: 1, answeredCount: 1 },
];

describe('buildQuizTeams', () => {
  it('splits members sequentially and sums team scores', () => {
    const teams = buildQuizTeams(members, scores, 2);

    expect(teams).toHaveLength(3);
    expect(teams[0]).toMatchObject({
      id: 'team-1',
      name: 'Team 1',
      memberIds: ['u1', 'u2'],
      score: 160,
      correctCount: 3,
      answeredCount: 4,
    });
    expect(teams[1]).toMatchObject({
      memberIds: ['u3', 'u4'],
      score: 80,
      correctCount: 2,
      answeredCount: 3,
    });
    expect(teams[2]).toMatchObject({
      memberIds: ['u5'],
      score: 40,
      correctCount: 1,
      answeredCount: 1,
    });
  });

  it('clamps team size and handles no members', () => {
    expect(buildQuizTeams(members, scores, 99)).toHaveLength(1);
    expect(buildQuizTeams([], scores, 2)).toEqual([]);
  });
});