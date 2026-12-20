import type { ReviewCard } from '../types/domain.js';

export interface CramPlanInput {
  cards: ReviewCard[];
  hoursAvailable: number;
  blockMinutes?: number;
  breakMinutes?: number;
  cardsPerBlock?: number;
  mixedCards?: number;
  now?: Date;
}

export interface CramBlock {
  id: string;
  title: string;
  kind: 'priority' | 'mixed';
  cardIds: string[];
  studyMinutes: number;
  breakAfterMinutes: number;
  startMinute: number;
  endMinute: number;
  reason: string;
}

export interface CramPlan {
  totalStudyMinutes: number;
  totalBreakMinutes: number;
  blocks: CramBlock[];
  coveredCardCount: number;
  uncoveredCardCount: number;
  warning: string | null;
}

const DAY_MS = 24 * 60 * 60 * 1000;

function priorityScore(card: ReviewCard, now: number): number {
  const dueTime = new Date(card.dueDate).getTime();
  const overdueDays = Math.max(0, (now - dueTime) / DAY_MS);
  const isNew = card.repetitions === 0;
  const isLearning = card.repetitions > 0 && card.repetitions <= 1;
  const lowEase = card.easeFactor < 2.5 ? 2 : 0;
  const shortInterval = card.interval > 0 && card.interval <= 1 ? 1 : 0;

  return (
    Math.min(overdueDays, 30) * 2 +
    (isNew ? 4 : 0) +
    (isLearning ? 1 : 0) +
    lowEase +
    shortInterval -
    Math.min(card.interval, 60) * 0.05
  );
}

function reasonFor(card: ReviewCard, now: number): string {
  const dueTime = new Date(card.dueDate).getTime();
  const overdueDays = Math.max(0, (now - dueTime) / DAY_MS);
  if (card.repetitions === 0) return 'New card';
  if (overdueDays >= 1) return `Overdue by ${Math.floor(overdueDays)}d`;
  if (card.easeFactor < 2.5) return `Low ease (${card.easeFactor.toFixed(1)})`;
  if (card.interval <= 1) return 'Short interval';
  return 'Due for review';
}

function buildBlock(
  id: string,
  title: string,
  kind: CramBlock['kind'],
  cards: ReviewCard[],
  startMinute: number,
  studyMinutes: number,
  breakAfterMinutes: number,
  reason: string,
): CramBlock {
  return {
    id,
    title,
    kind,
    cardIds: cards.map((card) => card.id),
    studyMinutes,
    breakAfterMinutes,
    startMinute,
    endMinute: startMinute + studyMinutes,
    reason,
  };
}

export function minutesUntilExam(
  examAt: string | Date,
  now: Date = new Date(),
): number {
  return Math.max(0, Math.floor((new Date(examAt).getTime() - now.getTime()) / 60000));
}

export function filterCardsByTags(
  cards: ReviewCard[],
  tags: string[],
): ReviewCard[] {
  if (tags.length === 0) return cards;
  const wanted = new Set(tags.map((tag) => tag.toLowerCase()));
  return cards.filter((card) =>
    card.tags.some((tag) => wanted.has(tag.toLowerCase())),
  );
}

export function buildCramFallbackPlan(
  cards: ReviewCard[],
  now?: Date,
): CramPlan {
  return buildCramPlan({
    cards,
    hoursAvailable: 0.25,
    blockMinutes: 10,
    breakMinutes: 0,
    cardsPerBlock: 5,
    mixedCards: 3,
    now,
  });
}

