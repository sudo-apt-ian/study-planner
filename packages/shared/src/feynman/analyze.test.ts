import { describe, expect, it } from 'vitest';
import { analyzeFeynmanLocally } from './analyze.js';

describe('analyzeFeynmanLocally', () => {
  it('scores a clear explanation with analogy and cause-and-effect highly', () => {
    const res = analyzeFeynmanLocally({
      topic: 'Binary Search',
      explanation:
        'Binary search finds an item in a sorted list by checking the middle first. Think of it like opening a dictionary in half every time because you immediately throw away the half that cannot contain the word. Each guess halves the remaining search space so it runs in O(log n) time.',
      referenceAnswer: 'O(log n) — halves the sorted search space each iteration.',
      language: 'en',
    });

    expect(res.provider).toBe('local');
    expect(res.score).toBeGreaterThanOrEqual(75);
    expect(res.strengths.length).toBeGreaterThanOrEqual(2);
    expect(res.suggestedCards.length).toBeGreaterThanOrEqual(1);
  });

  it('flags jargon and missing reference concepts on brief technical explanations', () => {
    const res = analyzeFeynmanLocally({
      topic: 'HttpOnly Cookies',
      explanation:
        'They provide encapsulation and idempotency through browser serialization mechanisms.',
      referenceAnswer: 'HttpOnly cookies cannot be read by JavaScript, mitigating XSS token theft.',
      language: 'en',
    });

    expect(res.score).toBeLessThan(65);
    expect(res.jargonToSimplify).toEqual(
      expect.arrayContaining(['encapsulation', 'idempotency', 'serialization']),
    );
    expect(res.gaps.some((g) => g.toLowerCase().includes('missing') || g.toLowerCase().includes('not yet mentioned'))).toBe(true);
    expect(res.suggestedCards).toHaveLength(2);
  });

  it('supports Taglish feedback copy when language is tl', () => {
    const res = analyzeFeynmanLocally({
      topic: 'Spaced Repetition',
      explanation:
        'Parang pagdidilig ng halaman ang spaced repetition dahil binabalikan mo ang aralin bago mo pa ito makalimutan.',
      language: 'tl',
    });

    expect(res.strengths.some((s) => /halimbawa|analogy|bakit/i.test(s))).toBe(true);
  });
});
