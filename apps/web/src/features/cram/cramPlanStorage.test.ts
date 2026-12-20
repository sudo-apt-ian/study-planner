import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { CramPlan } from '@study-planner/shared';
import {
  addCramHistoryEntry,
  addCramSessionHistoryEntry,
  buildCramHistoryBundle,
  loadCramHistory,
  loadCramSessionHistory,
  parseCramActiveBlockState,
  parseCramHistoryEntry,
  parseCramSessionBlockResult,
  parseCramSessionHistoryEntry,
  parseCramHistoryBundle,
  parseCramHistoryBundleDetailed,
  mergeCramHistoryBundle,
  buildCramHistoryCsv,
  buildCramPlanExport,
  parseCramPlanExport,
  parseSavedCramPlan,
  removeCramHistoryEntry,
  removeCramSessionHistoryEntry,
  type CramHistoryEntry,
  type CramSessionBlockResult,
  type CramSessionHistoryEntry,
} from './cramPlanStorage';

const plan: CramPlan = {
  totalStudyMinutes: 10,
  totalBreakMinutes: 0,
  blocks: [
    {
      id: 'block-1',
      title: 'Priority sprint',
      kind: 'priority',
      cardIds: ['card-1'],
      studyMinutes: 10,
      breakAfterMinutes: 0,
      startMinute: 0,
      endMinute: 10,
      reason: 'New card',
    },
  ],
  coveredCardCount: 1,
  uncoveredCardCount: 0,
  warning: null,
};

const saved = {
  version: 1,
  examAt: new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString(),
  hours: 0.25,
  plan,
  selectedTags: [],
  savedAt: new Date().toISOString(),
};

describe('parseSavedCramPlan', () => {
  it('returns a valid saved plan', () => {
    expect(parseSavedCramPlan(JSON.stringify(saved))).toEqual(saved);
  });

  it('preserves selected tags and defaults older saved plans', () => {
    const withTags = parseSavedCramPlan(
      JSON.stringify({ ...saved, selectedTags: ['biology', 'Chemistry'] }),
    );
    expect(withTags?.selectedTags).toEqual(['biology', 'Chemistry']);

    const legacy = { ...saved };
    delete (legacy as { selectedTags?: string[] }).selectedTags;
    expect(parseSavedCramPlan(JSON.stringify(legacy))?.selectedTags).toEqual([]);
  });

  it('parses valid history entries and rejects incomplete ones', () => {
    const entry = {
      ...saved,
      id: 'plan-1',
      createdAt: new Date().toISOString(),
    };

    expect(parseCramHistoryEntry(entry)).toEqual(entry);
    expect(parseCramHistoryEntry({ ...saved, id: 'plan-1' })).toBeNull();
  });

  it('parses valid session results and rejects malformed ratings', () => {
    const result = {
      blockId: 'block-1',
      blockTitle: 'Priority sprint',
      cardIds: ['card-1', 'card-2'],
      ratings: { 'card-1': 1 },
      skipped: ['card-2'],
      completedAt: new Date().toISOString(),
    };

    expect(parseCramSessionBlockResult(result)).toEqual(result);
    expect(
      parseCramSessionBlockResult({ ...result, ratings: { 'card-1': 5 } }),
    ).toBeNull();
    expect(parseCramSessionBlockResult({ ...result, skipped: 'card-2' })).toBeNull();
  });

  it('parses valid session history entries and rejects malformed blocks', () => {
    const block = {
      blockId: 'block-1',
      blockTitle: 'Priority sprint',
      cardIds: ['card-1'],
      ratings: { 'card-1': 1 },
      skipped: [],
      completedAt: new Date().toISOString(),
    };
    const entry = {
      id: 'session-1',
      savedAt: new Date().toISOString(),
      examAt: new Date(Date.now() + 86_400_000).toISOString(),
      hours: 2,
      blocks: [block],
      plan,
      selectedTags: ['biology'],
    };

    expect(parseCramSessionHistoryEntry(entry)).toEqual(entry);
    expect(
      parseCramSessionHistoryEntry({ ...entry, plan: { bad: true } }),
    ).toBeNull();
    expect(
      parseCramSessionHistoryEntry({ ...entry, blocks: [{ ...block, blockId: '' }] }),
    ).toBeNull();
  });

  it('parses valid active-block states and rejects out-of-range indices', () => {
    const block = plan.blocks[0]!;
    const state = {
      block,
      index: 0,
      ratings: {},
      skipped: [],
      elapsed: 12,
      paused: false,
      updatedAt: new Date().toISOString(),
    };

    expect(parseCramActiveBlockState(state)).toEqual(state);
    expect(parseCramActiveBlockState({ ...state, index: block.cardIds.length })).toBeNull();
    expect(
      parseCramActiveBlockState({ ...state, ratings: { 'card-1': 5 } }),
    ).toBeNull();
  });

  it('rejects malformed data', () => {
    expect(parseSavedCramPlan('not json')).toBeNull();
    expect(parseSavedCramPlan(JSON.stringify({ ...saved, version: 2 }))).toBeNull();
    expect(
      parseSavedCramPlan(JSON.stringify({ ...saved, plan: { ...plan, blocks: 'nope' } })),
    ).toBeNull();
    expect(parseSavedCramPlan(JSON.stringify({ ...saved, hours: 0 }))).toBeNull();
  });
});

