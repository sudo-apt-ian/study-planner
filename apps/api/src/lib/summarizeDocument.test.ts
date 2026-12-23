import { describe, expect, it } from 'vitest';
import { createExtractiveSummary } from './summarizeDocument.js';

describe('createExtractiveSummary', () => {
  it('returns short documents unchanged', () => {
    expect(createExtractiveSummary('A short lesson about indexes.')).toBe(
      'A short lesson about indexes.',
    );
  });

  it('prefers long lesson paragraphs and discounts glossary-style entries', () => {
    const lesson = Array.from(
      { length: 40 },
      (_, index) =>
        `Lesson ${index + 1} on database design explains how schema choices affect query performance, indexing, normalization, transactions, and backup recovery. ` +
          `Students should model entities clearly, choose indexes only where queries benefit, and test plans with realistic data volumes. ` +
          `This paragraph keeps the main idea connected to practical review and spaced repetition.`,
    ).join('\n\n');

    const text = [
      'Introduction to database design',
      lesson,
      'Index: an index is a separate data structure that can speed up lookups.',
      'Query: a query is a request for data from a database.',
      'Transaction: a transaction groups one or more operations that must succeed or fail together.',
    ].join('\n\n');

    const summary = createExtractiveSummary(text);

    expect(summary.length).toBeLessThan(text.length);
    expect(summary.length).toBeGreaterThan(1_000);
    expect(summary).toContain('Introduction to database design');
    expect(summary).toContain('Lesson 1');
    expect(summary).not.toContain('Index:');
    expect(summary).not.toContain('Query:');
    expect(summary).not.toContain('Transaction:');
  });
});