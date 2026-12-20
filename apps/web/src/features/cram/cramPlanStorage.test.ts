import { describe, expect, it } from 'vitest';
import type { CramPlan } from '@study-planner/shared';
import {
  parseCramActiveBlockState,
  parseCramHistoryEntry,
  parseCramSessionBlockResult,
  parseCramSessionHistoryEntry,
  parseSavedCramPlan,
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