describe('remove history entries', () => {
  beforeEach(() => {
    const store = new Map<string, string>();
    vi.stubGlobal('window', {
      localStorage: {
        getItem: (key: string) => store.get(key) ?? null,
        setItem: (key: string, value: string) => {
          store.set(key, value);
        },
        removeItem: (key: string) => {
          store.delete(key);
        },
        clear: () => store.clear(),
      },
    } as unknown as Window);
  });

  it('removes one recent plan and persists the rest', () => {
    const historyEntry = (
      id: string,
      overrides: Partial<Omit<CramHistoryEntry, 'id' | 'createdAt'>> = {},
    ): CramHistoryEntry => ({
      id,
      createdAt: new Date().toISOString(),
      version: 1,
      examAt: saved.examAt,
      hours: saved.hours,
      plan,
      selectedTags: [],
      savedAt: saved.savedAt,
      ...overrides,
    });
    const first = historyEntry('plan-1');
    const second = historyEntry('plan-2', { hours: 3 });
    addCramHistoryEntry(first);
    addCramHistoryEntry(second);

    expect(removeCramHistoryEntry('plan-1').map((entry) => entry.id)).toEqual([
      'plan-2',
    ]);
    expect(loadCramHistory().map((entry) => entry.id)).toEqual(['plan-2']);
  });

  it('removes one past session and persists the rest', () => {
    const block: CramSessionBlockResult = {
      blockId: 'block-1',
      blockTitle: 'Priority sprint',
      cardIds: ['card-1'],
      ratings: { 'card-1': 1 },
      skipped: [],
      completedAt: new Date().toISOString(),
    };
    const sessionEntry = (
      id: string,
      savedAt: string,
    ): CramSessionHistoryEntry => ({
      id,
      savedAt,
      examAt: saved.examAt,
      hours: 2,
      blocks: [block],
      plan,
      selectedTags: [],
    });
    const first = sessionEntry('session-1', new Date().toISOString());
    const second = sessionEntry(
      'session-2',
      new Date(Date.now() + 60_000).toISOString(),
    );
    addCramSessionHistoryEntry(first);
    addCramSessionHistoryEntry(second);

    expect(removeCramSessionHistoryEntry('session-1').map((entry) => entry.id)).toEqual([
      'session-2',
    ]);
    expect(loadCramSessionHistory().map((entry) => entry.id)).toEqual(['session-2']);
  });
});

