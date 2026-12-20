import type { CramBlock, CramPlan } from '@study-planner/shared';

export const CRAM_PLAN_STORAGE_KEY = 'study-planner:cram-plan:v1';
export const CRAM_HISTORY_STORAGE_KEY = 'study-planner:cram-history:v1';

const MAX_CRAM_HISTORY = 5;

export interface SavedCramPlan {
  version: 1;
  examAt: string;
  hours: number;
  plan: CramPlan;
  selectedTags: string[];
  savedAt: string;
}

export interface CramHistoryEntry extends SavedCramPlan {
  id: string;
  createdAt: string;
}

export interface CramSessionBlockResult {
  blockId: string;
  blockTitle: string;
  cardIds: string[];
  ratings: Record<string, 1 | 2 | 3 | 4>;
  skipped: string[];
  completedAt: string;
}

export const CRAM_SESSION_STORAGE_KEY = 'study-planner:cram-session:v1';
export const CRAM_SESSION_HISTORY_STORAGE_KEY = 'study-planner:cram-session-history:v1';

export interface CramSessionHistoryEntry {
  id: string;
  savedAt: string;
  examAt: string;
  hours: number;
  blocks: CramSessionBlockResult[];
  plan?: CramPlan;
  selectedTags?: string[];
}

const MAX_CRAM_SESSION_RESULTS = 20;
const MAX_CRAM_SESSION_HISTORY = 10;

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

function isCramHistoryEntry(value: unknown): value is CramHistoryEntry {
  if (!isRecord(value)) return false;
  return (
    typeof value.id === 'string' &&
    value.id.length > 0 &&
    typeof value.createdAt === 'string' &&
    isCramPlan(value.plan) &&
    typeof value.examAt === 'string' &&
    typeof value.hours === 'number' &&
    Number.isFinite(value.hours) &&
    value.hours > 0 &&
    Array.isArray(value.selectedTags) &&
    value.selectedTags.every((tag) => typeof tag === 'string')
  );
}

export function parseCramHistoryEntry(value: unknown): CramHistoryEntry | null {
  if (!isCramHistoryEntry(value)) return null;
  const saved = parseSavedCramPlan(JSON.stringify(value));
  if (!saved) return null;
  return { ...saved, id: value.id, createdAt: value.createdAt };
}

export function loadCramHistory(): CramHistoryEntry[] {
  if (typeof window === 'undefined') return [];

  try {
    const raw = window.localStorage.getItem(CRAM_HISTORY_STORAGE_KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];

    const now = Date.now();
    return parsed
      .map(parseCramHistoryEntry)
      .filter((entry): entry is CramHistoryEntry =>
        entry !== null && new Date(entry.examAt).getTime() > now,
      )
      .slice(0, MAX_CRAM_HISTORY);
  } catch {
    return [];
  }
}

function historySignature(entry: CramHistoryEntry): string {
  return [
    entry.examAt,
    entry.hours,
    entry.selectedTags.join(','),
    entry.plan.blocks.map((block) => block.cardIds.join(',')).join('|'),
  ].join('::');
}

export function addCramHistoryEntry(entry: CramHistoryEntry): CramHistoryEntry[] {
  const next = [entry, ...loadCramHistory().filter((item) => item.id !== entry.id)];
  const unique = next.filter(
    (item, index) =>
      next.findIndex((candidate) => historySignature(candidate) === historySignature(item)) ===
    index,
  );
  const trimmed = unique.slice(0, MAX_CRAM_HISTORY);

  try {
    window.localStorage.setItem(CRAM_HISTORY_STORAGE_KEY, JSON.stringify(trimmed));
  } catch {
    // History is best-effort; the current plan still works.
  }

  return trimmed;
}

export function removeCramHistoryEntry(id: string): CramHistoryEntry[] {
  const next = loadCramHistory().filter((entry) => entry.id !== id);
  try {
    window.localStorage.setItem(CRAM_HISTORY_STORAGE_KEY, JSON.stringify(next));
  } catch {
    // Deleting is best-effort; the in-memory list still updates.
  }
  return next;
}

export function clearCramHistoryStorage(): void {
  try {
    window.localStorage.removeItem(CRAM_HISTORY_STORAGE_KEY);
  } catch {
    // Ignore storage failures; clearing is best-effort.
  }
}

