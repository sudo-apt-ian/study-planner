import { describe, expect, it } from 'vitest';
import { compareTypedAnswer, hasClozeSyntax, stripClozeSyntax } from './cardText';

describe('cardText cloze & typed answer utilities', () => {
  it('detects and strips cloze deletion syntax', () => {
    expect(hasClozeSyntax('The powerhouse is {{mitochondria}}.')).toBe(true);
    expect(hasClozeSyntax('Anki style {{c1::ATP}} molecule')).toBe(true);
    expect(hasClozeSyntax('Plain flashcard')).toBe(false);
    expect(stripClozeSyntax('The {{c1::SM-2}} algorithm uses {{ease factor}}')).toBe(
      'The SM-2 algorithm uses ease factor',
    );
  });

  it('scores typed answers accurately with case and punctuation tolerance', () => {
    const exact = compareTypedAnswer('O(log n)', '`O(log n)`');
    expect(exact.isExact).toBe(true);
    expect(exact.score).toBe(100);

    const partial = compareTypedAnswer('cellular energy', 'Cellular energy currency');
    expect(partial.isExact).toBe(false);
    expect(partial.score).toBe(67);
    expect(partial.tokens.map((t) => t.matched)).toEqual([true, true, false]);
  });
});
