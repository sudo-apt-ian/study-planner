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

  it('keeps list items together instead of splitting them into fragments', () => {
    const cards = generateLocalCards(
      'URL Routing\n\n● Segment 1: Specifies the Controller class to invoke.\n● Segment 2: Specifies the method to run inside that controller.\n● Segment 3+: Passes any additional URI arguments.',
      10,
    );

    expect(cards).toHaveLength(1);
    expect(cards[0]?.back).toContain('Segment 1');
    expect(cards[0]?.back).toContain('Segment 3+');
  });

  it('absorbs a trailing fragment into the previous card', () => {
    const cards = generateLocalCards(
      'First section with enough words to be useful for a real flashcard and to make the back substantial. It includes several sentences so that the generated card has a useful amount of context for review. A second sentence adds more detail about the topic and keeps the block long enough to be a useful study card.\n\nSecond section with enough words to be useful for a real flashcard and to make the back substantial. It includes several sentences so that the generated card has a useful amount of context for review. A second sentence adds more detail about the topic and keeps the block long enough to be a useful study card.\n\nOnly for the next single HTTP request,\nthen it self-deletes.',
      10,
    );

    expect(cards.some((card) => card.back.length < 120)).toBe(false);
    expect(cards.at(-1)?.back).toContain('self-deletes');
  });

  it('prefers a heading over a code fragment', () => {
    const cards = generateLocalCards(
      'php)\n// Loops through the student array\n2. CodeIgniter Request Lifecycle\nUnderstanding the exact sequence of events when a user requests a page.',
      10,
    );

    expect(cards[0]?.front).toContain('CodeIgniter Request Lifecycle');
  });

  it('respects the requested card count', () => {
    const cards = generateLocalCards(
      'First topic\n\nFirst body text with enough words to be useful for a real flashcard.\n\nSecond topic\n\nSecond body text with enough words to be useful for a real flashcard.\n\nThird topic\n\nThird body text with enough words to be useful for a real flashcard.',
      2,
    );

    expect(cards).toHaveLength(2);
  });
});