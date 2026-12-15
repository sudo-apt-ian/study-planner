import { describe, expect, it } from 'vitest';
import {
  createInitialCardState,
  evaluateReview,
} from './index.js';

describe('evaluateReview', () => {
  it('starts a new card at one day after Good', () => {
    expect(evaluateReview(createInitialCardState(), 3)).toEqual({
      interval: 1,
      easeFactor: 2.5,
      repetitions: 1,
    });
  });

  it('schedules a new card one day out for Again and resets repetitions', () => {
    expect(evaluateReview(createInitialCardState(), 1)).toEqual({
      interval: 1,
      easeFactor: 2.3,
      repetitions: 0,
    });
  });

  it('schedules a new card one day out for Hard with a small ease penalty', () => {
    expect(evaluateReview(createInitialCardState(), 2)).toEqual({
      interval: 1,
      easeFactor: 2.35,
      repetitions: 1,
    });
  });

  it('applies the Easy bonus and ease boost to a new card', () => {
    expect(evaluateReview(createInitialCardState(), 4)).toEqual({
      interval: 1,
      easeFactor: 2.65,
      repetitions: 1,
    });
  });

  it('uses 1 day then 6 days for the first two Good repetitions', () => {
    const afterFirst = evaluateReview(createInitialCardState(), 3);
    expect(afterFirst.interval).toBe(1);

    const afterSecond = evaluateReview(afterFirst, 3);
    expect(afterSecond.interval).toBe(6);
    expect(afterSecond.repetitions).toBe(2);
  });

  it('multiplies by the ease factor from the third Good review onward', () => {
    const afterFirst = evaluateReview(createInitialCardState(), 3);
    const afterSecond = evaluateReview(afterFirst, 3);
    const afterThird = evaluateReview(afterSecond, 3);

    expect(afterSecond.interval).toBe(6);
    expect(afterThird.interval).toBe(15);
    expect(afterThird.easeFactor).toBe(2.5);
    expect(afterThird.repetitions).toBe(3);
  });

  it('grows Hard intervals by about 20% and penalises ease slightly', () => {
    expect(
      evaluateReview({ interval: 10, easeFactor: 2.5, repetitions: 3 }, 2),
    ).toEqual({
      interval: 12,
      easeFactor: 2.35,
      repetitions: 4,
    });
  });

  it('grows Easy intervals by the Good interval times 1.3 and boosts ease', () => {
    expect(
      evaluateReview({ interval: 10, easeFactor: 2.5, repetitions: 3 }, 4),
    ).toEqual({
      interval: 33,
      easeFactor: 2.65,
      repetitions: 4,
    });
  });

  it('resets to one day and zero repetitions on Again', () => {
    expect(
      evaluateReview({ interval: 15, easeFactor: 2.5, repetitions: 3 }, 1),
    ).toEqual({
      interval: 1,
      easeFactor: 2.3,
      repetitions: 0,
    });
  });

  it('never lets the ease factor fall below 1.3', () => {
    expect(
      evaluateReview({ interval: 1, easeFactor: 1.31, repetitions: 0 }, 1).easeFactor,
    ).toBe(1.3);

    expect(
      evaluateReview({ interval: 1, easeFactor: 1.31, repetitions: 0 }, 2).easeFactor,
    ).toBe(1.3);
  });

  it('keeps ease factor precision after repeated penalties', () => {
    expect(
      evaluateReview({ interval: 1, easeFactor: 2.3, repetitions: 1 }, 1).easeFactor,
    ).toBe(2.1);
  });

  it('uses the ease factor directly for Good once past the second repetition', () => {
    expect(
      evaluateReview({ interval: 10, easeFactor: 1.3, repetitions: 3 }, 3).interval,
    ).toBe(13);
  });

  it('includes the Easy bonus when the ease factor is at its floor', () => {
    expect(
      evaluateReview({ interval: 10, easeFactor: 1.3, repetitions: 3 }, 4).interval,
    ).toBe(17);
  });

  it('does not mutate the input state', () => {
    const input = { interval: 10, easeFactor: 2.5, repetitions: 3 };
    const snapshot = { ...input };

    evaluateReview(input, 3);

    expect(input).toEqual(snapshot);
  });
});

describe('createInitialCardState', () => {
  it('returns a fresh new-card state with the default ease factor', () => {
    expect(createInitialCardState()).toEqual({
      interval: 0,
      easeFactor: 2.5,
      repetitions: 0,
    });

    expect(createInitialCardState()).not.toBe(createInitialCardState());
  });
});