describe('Cram history bundle', () => {
  beforeEach(() => {
    const store = new Map<string, string>();
    vi.stubGlobal('window', {
      localStorage: {
        getItem: (key: string) => store.get(key) ?? null,
        setItem: (key: string, value: string) => {
          store.set(key, value);
        },
        removeItem: (key: string) => {
          store.delete(key);
        },
        clear: () => store.clear(),
      },
    } as unknown as Window);
  });

  it('builds and parses a history bundle round trip', () => {
    const historyEntry = (id: string): CramHistoryEntry => ({
      id,
      createdAt: new Date().toISOString(),
      version: 1,
      examAt: saved.examAt,
      hours: 2,
      plan,
      selectedTags: [],
      savedAt: saved.savedAt,
    });
    const block: CramSessionBlockResult = {
      blockId: 'block-1',
      blockTitle: 'Priority sprint',
      cardIds: ['card-1'],
      ratings: { 'card-1': 1 },
      skipped: [],
      completedAt: new Date().toISOString(),
    };
    const sessionEntry: CramSessionHistoryEntry = {
      id: 'session-1',
      savedAt: new Date().toISOString(),
      examAt: saved.examAt,
      hours: 2,
      blocks: [block],
      plan,
      selectedTags: [],
    };
    addCramHistoryEntry(historyEntry('plan-1'));
    addCramSessionHistoryEntry(sessionEntry);

    const bundle = buildCramHistoryBundle();
    expect(parseCramHistoryBundle(JSON.parse(JSON.stringify(bundle)))).toEqual(bundle);
  });

  it('merges imported entries without duplicating existing ones', () => {
    const historyEntry = (id: string): CramHistoryEntry => ({
      id,
      createdAt: new Date().toISOString(),
      version: 1,
      examAt: saved.examAt,
      hours: 2,
      plan,
      selectedTags: [],
      savedAt: saved.savedAt,
    });
    addCramHistoryEntry(historyEntry('plan-1'));
    const bundle = buildCramHistoryBundle();
    const merged = mergeCramHistoryBundle(bundle);

    expect(merged.recentPlans.map((entry) => entry.id)).toEqual(['plan-1']);
  });

  it('round-trips a single plan export and rejects malformed plans', () => {
    const historyEntry = (id: string): CramHistoryEntry => ({
      id,
      createdAt: new Date().toISOString(),
      version: 1,
      examAt: saved.examAt,
      hours: 2,
      plan,
      selectedTags: [],
      savedAt: saved.savedAt,
    });
    addCramHistoryEntry(historyEntry('plan-1'));
    const entry = loadCramHistory()[0];
    if (!entry) throw new Error('expected a recent plan');
    const exported = buildCramPlanExport(entry);

    expect(parseCramPlanExport(exported)).toEqual(entry);
    expect(parseCramPlanExport({ ...exported, plan: { id: 'broken' } })).toBeNull();
  });

  it('reports skipped invalid entries', () => {
    const historyEntry = (id: string): CramHistoryEntry => ({
      id,
      createdAt: new Date().toISOString(),
      version: 1,
      examAt: saved.examAt,
      hours: 2,
      plan,
      selectedTags: [],
      savedAt: saved.savedAt,
    });
    addCramHistoryEntry(historyEntry('plan-1'));
    const bundle = buildCramHistoryBundle();
    const result = parseCramHistoryBundleDetailed({
      ...bundle,
      recentPlans: [...bundle.recentPlans, { id: 'broken', version: 1 }],
    });

    expect(result?.skippedRecentPlans).toBe(1);
    expect(result?.skippedPastSessions).toBe(0);
    expect(result?.bundle.recentPlans.map((entry) => entry.id)).toEqual(['plan-1']);
  });

  it('builds a CSV with escaped topics and session totals', () => {
    const historyEntry = (id: string): CramHistoryEntry => ({
      id,
      createdAt: new Date().toISOString(),
      version: 1,
      examAt: saved.examAt,
      hours: 2,
      plan,
      selectedTags: [],
      savedAt: saved.savedAt,
    });
    addCramHistoryEntry(historyEntry('plan-1'));
    const tagged = historyEntry('plan-2');
    tagged.selectedTags = ['biology, chem'];
    addCramHistoryEntry(tagged);
    const block: CramSessionBlockResult = {
      blockId: 'block-1',
      blockTitle: 'Priority sprint',
      cardIds: ['card-1'],
      ratings: { 'card-1': 1 },
      skipped: [],
      completedAt: new Date().toISOString(),
    };
    addCramSessionHistoryEntry({
      id: 'session-1',
      savedAt: new Date().toISOString(),
      examAt: saved.examAt,
      hours: 2,
      blocks: [block],
      plan,
      selectedTags: [],
    });

    const csv = buildCramHistoryCsv(buildCramHistoryBundle());
    const lines = csv.trimEnd().split('\r\n');

    expect(lines).toHaveLength(4);
    expect(csv).toContain('"biology, chem"');
    expect(csv).toContain('recent_plan,plan-2,');
    expect(csv).toContain('past_session,session-1,');
    expect(csv).toContain('1,0,0,1');
  });
});