export function parseCramSessionBlockResult(
  value: unknown,
): CramSessionBlockResult | null {
  if (!isRecord(value)) return null;
  if (
    typeof value.blockId !== 'string' ||
    value.blockId.length === 0 ||
    typeof value.blockTitle !== 'string' ||
    !Array.isArray(value.cardIds) ||
    !value.cardIds.every((id) => typeof id === 'string') ||
    !isRecord(value.ratings) ||
    !Array.isArray(value.skipped) ||
    !value.skipped.every((id) => typeof id === 'string') ||
    typeof value.completedAt !== 'string' ||
    Number.isNaN(Date.parse(value.completedAt))
  ) {
    return null;
  }

  const ratings: Record<string, 1 | 2 | 3 | 4> = {};
  for (const [cardId, rating] of Object.entries(value.ratings)) {
    if (rating !== 1 && rating !== 2 && rating !== 3 && rating !== 4) return null;
    ratings[cardId] = rating;
  }

  return {
    blockId: value.blockId,
    blockTitle: value.blockTitle,
    cardIds: [...value.cardIds],
    ratings,
    skipped: [...value.skipped],
    completedAt: value.completedAt,
  };
}

export function loadCramSessionResults(): CramSessionBlockResult[] {
  if (typeof window === 'undefined') return [];

  try {
    const raw = window.localStorage.getItem(CRAM_SESSION_STORAGE_KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];

    const results = parsed
      .map(parseCramSessionBlockResult)
      .filter((result): result is CramSessionBlockResult => result !== null);
    const byBlockId = new Map<string, CramSessionBlockResult>();
    for (const result of results) byBlockId.set(result.blockId, result);
    return [...byBlockId.values()].slice(-MAX_CRAM_SESSION_RESULTS);
  } catch {
    return [];
  }
}

export function saveCramSessionResults(
  results: CramSessionBlockResult[],
): void {
  try {
    window.localStorage.setItem(
      CRAM_SESSION_STORAGE_KEY,
      JSON.stringify(results.slice(-MAX_CRAM_SESSION_RESULTS)),
    );
  } catch {
    // Session history is best-effort; the current session still works.
  }
}

export function clearCramSessionResultsStorage(): void {
  try {
    window.localStorage.removeItem(CRAM_SESSION_STORAGE_KEY);
  } catch {
    // Ignore storage failures; clearing is best-effort.
  }
}

export function parseCramSessionHistoryEntry(
  value: unknown,
): CramSessionHistoryEntry | null {
  if (!isRecord(value)) return null;
  if (
    typeof value.id !== 'string' ||
    value.id.length === 0 ||
    typeof value.savedAt !== 'string' ||
    Number.isNaN(Date.parse(value.savedAt)) ||
    typeof value.examAt !== 'string' ||
    Number.isNaN(Date.parse(value.examAt)) ||
    typeof value.hours !== 'number' ||
    !Number.isFinite(value.hours) ||
    value.hours <= 0 ||
    !Array.isArray(value.blocks)
  ) {
    return null;
  }

  const blocks = value.blocks
    .map(parseCramSessionBlockResult)
    .filter((block): block is CramSessionBlockResult => block !== null);
  if (blocks.length !== value.blocks.length) return null;

  const selectedTags = Array.isArray(value.selectedTags)
    ? value.selectedTags.filter((tag): tag is string => typeof tag === 'string')
    : [];
  let plan: CramPlan | undefined;
  if (value.plan !== undefined) {
    const parsedPlan = parseSavedCramPlan(
      JSON.stringify({
        version: 1,
        examAt: value.examAt,
        hours: value.hours,
        plan: value.plan,
        selectedTags,
        savedAt: value.savedAt,
      }),
    );
    if (!parsedPlan) return null;
    plan = parsedPlan.plan;
  }

  return {
    id: value.id,
    savedAt: value.savedAt,
    examAt: value.examAt,
    hours: value.hours,
    blocks,
    plan,
    selectedTags,
  };
}

export function loadCramSessionHistory(): CramSessionHistoryEntry[] {
  if (typeof window === 'undefined') return [];

  try {
    const raw = window.localStorage.getItem(CRAM_SESSION_HISTORY_STORAGE_KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];

    const entries = parsed
      .map(parseCramSessionHistoryEntry)
      .filter((entry): entry is CramSessionHistoryEntry => entry !== null);
    const byId = new Map<string, CramSessionHistoryEntry>();
    for (const entry of entries) byId.set(entry.id, entry);
    return [...byId.values()].slice(-MAX_CRAM_SESSION_HISTORY);
  } catch {
    return [];
  }
}

