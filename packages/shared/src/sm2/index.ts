import type { ReviewRating } from '../types/domain.js';

export const DEFAULT_EASE_FACTOR = 2.5;
export const MIN_EASE_FACTOR = 1.3;

const HARD_INTERVAL_MULTIPLIER = 1.2;
const EASY_INTERVAL_BONUS = 1.3;
const EASE_PENALTY_AGAIN = 0.2;
const EASE_PENALTY_HARD = 0.15;
const EASE_BONUS_EASY = 0.15;

export interface CardSchedulingState {
  interval: number;
  easeFactor: number;
  repetitions: number;
}

export interface ScheduledReview extends CardSchedulingState {}

const roundToTwoDecimals = (value: number): number =>
  Math.round(value * 100) / 100;

const roundInterval = (value: number): number => Math.max(1, Math.round(value));

const clampEaseFactor = (value: number): number =>
  Math.max(MIN_EASE_FACTOR, roundToTwoDecimals(value));

/**
 * Apply a single SM-2 rating to a card's scheduling state.
 *
 * Ratings follow the app's scale: 1 Again, 2 Hard, 3 Good, 4 Easy.
 *
 * - Again: reset repetitions, schedule 1 day, penalise ease by 0.20.
 * - Hard: 1 day for a new card, otherwise `round(interval * 1.2)`;
 *   penalise ease by 0.15.
 * - Good: 1 day on the first repetition, 6 days on the second,
 *   otherwise `round(interval * easeFactor)`; ease is unchanged.
 * - Easy: the Good interval with a 1.3x bonus and a 0.15 ease boost.
 *
 * The returned state is a new object; the input is never mutated.
 */
export function evaluateReview(
  state: CardSchedulingState,
  rating: ReviewRating,
): ScheduledReview {
  const { interval, easeFactor, repetitions } = state;

  switch (rating) {
    case 1:
      return {
        interval: 1,
        easeFactor: clampEaseFactor(easeFactor - EASE_PENALTY_AGAIN),
        repetitions: 0,
      };

    case 2: {
      const nextInterval =
        repetitions === 0 ? 1 : roundInterval(interval * HARD_INTERVAL_MULTIPLIER);

      return {
        interval: nextInterval,
        easeFactor: clampEaseFactor(easeFactor - EASE_PENALTY_HARD),
        repetitions: repetitions + 1,
      };
    }

    case 3: {
      const nextInterval =
        repetitions === 0
          ? 1
          : repetitions === 1
            ? 6
            : roundInterval(interval * easeFactor);

      return {
        interval: nextInterval,
        easeFactor,
        repetitions: repetitions + 1,
      };
    }

    case 4: {
      const goodInterval =
        repetitions === 0
          ? 1
          : repetitions === 1
            ? 6
            : roundInterval(interval * easeFactor);

      return {
        interval: Math.max(1, Math.round(goodInterval * EASY_INTERVAL_BONUS)),
        easeFactor: clampEaseFactor(easeFactor + EASE_BONUS_EASY),
        repetitions: repetitions + 1,
      };
    }

    default: {
      // Exhaustiveness guard: adding a rating should break compilation here.
      const exhaustiveRating: never = rating;
      return exhaustiveRating;
    }
  }
}

export function createInitialCardState(): CardSchedulingState {
  return {
    interval: 0,
    easeFactor: DEFAULT_EASE_FACTOR,
    repetitions: 0,
  };
}