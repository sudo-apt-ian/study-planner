import type { CramBlock, CramPlan } from '@study-planner/shared';

export const CRAM_PLAN_STORAGE_KEY = 'study-planner:cram-plan:v1';

export interface SavedCramPlan {
  version: 1;
  examAt: string;
  hours: number;
  plan: CramPlan;
  selectedTags: string[];
  savedAt: string;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

function isCramBlock(value: unknown): value is CramBlock {
  if (!isRecord(value)) return false;
  return (
    typeof value.id === 'string' &&
    typeof value.title === 'string' &&
    (value.kind === 'priority' || value.kind === 'mixed') &&
    Array.isArray(value.cardIds) &&
    value.cardIds.every((id) => typeof id === 'string') &&
    typeof value.studyMinutes === 'number' &&
    typeof value.breakAfterMinutes === 'number' &&
    typeof value.startMinute === 'number' &&
    typeof value.endMinute === 'number' &&
    typeof value.reason === 'string'
  );
}

function isCramPlan(value: unknown): value is CramPlan {
  if (!isRecord(value)) return false;
  return (
    typeof value.totalStudyMinutes === 'number' &&
    typeof value.totalBreakMinutes === 'number' &&
    typeof value.coveredCardCount === 'number' &&
    typeof value.uncoveredCardCount === 'number' &&
    (value.warning === null || typeof value.warning === 'string') &&
    Array.isArray(value.blocks) &&
    value.blocks.every(isCramBlock)
  );
}

export function parseSavedCramPlan(raw: string | null): SavedCramPlan | null {
  if (!raw) return null;

  try {
    const value: unknown = JSON.parse(raw);
    if (!isRecord(value)) return null;
    if (value.version !== 1) return null;
    if (typeof value.examAt !== 'string' || Number.isNaN(Date.parse(value.examAt))) return null;
    if (typeof value.hours !== 'number' || !Number.isFinite(value.hours) || value.hours <= 0) {
      return null;
    }
    if (!isCramPlan(value.plan)) return null;

    return {
      version: 1,
      examAt: value.examAt,
      hours: value.hours,
      plan: value.plan,
      selectedTags: Array.isArray(value.selectedTags)
        ? value.selectedTags.filter((tag): tag is string => typeof tag === 'string')
        : [],
      savedAt: typeof value.savedAt === 'string' ? value.savedAt : new Date().toISOString(),
    };
  } catch {
    return null;
  }
}

export function loadSavedCramPlan(): SavedCramPlan | null {
  if (typeof window === 'undefined') return null;

  const raw = window.localStorage.getItem(CRAM_PLAN_STORAGE_KEY);
  const saved = parseSavedCramPlan(raw);
  if (!saved) {
    if (raw) clearCramPlanStorage();
    return null;
  }

  if (new Date(saved.examAt).getTime() <= Date.now()) {
    clearCramPlanStorage();
    return null;
  }

  return saved;
}

export function saveCramPlan(saved: SavedCramPlan): void {
  try {
    window.localStorage.setItem(CRAM_PLAN_STORAGE_KEY, JSON.stringify(saved));
  } catch {
    // Storage can be unavailable in private mode or when full; the page still works.
  }
}

export function clearCramPlanStorage(): void {
  try {
    window.localStorage.removeItem(CRAM_PLAN_STORAGE_KEY);
  } catch {
    // Ignore storage failures; clearing is best-effort.
  }
}