export function addCramSessionHistoryEntry(
  entry: CramSessionHistoryEntry,
): CramSessionHistoryEntry[] {
  const next = [entry, ...loadCramSessionHistory().filter((item) => item.id !== entry.id)];
  const unique = next.filter(
    (item, index) =>
      next.findIndex((candidate) => candidate.savedAt === item.savedAt) === index,
  );
  const trimmed = unique.slice(0, MAX_CRAM_SESSION_HISTORY);

  try {
    window.localStorage.setItem(
      CRAM_SESSION_HISTORY_STORAGE_KEY,
      JSON.stringify(trimmed),
    );
  } catch {
    // History is best-effort; the current session still works.
  }

  return trimmed;
}

export function removeCramSessionHistoryEntry(
  id: string,
): CramSessionHistoryEntry[] {
  const next = loadCramSessionHistory().filter((entry) => entry.id !== id);
  try {
    window.localStorage.setItem(CRAM_SESSION_HISTORY_STORAGE_KEY, JSON.stringify(next));
  } catch {
    // Deleting is best-effort; the in-memory list still updates.
  }
  return next;
}

export function clearCramSessionHistoryStorage(): void {
  try {
    window.localStorage.removeItem(CRAM_SESSION_HISTORY_STORAGE_KEY);
  } catch {
    // Ignore storage failures; clearing is best-effort.
  }
}

export interface CramActiveBlockState {
  block: CramBlock;
  index: number;
  ratings: Record<string, 1 | 2 | 3 | 4>;
  skipped: string[];
  elapsed: number;
  paused: boolean;
  updatedAt: string;
}

export const CRAM_ACTIVE_BLOCK_STORAGE_KEY = 'study-planner:cram-active-block:v1';

export function parseCramActiveBlockState(
  value: unknown,
): CramActiveBlockState | null {
  if (!isRecord(value)) return null;
  const block = value.block;
  if (!isCramBlock(block)) return null;

  const index = value.index;
  const ratingsValue = value.ratings;
  const skippedValue = value.skipped;
  const elapsed = value.elapsed;
  const paused = value.paused;
  const updatedAt = value.updatedAt;

  if (
      typeof index !== 'number' ||
      !Number.isInteger(index) ||
    index < 0 ||
    index >= block.cardIds.length ||
    !isRecord(ratingsValue) ||
    !Array.isArray(skippedValue) ||
    !skippedValue.every((id) => typeof id === 'string') ||
    typeof elapsed !== 'number' ||
    !Number.isFinite(elapsed) ||
    elapsed < 0 ||
    typeof paused !== 'boolean' ||
    typeof updatedAt !== 'string' ||
    Number.isNaN(Date.parse(updatedAt))
  ) {
    return null;
  }

  const ratings: Record<string, 1 | 2 | 3 | 4> = {};
  for (const [cardId, rating] of Object.entries(ratingsValue)) {
    if (rating !== 1 && rating !== 2 && rating !== 3 && rating !== 4) return null;
    ratings[cardId] = rating;
  }

  return {
    block,
    index,
    ratings,
    skipped: [...skippedValue],
    elapsed,
    paused,
    updatedAt,
  };
}

export function loadCramActiveBlockState(): CramActiveBlockState | null {
  if (typeof window === 'undefined') return null;

  try {
    const raw = window.localStorage.getItem(CRAM_ACTIVE_BLOCK_STORAGE_KEY);
    if (!raw) return null;
    return parseCramActiveBlockState(JSON.parse(raw));
  } catch {
    return null;
  }
}