export function buildCramPlan(input: CramPlanInput): CramPlan {
  const now = (input.now ?? new Date()).getTime();
  const blockMinutes = Math.max(5, input.blockMinutes ?? 25);
  const breakMinutes = Math.max(0, input.breakMinutes ?? 5);
  const perBlock = Math.max(1, input.cardsPerBlock ?? 8);
  const mixedCards = Math.max(1, input.mixedCards ?? 5);
  const availableMinutes = Math.max(0, Math.floor(input.hoursAvailable * 60));

  if (input.cards.length === 0) {
    return {
      totalStudyMinutes: 0,
      totalBreakMinutes: 0,
      blocks: [],
      coveredCardCount: 0,
      uncoveredCardCount: 0,
      warning: 'No cards are due. Review or add cards before starting Cram Mode.',
    };
  }

  if (availableMinutes <= 0) {
    return {
      totalStudyMinutes: 0,
      totalBreakMinutes: 0,
      blocks: [],
      coveredCardCount: 0,
      uncoveredCardCount: input.cards.length,
      warning: 'Add at least a few minutes of study time to generate a plan.',
    };
  }

  const sorted = [...input.cards].sort((a, b) => {
    const scoreDiff = priorityScore(b, now) - priorityScore(a, now);
    if (scoreDiff !== 0) return scoreDiff;
    const dueDiff = new Date(a.dueDate).getTime() - new Date(b.dueDate).getTime();
    if (dueDiff !== 0) return dueDiff;
    return a.id.localeCompare(b.id);
  });

  const blocks: CramBlock[] = [];
  let cursor = 0;
  let studyUsed = 0;

  const maxBlocks =
    availableMinutes < blockMinutes
      ? 1
      : Math.floor((availableMinutes + breakMinutes) / (blockMinutes + breakMinutes));

  const pushBlock = (
    cards: ReviewCard[],
    kind: CramBlock['kind'],
    title: string,
    reason: string,
    studyOverride?: number,
  ) => {
    if (cards.length === 0) return;
    const study =
      studyOverride ?? Math.min(blockMinutes, Math.max(0, availableMinutes - studyUsed));
    if (study <= 0) return;
    const start = studyUsed;
    studyUsed += study;
    blocks.push(
      buildBlock(
        `block-${blocks.length + 1}`,
        title,
        kind,
        cards,
        start,
        study,
        0,
        reason,
      ),
    );
  };

  while (cursor < sorted.length && blocks.length < maxBlocks) {
    const chunk = sorted.slice(cursor, cursor + perBlock);
    cursor += chunk.length;
    const reason = reasonFor(chunk[0]!, now);
    pushBlock(chunk, 'priority', 'Priority sprint', reason);
  }

  const remainingTime = availableMinutes - studyUsed;
  if (
    blocks.length > 0 &&
    remainingTime >= blockMinutes &&
    sorted.length > 0 &&
    blocks.length < maxBlocks
  ) {
    const mixedPool = [...sorted].reverse();
    const mixed = mixedPool.slice(0, mixedCards);
    pushBlock(
      mixed,
      'mixed',
      'Mixed check',
      'Revisit a spread of cards under light pressure',
    );
  }

  const covered = new Set(blocks.flatMap((block) => block.cardIds));
  blocks.forEach((block, index) => {
    block.breakAfterMinutes =
      index < blocks.length - 1 ? breakMinutes : 0;
  });

  let warning: string | null = null;
  if (blocks.length === 0) {
    warning = 'Not enough time for a study block. Add more minutes or lower the block length.';
  } else if (covered.size < sorted.length) {
    warning = `${sorted.length - covered.size} due card${
      sorted.length - covered.size === 1 ? '' : 's'
    } will not fit. The plan prioritizes the highest-risk cards first.`;
  } else if (availableMinutes < blockMinutes + 5) {
    warning = 'Short window: this is a single emergency block; use the 10-minute fallback if needed.';
  }

  return {
    totalStudyMinutes: blocks.reduce((total, block) => total + block.studyMinutes, 0),
    totalBreakMinutes: blocks.reduce((total, block) => total + block.breakAfterMinutes, 0),
    blocks,
    coveredCardCount: covered.size,
    uncoveredCardCount: Math.max(0, sorted.length - covered.size),
    warning,
  };
}