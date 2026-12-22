import { describe, expect, it } from 'vitest';
import { generateLocalCards } from './localDocumentCards';

describe('generateLocalCards', () => {
  it('creates one card per heading/body section', () => {
    const cards = generateLocalCards(
      'PostgreSQL indexes\n\nAn index helps the database find rows without scanning the whole table.\n\nForeign keys\n\nA foreign key enforces a link between columns in different tables.',
      10,
    );

    expect(cards).toHaveLength(2);
    expect(cards[0]?.front).toContain('PostgreSQL indexes');
    expect(cards[0]?.back).toContain('An index helps');
    expect(cards[1]?.front).toContain('Foreign keys');
    expect(cards[1]?.back).toContain('A foreign key enforces');
  });

  it('respects the requested card count', () => {
    const cards = generateLocalCards(
      'First topic\n\nFirst body text with enough words to be useful for a real flashcard.\n\nSecond topic\n\nSecond body text with enough words to be useful for a real flashcard.\n\nThird topic\n\nThird body text with enough words to be useful for a real flashcard.',
      2,
    );

    expect(cards).toHaveLength(2);
  });
});