export function saveCramActiveBlockState(state: CramActiveBlockState): void {
  try {
    window.localStorage.setItem(CRAM_ACTIVE_BLOCK_STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Resume state is best-effort; the current session still works.
  }
}

export function clearCramActiveBlockStorage(): void {
  try {
    window.localStorage.removeItem(CRAM_ACTIVE_BLOCK_STORAGE_KEY);
  } catch {
    // Ignore storage failures; clearing is best-effort.
  }
}

export interface CramHistoryBundle {
  version: 1;
  exportedAt: string;
  recentPlans: CramHistoryEntry[];
  pastSessions: CramSessionHistoryEntry[];
}

export function buildCramHistoryBundle(): CramHistoryBundle {
  return {
    version: 1,
    exportedAt: new Date().toISOString(),
    recentPlans: loadCramHistory(),
    pastSessions: loadCramSessionHistory(),
  };
}

export interface CramHistoryBundleParseResult {
  bundle: CramHistoryBundle;
  skippedRecentPlans: number;
  skippedPastSessions: number;
}

export function parseCramHistoryBundleDetailed(
  value: unknown,
): CramHistoryBundleParseResult | null {
  if (!isRecord(value)) return null;
  if (
    value.version !== 1 ||
    typeof value.exportedAt !== 'string' ||
    Number.isNaN(Date.parse(value.exportedAt)) ||
    !Array.isArray(value.recentPlans) ||
    !Array.isArray(value.pastSessions)
  ) {
    return null;
  }

  const recentPlans = value.recentPlans
    .map(parseCramHistoryEntry)
    .filter((entry): entry is CramHistoryEntry => entry !== null);
  const pastSessions = value.pastSessions
    .map(parseCramSessionHistoryEntry)
    .filter((entry): entry is CramSessionHistoryEntry => entry !== null);

  return {
    bundle: {
      version: 1,
      exportedAt: value.exportedAt,
      recentPlans,
      pastSessions,
    },
    skippedRecentPlans: value.recentPlans.length - recentPlans.length,
    skippedPastSessions: value.pastSessions.length - pastSessions.length,
  };
}

export function parseCramHistoryBundle(value: unknown): CramHistoryBundle | null {
  return parseCramHistoryBundleDetailed(value)?.bundle ?? null;
}

export interface CramPlanExport {
  version: 1;
  exportedAt: string;
  plan: CramHistoryEntry;
}

export function buildCramPlanExport(entry: CramHistoryEntry): CramPlanExport {
  return {
    version: 1,
    exportedAt: new Date().toISOString(),
    plan: entry,
  };
}

export function parseCramPlanExport(value: unknown): CramHistoryEntry | null {
  if (!isRecord(value)) return null;
  if (
    value.version !== 1 ||
    typeof value.exportedAt !== 'string' ||
    Number.isNaN(Date.parse(value.exportedAt)) ||
    !isRecord(value.plan)
  ) {
    return null;
  }
  return parseCramHistoryEntry(value.plan);
}

export function mergeCramHistoryBundle(bundle: CramHistoryBundle): {
  recentPlans: CramHistoryEntry[];
  pastSessions: CramSessionHistoryEntry[];
} {
  const recentPlans = (() => {
    let list = loadCramHistory();
    for (const entry of bundle.recentPlans) list = addCramHistoryEntry(entry);
    return list;
  })();
  const pastSessions = (() => {
    let list = loadCramSessionHistory();
    for (const entry of bundle.pastSessions) list = addCramSessionHistoryEntry(entry);
    return list;
  })();

  return { recentPlans, pastSessions };
}

function csvEscape(value: string | number | null | undefined): string {
  const text = value === null || value === undefined ? '' : String(value);
  return /[",\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

export function buildCramHistoryCsv(bundle: CramHistoryBundle): string {
  const rows: Array<Array<string | number | null | undefined>> = [
    [
      'type',
      'id',
      'exam_at',
      'hours',
      'topics',
      'blocks',
      'cards',
      'rated',
      'skipped',
      'accuracy_percent',
      'weak_cards',
      'saved_at',
    ],
  ];

  for (const entry of bundle.recentPlans) {
    rows.push([
      'recent_plan',
      entry.id,
      new Date(entry.examAt).toISOString(),
      entry.hours,
      (entry.selectedTags ?? []).join('|'),
            entry.plan.blocks.length,
      entry.plan.coveredCardCount,
      '',
      '',
      '',
      '',
      new Date(entry.createdAt).toISOString(),
    ]);
  }

  for (const entry of bundle.pastSessions) {
    const rated = entry.blocks.reduce(
      (total, block) => total + Object.keys(block.ratings).length,
      0,
    );
    const skipped = entry.blocks.reduce(
      (total, block) => total + block.skipped.length,
      0,
    );
    const again = entry.blocks.reduce(
      (total, block) =>
        total + Object.values(block.ratings).filter((rating) => rating === 1).length,
      0,
    );
    const hard = entry.blocks.reduce(
      (total, block) =>
        total + Object.values(block.ratings).filter((rating) => rating === 2).length,
      0,
    );
    const weakCards = entry.blocks.reduce(
      (total, block) =>
        total +
        block.cardIds.filter((id) => (block.ratings[id] ?? 3) <= 2).length,
      0,
    );
    const accuracy = rated > 0 ? Math.round(((rated - again - hard) / rated) * 100) : null;

    rows.push([
      'past_session',
      entry.id,
      new Date(entry.examAt).toISOString(),
      entry.hours,
      (entry.selectedTags ?? []).join('|'),
            entry.blocks.length,
      entry.plan?.coveredCardCount ?? 0,
      rated,
      skipped,
      accuracy,
      weakCards,
      new Date(entry.savedAt).toISOString(),
    ]);
  }

  return `${rows.map((row) => row.map(csvEscape).join(',')).join('\r\n')}\r\n`;
}