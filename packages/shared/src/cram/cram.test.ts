import { describe, expect, it } from 'vitest';
import {
  buildCramFallbackPlan,
  buildCramPlan,
  filterCardsByTags,
  minutesUntilExam,
} from './cram.js';
import type { ReviewCard } from '../types/domain.js';

const DAY = 24 * 60 * 60 * 1000;
const NOW = new Date('2026-12-18T12:00:00.000Z');

function makeCard(overdueDays: number, repetitions: number, easeFactor: number, interval: number, id: string): ReviewCard {
  return {
    id,
    deckId: 'deck-1',
    front: `Front ${id}`,
    back: `Back ${id}`,
    tags: [],
    interval,
    easeFactor,
    repetitions,
    dueDate: new Date(NOW.getTime() - overdueDays * DAY).toISOString(),
    createdAt: NOW.toISOString(),
    updatedAt: NOW.toISOString(),
    deckName: 'Biology',
    deckColor: '#1B6B52',
  };
}

describe('buildCramPlan', () => {
  it('prioritizes overdue and new cards before stable due cards', () => {
    const cards = [
      makeCard(0, 5, 3, 10, 'stable'),
      makeCard(3, 2, 2.2, 1, 'overdue'),
      makeCard(0, 0, 2.5, 0, 'new'),
    ];

    const plan = buildCramPlan({
      cards,
      hoursAvailable: 1,
      now: NOW,
      blockMinutes: 25,
      breakMinutes: 5,
      cardsPerBlock: 8,
    });

    expect(plan.blocks).toHaveLength(2);
    expect(plan.blocks[0]!.cardIds.slice(0, 2)).toEqual(['overdue', 'new']);
    expect(plan.blocks[1]!.kind).toBe('mixed');
    expect(plan.coveredCardCount).toBe(3);
    expect(plan.uncoveredCardCount).toBe(0);
  });

  it('does not schedule more blocks than the available time allows', () => {
    const cards = Array.from({ length: 10 }, (_, index) =>
      makeCard(0, 5, 3, 10, `card-${index}`),
    );

    const plan = buildCramPlan({
      cards,
      hoursAvailable: 0.5,
      now: NOW,
      blockMinutes: 25,
      breakMinutes: 5,
      cardsPerBlock: 4,
    });

    expect(plan.blocks).toHaveLength(1);
    expect(plan.blocks[0]!.cardIds).toHaveLength(4);
    expect(plan.uncoveredCardCount).toBe(6);
  });

  it('adds a mixed check when time remains and cards are available', () => {
    const cards = [
      makeCard(0, 0, 2.5, 0, 'new'),
      makeCard(1, 2, 2.2, 1, 'overdue'),
      makeCard(0, 5, 3, 10, 'stable'),
    ];

    const plan = buildCramPlan({
      cards,
      hoursAvailable: 2,
      now: NOW,
      blockMinutes: 25,
      breakMinutes: 5,
      cardsPerBlock: 8,
      mixedCards: 3,
    });

    expect(plan.blocks.length).toBeGreaterThan(1);
    expect(plan.blocks.some((block) => block.kind === 'mixed')).toBe(true);
    expect(plan.totalBreakMinutes).toBe(5);
    expect(plan.coveredCardCount).toBe(3);
  });

  it('returns a useful warning when no cards are due', () => {
    const plan = buildCramPlan({ cards: [], hoursAvailable: 2, now: NOW });

    expect(plan.blocks).toEqual([]);
    expect(plan.warning).toContain('No cards are due');
  });

  it('builds a ten-minute fallback with a small cap per block', () => {
    const cards = Array.from({ length: 8 }, (_, index) =>
      makeCard(0, 2, 2.8, 2, `card-${index}`),
    );

    const plan = buildCramFallbackPlan(cards, NOW);

    expect(plan.blocks).toHaveLength(1);
    expect(plan.blocks[0]!.studyMinutes).toBe(10);
    expect(plan.blocks[0]!.breakAfterMinutes).toBe(0);
    expect(plan.blocks[0]!.cardIds).toHaveLength(5);
    expect(plan.uncoveredCardCount).toBe(3);
  });

  it('filters cards by any selected tag, case-insensitively', () => {
    const cards = [
      makeCard(0, 2, 2.8, 2, 'bio'),
      makeCard(0, 2, 2.8, 2, 'chem'),
      makeCard(0, 2, 2.8, 2, 'both'),
    ];
    cards[0]!.tags = ['Biology'];
    cards[1]!.tags = ['Chemistry'];
    cards[2]!.tags = ['biology', 'Chemistry'];

    expect(filterCardsByTags(cards, ['biology']).map((card) => card.id)).toEqual([
      'bio',
      'both',
    ]);
    expect(filterCardsByTags(cards, ['CHEMISTRY']).map((card) => card.id)).toEqual([
      'chem',
      'both',
    ]);
    expect(filterCardsByTags(cards, [])).toBe(cards);
  });

  it('calculates whole minutes until an exam', () => {
    const exam = new Date(NOW.getTime() + 90 * 60 * 1000);

    expect(minutesUntilExam(exam, NOW)).toBe(90);
    expect(minutesUntilExam(new Date(NOW.getTime() - 60_000), NOW)).toBe(0);
  });
});