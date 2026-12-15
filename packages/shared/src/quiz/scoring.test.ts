import { describe, expect, it } from 'vitest';
import { calculateQuizPoints } from './scoring.js';

describe('calculateQuizPoints', () => {
  it('gives zero for a wrong answer', () => {
    expect(calculateQuizPoints(false, 0)).toBe(0);
    expect(calculateQuizPoints(false, 60_000)).toBe(0);
  });

  it('gives full points for a correct answer immediately', () => {
    expect(calculateQuizPoints(true, 0)).toBe(100);
    expect(calculateQuizPoints(true, 1_000)).toBe(99);
  });

  it('caps points at the minimum for slow correct answers', () => {
    expect(calculateQuizPoints(true, 60_000)).toBe(50);
    expect(calculateQuizPoints(true, 600_000)).toBe(50);
  });
});