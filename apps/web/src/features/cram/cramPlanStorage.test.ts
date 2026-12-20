import { describe, expect, it } from 'vitest';
import type { CramPlan } from '@study-planner/shared';
import {
  parseCramHistoryEntry,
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

  it('rejects malformed data', () => {
    expect(parseSavedCramPlan('not json')).toBeNull();
    expect(parseSavedCramPlan(JSON.stringify({ ...saved, version: 2 }))).toBeNull();
    expect(
      parseSavedCramPlan(JSON.stringify({ ...saved, plan: { ...plan, blocks: 'nope' } })),
    ).toBeNull();
    expect(parseSavedCramPlan(JSON.stringify({ ...saved, hours: 0 }))).toBeNull();
  });
});