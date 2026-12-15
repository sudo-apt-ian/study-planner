import { describe, expect, it } from 'vitest';
import { exportCardsToCsv, parseCardsCsv } from './csv';

describe('CSV card import/export', () => {
  it('parses headers, quoted commas, escaped quotes, and semicolon tags', () => {
    const input = [
      'front,back,tags',
      '"What is ""Big-O"", really?","Upper bound, asymptotic",algorithms;cs',
      'HTTP 409,Conflict status code,http|api',
    ].join('\n');

    const result = parseCardsCsv(input);
    expect(result.errors).toEqual([]);
    expect(result.cards).toEqual([
      {
        front: 'What is "Big-O", really?',
        back: 'Upper bound, asymptotic',
        tags: ['algorithms', 'cs'],
      },
      {
        front: 'HTTP 409',
        back: 'Conflict status code',
        tags: ['http', 'api'],
      },
    ]);
  });

  it('reports row-level errors when front or back is missing', () => {
    const result = parseCardsCsv('front,back,tags\nOnly front,\nValid,Answer,tag1');
    expect(result.errors).toEqual(['Row 2: both front and back are required']);
    expect(result.cards).toHaveLength(1);
  });

  it('round-trips exported cards cleanly', () => {
    const original = [
      { front: 'Line 1\nLine 2', back: 'Value with, comma and "quotes"', tags: ['a', 'b'] },
    ];
    const csv = exportCardsToCsv(original);
    const parsed = parseCardsCsv(csv);
    expect(parsed.errors).toEqual([]);
    expect(parsed.cards).toEqual(original);
  });
});
