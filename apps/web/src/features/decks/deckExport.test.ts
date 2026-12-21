import { describe, expect, it } from 'vitest';
import { parseDeckExport } from './deckExport';

const exportPayload = {
  version: 1,
  exportedAt: '2026-12-21T00:00:00.000Z',
  deck: {
    name: 'Biology',
    description: 'Test deck',
    color: '#1B6B5B',
  },
  cards: [
    { front: 'Q1', back: 'A1', tags: ['bio'] },
    { front: 'Q2', back: 'A2', tags: ['bio', 'quiz'] },
  ],
};

describe('parseDeckExport', () => {
  it('parses a valid deck export and normalizes card fields', () => {
    expect(parseDeckExport(exportPayload)).toEqual({
      version: 1,
      exportedAt: '2026-12-21T00:00:00.000Z',
      deck: { name: 'Biology', description: 'Test deck', color: '#1B6B5B' },
      cards: [
        { front: 'Q1', back: 'A1', tags: ['bio'] },
        { front: 'Q2', back: 'A2', tags: ['bio', 'quiz'] },
      ],
    });
  });

  it('rejects malformed deck metadata', () => {
    expect(parseDeckExport({ ...exportPayload, deck: { name: 'Biology' } })).toBeNull();
    expect(parseDeckExport({ ...exportPayload, deck: { ...exportPayload.deck, color: 1 } })).toBeNull();
    expect(parseDeckExport({ ...exportPayload, version: 2 })).toBeNull();
    expect(parseDeckExport({ ...exportPayload, exportedAt: 'not-a-date' })).toBeNull();
  });

  it('rejects cards with missing text or invalid tags', () => {
    expect(parseDeckExport({ ...exportPayload, cards: [{ front: 'Q1', back: 'A1' }] })).toBeNull();
    expect(parseDeckExport({ ...exportPayload, cards: [{ front: 'Q1', back: 'A1', tags: 'bio' }] })).toBeNull();
    expect(parseDeckExport({ ...exportPayload, cards: [{ front: 1, back: 'A1', tags: [] }] })).toBeNull();
  });

  it('rejects non-object payloads', () => {
    expect(parseDeckExport(null)).toBeNull();
    expect(parseDeckExport([])).toBeNull();
    expect(parseDeckExport('nope')).toBeNull();
  });
});