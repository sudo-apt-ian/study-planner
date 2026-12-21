import type { Card, DeckWithCounts } from '@study-planner/shared';

export interface DeckExport {
  version: 1;
  exportedAt: string;
  deck: Pick<DeckWithCounts, 'name' | 'description' | 'color'>;
  cards: Pick<Card, 'front' | 'back' | 'tags'>[];
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

function isImportedCard(
  value: unknown,
): value is Pick<Card, 'front' | 'back' | 'tags'> {
  if (!isRecord(value)) return false;
  const card = value as Partial<Pick<Card, 'front' | 'back' | 'tags'>>;
  return (
    typeof card.front === 'string' &&
    typeof card.back === 'string' &&
    Array.isArray(card.tags) &&
    card.tags.every((tag) => typeof tag === 'string')
  );
}

export function parseDeckExport(value: unknown): DeckExport | null {
  if (!isRecord(value)) return null;
  const candidate = value as Partial<DeckExport>;
  if (
    candidate.version !== 1 ||
    typeof candidate.exportedAt !== 'string' ||
    Number.isNaN(Date.parse(candidate.exportedAt)) ||
    !isRecord(candidate.deck) ||
    !Array.isArray(candidate.cards)
  ) {
    return null;
  }
  const deck = candidate.deck as Partial<DeckWithCounts>;
  if (
    typeof deck.name !== 'string' ||
    typeof deck.description !== 'string' ||
    typeof deck.color !== 'string' ||
    !candidate.cards.every(isImportedCard)
  ) {
    return null;
  }
  return {
    version: 1,
    exportedAt: candidate.exportedAt,
    deck: {
      name: deck.name,
      description: deck.description,
      color: deck.color,
    },
    cards: candidate.cards.map((card) => ({
      front: card.front,
      back: card.back,
      tags: card.tags,
    })),
  };
}