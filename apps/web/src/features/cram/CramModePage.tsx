import {
  buildCramFallbackPlan,
  buildCramPlan,
  filterCardsByTags,
  minutesUntilExam,
  type CramBlock,
  type CramPlan,
  type ReviewCard,
} from '@study-planner/shared';
import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft, Clock, Sparkles, TimerReset, Trash2, Zap } from 'lucide-react';
import { RichCardText } from '@/lib/cardText';
import { ConfirmDialog } from '../../components/ConfirmDialog';
import { Modal } from '../../components/Modal';
import { useReviewQueue, useSubmitReview } from '../reviews/reviewsApi';
import {
  addCramHistoryEntry,
  addCramSessionHistoryEntry,
  clearCramHistoryStorage,
  clearCramPlanStorage,
  clearCramActiveBlockStorage,
  clearCramSessionHistoryStorage,
  clearCramSessionResultsStorage,
  loadCramActiveBlockState,
  loadCramHistory,
  loadCramSessionHistory,
  loadCramSessionResults,
  loadSavedCramPlan,
  buildCramHistoryBundle,
  buildCramHistoryCsv,
  buildCramPlanExport,
  mergeCramHistoryBundle,
  parseCramHistoryBundleDetailed,
  parseCramPlanExport,
  removeCramHistoryEntry,
  removeCramSessionHistoryEntry,
  saveCramActiveBlockState,
  saveCramPlan,
  saveCramSessionResults,
  type CramActiveBlockState,
  type CramHistoryEntry,
  type CramSessionBlockResult,
  type CramSessionHistoryEntry,
} from './cramPlanStorage';

type CramBlockSummary = CramSessionBlockResult;

function toDateTimeLocal(value: Date): string {
  const pad = (part: number) => part.toString().padStart(2, '0');
  return (
    `${value.getFullYear()}-${pad(value.getMonth() + 1)}-${pad(value.getDate())}T` +
    `${pad(value.getHours())}:${pad(value.getMinutes())}`
  );
}

function defaultExamAt(): string {
  const date = new Date(Date.now() + 24 * 60 * 60 * 1000);
  date.setHours(9, 0, 0, 0);
  return toDateTimeLocal(date);
}

function formatClock(minutes: number): string {
  const hours = Math.floor(minutes / 60);
  const mins = minutes % 60;
  return `${hours}:${mins.toString().padStart(2, '0')}`;
}

function formatElapsed(totalSeconds: number): string {
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;
  return `${hours}:${minutes.toString().padStart(2, '0')}:${seconds.toString().padStart(2, '0')}`;
}

function formatDuration(minutes: number): string {
  if (minutes < 60) {
    return `${minutes} minute${minutes === 1 ? '' : 's'}`;
  }
  const hours = Math.floor(minutes / 60);
  const mins = minutes % 60;
  if (mins === 0) return `${hours} hour${hours === 1 ? '' : 's'}`;
  return `${hours} hour${hours === 1 ? '' : 's'} ${mins} minute${mins === 1 ? '' : 's'}`;
}

export function CramModePage() {
  const queue = useReviewQueue();
  const submitReview = useSubmitReview();
  const [restoredPlan] = useState(loadSavedCramPlan);
  const [examAt, setExamAt] = useState(restoredPlan?.examAt ?? defaultExamAt);
  const [hours, setHours] = useState(restoredPlan?.hours ?? 2);
  const [selectedTags, setSelectedTags] = useState<string[]>(
    restoredPlan?.selectedTags ?? [],
  );
  const [plan, setPlan] = useState<CramPlan | null>(restoredPlan?.plan ?? null);
  const [activeBlockState, setActiveBlockState] = useState<CramActiveBlockState | null>(null);
  const [resumePrompt, setResumePrompt] = useState<CramActiveBlockState | null>(() => {
    const saved = loadCramActiveBlockState();
    if (!saved || !plan) {
      if (saved) clearCramActiveBlockStorage();
      return null;
    }
    return saved;
  });
  const activeBlock = activeBlockState?.block ?? null;
  const [restored, setRestored] = useState(Boolean(restoredPlan));
  const [history, setHistory] = useState<CramHistoryEntry[]>(loadCramHistory);
  const [loadedNotice, setLoadedNotice] = useState<string | null>(null);
  const [sessionResults, setSessionResults] = useState<CramBlockSummary[]>(loadCramSessionResults);
  const [sessionHistory, setSessionHistory] = useState<CramSessionHistoryEntry[]>(loadCramSessionHistory);
  const [sessionNotice, setSessionNotice] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [pendingHistoryDelete, setPendingHistoryDelete] = useState<CramHistoryEntry | null>(null);
  const [pendingSessionDelete, setPendingSessionDelete] = useState<
    CramSessionHistoryEntry | null
  >(null);
  const pendingDelete = pendingHistoryDelete ?? pendingSessionDelete;
  const [pendingClearAll, setPendingClearAll] = useState(false);
  const [expandedSessionId, setExpandedSessionId] = useState<string | null>(null);
  const [showShortcuts, setShowShortcuts] = useState(false);
  const historyFileRef = useRef<HTMLInputElement>(null);
  const planFileRef = useRef<HTMLInputElement>(null);

  const cards = queue.data?.cards ?? [];
  const cardsById = useMemo(
    () => new Map(cards.map((card) => [card.id, card])),
    [cards],
  );
  const filteredCards = useMemo(
    () => filterCardsByTags(cards, selectedTags),
    [cards, selectedTags],
  );
  const pastSessionTotals = useMemo(() => {
    const blocks = sessionHistory.reduce(
      (total, entry) => total + entry.blocks.length,
      0,
    );
    const rated = sessionHistory.reduce(
      (total, entry) =>
        total +
        entry.blocks.reduce(
          (blockTotal, block) => blockTotal + Object.keys(block.ratings).length,
          0,
        ),
      0,
    );
    const skipped = sessionHistory.reduce(
      (total, entry) =>
        total + entry.blocks.reduce((blockTotal, block) => blockTotal + block.skipped.length, 0),
      0,
    );
    const again = sessionHistory.reduce(
      (total, entry) =>
        total +
        entry.blocks.reduce(
          (blockTotal, block) =>
            blockTotal +
            Object.values(block.ratings).filter((rating) => rating === 1).length,
          0,
        ),
      0,
    );
    const hard = sessionHistory.reduce(
      (total, entry) =>
        total +
        entry.blocks.reduce(
          (blockTotal, block) =>
            blockTotal +
            Object.values(block.ratings).filter((rating) => rating === 2).length,
          0,
        ),
      0,
    );
    const accuracy =
      rated > 0 ? Math.round(((rated - again - hard) / rated) * 100) : null;

    return {
      count: sessionHistory.length,
      blocks,
      rated,
      skipped,
      accuracy,
    };
  }, [sessionHistory]);
  const examMinutes = minutesUntilExam(examAt);
  const tagOptions = useMemo(() => {
    const labels = new Map<string, string>();
    for (const card of cards) {
      for (const tag of card.tags) {
        const key = tag.toLowerCase();
        if (!labels.has(key)) labels.set(key, tag);
      }
    }
    return Array.from(labels.entries()).sort(([a], [b]) => a.localeCompare(b));
  }, [cards]);

  const toggleTag = (tag: string) => {
    setSelectedTags((current) =>
      current.includes(tag)
        ? current.filter((value) => value !== tag)
        : [...current, tag],
    );
    setPlan(null);
    setActiveBlockState(null);
    clearCramActiveBlockStorage();
    setRestored(false);
    clearCramPlanStorage();
    setActionError(null);
  };

  const startFallback = () => {
    setActionError(null);
    if (filteredCards.length === 0) {
      setActionError('No due cards match the selected topics.');
      return;
    }
    if (minutesUntilExam(examAt) < 10) {
      setActionError('You need at least 10 minutes before the exam for a fallback plan.');
      return;
    }
    const nextPlan = buildCramFallbackPlan(filteredCards, new Date());
    const nextHours = 0.25;
    setHours(nextHours);
    setPlan(nextPlan);
    setActiveBlockState(null);
    clearCramActiveBlockStorage();
    setSessionResults([]);
    clearCramSessionResultsStorage();
    setRestored(false);
    saveCramPlan({
      version: 1,
      examAt,
      hours: nextHours,
      plan: nextPlan,
      selectedTags,
      savedAt: new Date().toISOString(),
    });
    recordPlan(nextPlan, nextHours);
  };

  const handleBlockComplete = (summary: CramBlockSummary) => {
    setActiveBlockState(null);
    clearCramActiveBlockStorage();
    setSessionResults((previous) => {
      const next = [
        ...previous.filter((item) => item.blockId !== summary.blockId),
        summary,
      ];
      saveCramSessionResults(next);
      return next;
    });
  };

  const clearSessionResults = () => {
    setSessionResults([]);
    clearCramSessionResultsStorage();
  };

  const saveSession = () => {
    if (sessionResults.length === 0) return;
    const now = new Date().toISOString();
    const entry: CramSessionHistoryEntry = {
      id: `${now}-${Math.random().toString(36).slice(2)}`,
      savedAt: now,
      examAt,
      hours,
      blocks: sessionResults,
      plan: plan ?? undefined,
      selectedTags,
    };
    setSessionHistory(addCramSessionHistoryEntry(entry));
    setSessionNotice('Session saved.');
  };

  const buildSessionSummaryText = () => {
    const rated = sessionResults.reduce(
      (total, result) => total + Object.keys(result.ratings).length,
      0,
    );
    const skipped = sessionResults.reduce(
      (total, result) => total + result.skipped.length,
      0,
    );
    const again = sessionResults.reduce(
      (total, result) =>
        total + Object.values(result.ratings).filter((rating) => rating === 1).length,
      0,
    );
    const hard = sessionResults.reduce(
      (total, result) =>
        total + Object.values(result.ratings).filter((rating) => rating === 2).length,
      0,
    );
    const accuracy = rated > 0 ? Math.round(((rated - again - hard) / rated) * 100) : null;

    return [
      'Cram session summary',
      `Exam: ${new Date(examAt).toLocaleString()}`,
      `Time available: ${formatDuration(hours * 60)}`,
      `${sessionResults.length} block${sessionResults.length === 1 ? '' : 's'} · ${rated} rated · ${skipped} skipped · Again: ${again} · Hard: ${hard}${
        accuracy === null ? '' : ` · Accuracy: ${accuracy}%`
      }`,
      ...sessionResults.map((result) => {
        const rated = Object.keys(result.ratings).length;
        const skipped = result.skipped.length;
        const again = Object.values(result.ratings).filter(
          (rating) => rating === 1,
        ).length;
        const hard = Object.values(result.ratings).filter(
          (rating) => rating === 2,
        ).length;
        const accuracy =
          rated > 0 ? Math.round(((rated - again - hard) / rated) * 100) : null;
        return `- ${result.blockTitle}: ${result.cardIds.length} cards, ${rated} rated, ${skipped} skipped${
          accuracy === null ? '' : `, Accuracy: ${accuracy}%`
        }`;
      }),
    ].join('\n');
  };

  const copySessionSummary = async () => {
    const text = buildSessionSummaryText();
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(text);
      } else {
        const textarea = document.createElement('textarea');
        textarea.value = text;
        textarea.setAttribute('readonly', '');
        textarea.style.position = 'fixed';
        textarea.style.opacity = '0';
        document.body.appendChild(textarea);
        textarea.select();
        const copied = document.execCommand('copy');
        textarea.remove();
        if (!copied) throw new Error('copy failed');
      }
      setSessionNotice('Summary copied.');
    } catch {
      setSessionNotice('Could not copy summary.');
    }
  };

  const clearSessionHistory = () => {
    clearCramSessionHistoryStorage();
    setSessionHistory([]);
    setSessionNotice('Session history cleared.');
  };

  const confirmDeleteEntry = () => {
    if (!pendingDelete) return;
    if (pendingHistoryDelete) {
      setHistory(removeCramHistoryEntry(pendingHistoryDelete.id));
      setLoadedNotice('Recent plan deleted.');
    }
    if (pendingSessionDelete) {
      setSessionHistory(removeCramSessionHistoryEntry(pendingSessionDelete.id));
      setSessionNotice('Past session deleted.');
    }
    setPendingHistoryDelete(null);
    setPendingSessionDelete(null);
  };

  const cancelDeleteEntry = () => {
    setPendingHistoryDelete(null);
    setPendingSessionDelete(null);
  };

  const clearAllCramData = () => {
    clearPlan();
    clearSessionResults();
    clearCramHistoryStorage();
    setHistory([]);
    clearCramSessionHistoryStorage();
    setSessionHistory([]);
    clearCramActiveBlockStorage();
    setActiveBlockState(null);
    setResumePrompt(null);
    setPendingHistoryDelete(null);
    setPendingSessionDelete(null);
    setPendingClearAll(false);
    setLoadedNotice('All Cram data cleared.');
  };

  const exportHistory = () => {
    const bundle = buildCramHistoryBundle();
    const blob = new Blob([JSON.stringify(bundle, null, 2)], {
      type: 'application/json',
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `study-planner-cram-history-${new Date()
      .toISOString()
      .slice(0, 10)}.json`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
    setLoadedNotice('Cram history exported.');
  };

  const exportHistoryCsv = () => {
    const csv = buildCramHistoryCsv(buildCramHistoryBundle());
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `study-planner-cram-history-${new Date()
      .toISOString()
      .slice(0, 10)}.csv`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
    setLoadedNotice('Cram history CSV exported.');
  };

  const exportPlan = (entry: CramHistoryEntry) => {
    const payload = buildCramPlanExport(entry);
    const blob = new Blob([JSON.stringify(payload, null, 2)], {
      type: 'application/json',
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `study-planner-cram-plan-${entry.id}.json`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
    setLoadedNotice('Cram plan exported.');
  };

  const importPlan = async (file: File) => {
    try {
      const parsed = parseCramPlanExport(JSON.parse(await file.text()) as unknown);
      if (!parsed) {
        setLoadedNotice('Import failed: invalid plan file.');
        return;
      }
      setHistory(addCramHistoryEntry(parsed));
      setLoadedNotice(`Imported plan for ${new Date(parsed.examAt).toLocaleString()}.`);
    } catch {
      setLoadedNotice('Import failed: could not read plan file.');
    } finally {
      if (planFileRef.current) planFileRef.current.value = '';
    }
  };

  const openPlanImport = () => planFileRef.current?.click();

  const importHistory = async (file: File) => {
    try {
      const raw = await file.text();
      const parsed = parseCramHistoryBundleDetailed(JSON.parse(raw) as unknown);
      if (!parsed) {
        setLoadedNotice('Import failed: invalid history file.');
        return;
      }
      const merged = mergeCramHistoryBundle(parsed.bundle);
      setHistory(merged.recentPlans);
      setSessionHistory(merged.pastSessions);
      const skipped =
        parsed.skippedRecentPlans + parsed.skippedPastSessions;
      const skippedText =
        skipped === 0
          ? ''
          : ` · skipped ${skipped} invalid ${skipped === 1 ? 'entry' : 'entries'}`;
      setLoadedNotice(
        `Imported ${parsed.bundle.recentPlans.length} plan(s) and ${parsed.bundle.pastSessions.length} session(s).${skippedText}`,
      );
    } catch {
      setLoadedNotice('Import failed: could not read history file.');
    } finally {
      if (historyFileRef.current) historyFileRef.current.value = '';
    }
  };

  const openHistoryImport = () => historyFileRef.current?.click();

  const loadPastSession = (entry: CramSessionHistoryEntry) => {
    if (!entry.plan) return;
    setExamAt(entry.examAt);
    setHours(entry.hours);
    setSelectedTags(entry.selectedTags ?? []);
    setPlan(entry.plan);
    setActiveBlockState(null);
    clearCramActiveBlockStorage();
    setSessionResults(entry.blocks);
    setRestored(false);
    setLoadedNotice('Loaded a past session.');
    setSessionNotice(null);
    setActionError(null);
    saveCramPlan({
      version: 1,
      examAt: entry.examAt,
      hours: entry.hours,
      plan: entry.plan,
      selectedTags: entry.selectedTags ?? [],
      savedAt: new Date().toISOString(),
    });
  };

  const clearPlan = () => {
    clearCramPlanStorage();
    setPlan(null);
    setActiveBlockState(null);
    clearCramActiveBlockStorage();
    clearSessionResults();
    setHours(2);
    setExamAt(defaultExamAt());
    setRestored(false);
    setLoadedNotice(null);
    setActionError(null);
  };

  const recordPlan = (nextPlan: CramPlan, nextHours: number) => {
    const now = new Date().toISOString();
    const entry: CramHistoryEntry = {
      version: 1,
      examAt,
      hours: nextHours,
      plan: nextPlan,
      selectedTags,
      savedAt: now,
      id: `${now}-${Math.random().toString(36).slice(2)}`,
      createdAt: now,
    };
    setHistory(addCramHistoryEntry(entry));
  };

  const loadRecentPlan = (entry: CramHistoryEntry) => {
    setExamAt(entry.examAt);
    setHours(entry.hours);
    setSelectedTags(entry.selectedTags);
    setPlan(entry.plan);
    setActiveBlockState(null);
    clearCramActiveBlockStorage();
    clearSessionResults();
    setRestored(false);
    setLoadedNotice('Loaded a recent plan.');
    setActionError(null);
    saveCramPlan({
      version: 1,
      examAt: entry.examAt,
      hours: entry.hours,
      plan: entry.plan,
      selectedTags: entry.selectedTags,
      savedAt: new Date().toISOString(),
    });
  };

  const generatePlan = (event: FormEvent) => {
    event.preventDefault();
    setActionError(null);

    const examDate = new Date(examAt);
    if (Number.isNaN(examDate.getTime())) {
      setActionError('Choose a valid exam date and time.');
      return;
    }
    if (examDate.getTime() <= Date.now()) {
      setActionError('The exam time must be in the future.');
      return;
    }
    if (!Number.isFinite(hours) || hours <= 0) {
      setActionError('Enter how many hours you have available.');
      return;
    }
    if (hours * 60 > minutesUntilExam(examAt)) {
      setActionError(
        `You only have ${formatDuration(minutesUntilExam(examAt))} before the exam. Enter a smaller hours value.`,
      );
      return;
    }
    if (filteredCards.length === 0) {
      setActionError('No due cards match the selected topics.');
      return;
    }

    const nextPlan = buildCramPlan({
      cards: filteredCards,
      hoursAvailable: hours,
      now: new Date(),
    });
    setPlan(nextPlan);
    setActiveBlockState(null);
    clearCramActiveBlockStorage();
    clearSessionResults();
    setRestored(false);
    saveCramPlan({
      version: 1,
      examAt,
      hours,
      plan: nextPlan,
      selectedTags,
      savedAt: new Date().toISOString(),
    });
    recordPlan(nextPlan, hours);
  };

  const startBlock = (block: CramBlock) => {
    const blockCards = block.cardIds
      .map((id) => cardsById.get(id))
      .filter((card): card is NonNullable<typeof card> => Boolean(card));
    if (blockCards.length === 0) {
      setActionError('This block has no cards available.');
      return;
    }
    setActionError(null);
    const state: CramActiveBlockState = {
      block: { ...block, cardIds: blockCards.map((card) => card.id) },
      index: 0,
      ratings: {},
      skipped: [],
      elapsed: 0,
      paused: false,
      updatedAt: new Date().toISOString(),
    };
    setActiveBlockState(state);
    saveCramActiveBlockState(state);
  };

  const retryWeak = (cardIds: string[]) => {
    if (cardIds.length === 0) return;
    const studyMinutes = Math.min(30, Math.max(10, cardIds.length * 2));
    setActionError(null);
    const state: CramActiveBlockState = {
      block: {
        id: `weak-${Date.now()}`,
        title: 'Weak card review',
        kind: 'mixed',
        cardIds,
        studyMinutes,
        breakAfterMinutes: 0,
        startMinute: 0,
        endMinute: studyMinutes,
        reason: 'Cards you struggled with',
      },
      index: 0,
      ratings: {},
      skipped: [],
      elapsed: 0,
      paused: false,
      updatedAt: new Date().toISOString(),
    };
    setActiveBlockState(state);
    saveCramActiveBlockState(state);
    setResumePrompt(null);
  };

  const handleResumeActiveBlock = () => {
    if (!resumePrompt) return;
    setActiveBlockState(resumePrompt);
    saveCramActiveBlockState(resumePrompt);
    setResumePrompt(null);
  };

  const handleDiscardActiveBlock = () => {
    setResumePrompt(null);
    setActiveBlockState(null);
    clearCramActiveBlockStorage();
  };

  if (queue.isLoading) {
    return (
      <div className="mx-auto max-w-4xl space-y-4">
        <div className="h-9 w-64 animate-pulse rounded-lg bg-[var(--color-surface-subtle)]" />
        <div className="h-40 animate-pulse rounded-2xl bg-[var(--color-surface-subtle)]" />
        <div className="h-64 animate-pulse rounded-2xl bg-[var(--color-surface-subtle)]" />
      </div>
    );
  }

  if (queue.isError) {
    return (
      <div
        role="alert"
        className="mx-auto max-w-xl rounded-2xl border border-[var(--color-danger-border)] bg-[var(--color-danger-soft)] p-6 text-sm text-[var(--color-danger)]"
      >
        Could not load your due cards. Check your connection and try again.
      </div>
    );
  }

  if (resumePrompt && plan) {
    const resumeBlock = resumePrompt.block;
    const resumeIndex = Math.min(
      resumePrompt.index,
      Math.max(0, resumeBlock.cardIds.length - 1),
    );

    return (
      <div className="mx-auto max-w-2xl space-y-4">
        <Modal
          title="Resume Cram block?"
          subtitle={`${resumeBlock.title} · ${
            resumeBlock.kind === 'priority' ? 'Priority' : 'Mixed'
          } block`}
          titleId="cram-resume-prompt-title"
          onClose={handleDiscardActiveBlock}
        >
          <p className="text-sm leading-relaxed text-[var(--color-ink)]">
            You have an unfinished block. Continue with card{' '}
            <strong>{resumeIndex + 1} of {resumeBlock.cardIds.length}</strong>?
          </p>
          <p className="text-xs text-[var(--color-ink-muted)]">
            {resumePrompt.skipped.length} skipped · Elapsed{' '}
            {formatElapsed(resumePrompt.elapsed)}
          </p>
          <div className="flex flex-wrap justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={handleResumeActiveBlock}
              className="min-h-[44px] rounded-lg bg-[var(--color-accent)] px-4 py-2 text-sm font-semibold text-white hover:bg-[var(--color-accent-hover)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-accent)] cursor-pointer"
            >
              Resume block
            </button>
            <button
              type="button"
              onClick={handleDiscardActiveBlock}
              className="min-h-[44px] rounded-lg border border-[var(--color-border)] px-4 py-2 text-sm font-medium text-[var(--color-ink)] hover:bg-[var(--color-surface-subtle)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-accent)] cursor-pointer"
            >
              Discard block
            </button>
          </div>
        </Modal>
      </div>
    );
  }

  if (activeBlock && plan) {
    const sessionCards = activeBlock.cardIds
      .map((id) => cardsById.get(id))
      .filter((card): card is NonNullable<typeof card> => Boolean(card));

    return (
      <CramSession
        key={activeBlock.id}
        block={activeBlock}
        initialState={activeBlockState}
        cards={sessionCards}
        onComplete={() => {
          setActiveBlockState(null);
          clearCramActiveBlockStorage();
        }}
        onExit={() => {
          setActiveBlockState(null);
          clearCramActiveBlockStorage();
        }}
        onRetryWeak={retryWeak}
        onBlockComplete={handleBlockComplete}
        submitReview={submitReview}
      />
    );
  }

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <Link
            to="/review"
            className="inline-flex items-center gap-1.5 text-sm font-medium text-[var(--color-ink-muted)] hover:text-[var(--color-ink)]"
          >
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            Review
          </Link>
          <h1 className="mt-2 flex items-center gap-2 font-serif-display text-4xl text-[var(--color-ink)]">
            <Zap className="h-7 w-7 text-[var(--color-focus-amber)]" aria-hidden="true" />
            Cram Mode
          </h1>
        </div>
        <div className="flex items-center gap-2 rounded-full border border-[var(--color-border)] px-3 py-1.5 text-xs text-[var(--color-ink-muted)]">
          <Clock className="h-3.5 w-3.5" aria-hidden="true" />
          {queue.data?.dueCount ?? 0} due cards
        </div>
      </div>

      <form
        onSubmit={generatePlan}
        className="rounded-2xl border border-[var(--color-border)] bg-[var(--color-surface-elevated)] p-5 sm:p-6"
      >
        <div className="grid gap-4 sm:grid-cols-2">
          <label className="space-y-1.5 text-sm font-medium">
            Exam date/time
            <input
              type="datetime-local"
              required
              value={examAt}
              onChange={(event) => setExamAt(event.target.value)}
              className="min-h-[44px] w-full rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)] px-3 py-2 text-sm text-[var(--color-ink)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-accent)]"
            />
          </label>
          <label className="space-y-1.5 text-sm font-medium">
            Hours available
            <input
              type="number"
              required
              min={0.25}
              step={0.25}
              value={hours}
              onChange={(event) => setHours(Number(event.target.value))}
              className="min-h-[44px] w-full rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)] px-3 py-2 text-sm text-[var(--color-ink)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-accent)]"
            />
          </label>
        </div>

        <fieldset className="mt-4">
          <legend className="text-sm font-medium">Focus topics</legend>
          <div className="mt-2 flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => toggleTag('__all__')}
              aria-pressed={selectedTags.length === 0}
              className={`min-h-[44px] rounded-full border px-3 py-1.5 text-xs font-semibold cursor-pointer ${
                selectedTags.length === 0
                  ? 'border-[var(--color-accent)] bg-[var(--color-accent)] text-white'
                  : 'border-[var(--color-border)] bg-[var(--color-surface-elevated)] text-[var(--color-ink-muted)] hover:bg-[var(--color-surface-subtle)]'
              }`}
            >
              All topics
            </button>
            {tagOptions.map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => toggleTag(key)}
                aria-pressed={selectedTags.includes(key)}
                className={`min-h-[44px] rounded-full border px-3 py-1.5 text-xs font-semibold cursor-pointer ${
                  selectedTags.includes(key)
                    ? 'border-[var(--color-accent)] bg-[var(--color-accent)] text-white'
                    : 'border-[var(--color-border)] bg-[var(--color-surface-elevated)] text-[var(--color-ink-muted)] hover:bg-[var(--color-surface-subtle)]'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
          {tagOptions.length === 0 && (
            <p className="mt-2 text-xs text-[var(--color-ink-muted)]">
              No tags on your due cards.
            </p>
          )}
        </fieldset>

        <div className="mt-4 flex flex-wrap items-center gap-3">
          <button
            type="submit"
            className="inline-flex min-h-[44px] items-center gap-2 rounded-lg bg-[var(--color-accent)] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[var(--color-accent-hover)] cursor-pointer"
          >
            <Sparkles className="h-4 w-4" aria-hidden="true" />
            Generate cram plan
          </button>
          <button
            type="button"
            onClick={startFallback}
            className="inline-flex min-h-[44px] items-center gap-2 rounded-lg border border-[var(--color-border)] px-4 py-2.5 text-sm font-semibold text-[var(--color-ink)] hover:bg-[var(--color-surface-subtle)] cursor-pointer"
          >
            10-minute fallback
          </button>
          <span className="text-xs text-[var(--color-ink-muted)]">
            Uses your due cards first; skips cards that do not fit.
          </span>
        </div>
      </form>

      {actionError && (
        <div
          role="alert"
          className="rounded-xl border border-[var(--color-danger-border)] bg-[var(--color-danger-soft)] px-4 py-3 text-sm text-[var(--color-danger)]"
        >
          {actionError}
        </div>
      )}

      {restored && plan && (
        <div
          role="status"
          className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[var(--color-accent)]/30 bg-[var(--color-accent-soft)] px-4 py-3 text-sm text-[var(--color-ink)]"
        >
          <span>Restored your last Cram plan.</span>
          <button
            type="button"
            onClick={clearPlan}
            className="rounded-lg border border-[var(--color-border)] bg-[var(--color-surface-elevated)] px-3 py-1.5 text-xs font-semibold cursor-pointer"
          >
            Start fresh
          </button>
        </div>
      )}

      {loadedNotice && (
        <div
          role="status"
          className="rounded-xl border border-[var(--color-border)] bg-[var(--color-surface-elevated)] px-4 py-3 text-sm text-[var(--color-ink)]"
        >
          {loadedNotice}
        </div>
      )}

      {sessionNotice && (
        <div
          role="status"
          className="rounded-xl border border-[var(--color-border)] bg-[var(--color-surface-elevated)] px-4 py-3 text-sm text-[var(--color-ink)]"
        >
          {sessionNotice}
        </div>
      )}

      {pendingDelete && (
        <ConfirmDialog
          title={pendingHistoryDelete ? 'Delete recent plan?' : 'Delete past session?'}
          description={
            pendingHistoryDelete
              ? `Remove the recent plan for ${new Date(
                  pendingHistoryDelete.examAt,
                ).toLocaleString()}?`
              : `Remove the past session saved ${new Date(
                  pendingSessionDelete?.savedAt ?? '',
                ).toLocaleString()}?`
          }
          confirmLabel="Delete"
          tone="danger"
          onCancel={cancelDeleteEntry}
          onConfirm={confirmDeleteEntry}
        />
      )}

      {pendingClearAll && (
        <ConfirmDialog
          title="Clear all Cram data?"
          description="This removes the current plan, active block, session results, recent plans, and past sessions. This cannot be undone."
          confirmLabel="Clear all"
          tone="danger"
          onCancel={() => setPendingClearAll(false)}
          onConfirm={clearAllCramData}
        />
      )}

      {history.length > 0 && (
        <section className="rounded-2xl border border-[var(--color-border)] bg-[var(--color-surface-elevated)] p-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-lg font-semibold text-[var(--color-ink)]">Recent plans</h2>
            <button
              type="button"
              onClick={() => {
                clearCramHistoryStorage();
                setHistory([]);
              }}
              className="text-xs font-semibold text-[var(--color-ink-muted)] underline cursor-pointer"
            >
              Clear history
            </button>
          </div>
          <ul className="mt-3 divide-y divide-[var(--color-border)]">
            {history.map((entry) => (
              <li
                key={entry.id}
                className="flex flex-wrap items-center justify-between gap-2 py-2"
              >
                <div>
                  <p className="text-sm font-medium text-[var(--color-ink)]">
                    {new Date(entry.examAt).toLocaleString()}
                  </p>
                  <p className="text-xs text-[var(--color-ink-muted)]">
                    {entry.hours} hours ·{' '}
                    {entry.selectedTags.length > 0
                      ? entry.selectedTags.join(', ')
                      : 'All topics'}{' '}
                    · {entry.plan.blocks.length} blocks · {entry.plan.coveredCardCount} cards
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => loadRecentPlan(entry)}
                    className="rounded-lg border border-[var(--color-border)] px-3 py-1.5 text-xs font-semibold cursor-pointer"
                  >
                    Load
                  </button>
                  <button
                    type="button"
                    onClick={() => exportPlan(entry)}
                    className="rounded-lg border border-[var(--color-border)] px-3 py-1.5 text-xs font-semibold cursor-pointer"
                  >
                    Export
                  </button>
                  <button
                    type="button"
                    onClick={() => setPendingHistoryDelete(entry)}
                    aria-label={`Delete recent plan for ${new Date(
                      entry.examAt,
                    ).toLocaleDateString()}`}
                    title="Delete recent plan"
                    className="inline-flex h-11 w-11 items-center justify-center rounded-lg text-[var(--color-ink-muted)] hover:bg-[var(--color-danger-soft)] hover:text-[var(--color-danger)] cursor-pointer"
                  >
                    <Trash2 className="h-4 w-4" aria-hidden="true" />
                  </button>
                </div>
              </li>
            ))}
          </ul>
        </section>
      )}

      {sessionResults.length > 0 && (
        <section className="rounded-2xl border border-[var(--color-border)] bg-[var(--color-surface-elevated)] p-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-lg font-semibold text-[var(--color-ink)]">Session summary</h2>
            <button
              type="button"
              onClick={clearSessionResults}
              className="text-xs font-semibold text-[var(--color-ink-muted)] underline cursor-pointer"
            >
              Clear results
            </button>
          </div>
          {(() => {
            const rated = sessionResults.reduce(
              (total, result) => total + Object.keys(result.ratings).length,
              0,
            );
            const skipped = sessionResults.reduce(
              (total, result) => total + result.skipped.length,
              0,
            );
            const again = sessionResults.reduce(
              (total, result) =>
                total + Object.values(result.ratings).filter((rating) => rating === 1).length,
              0,
            );
            const hard = sessionResults.reduce(
              (total, result) =>
                total + Object.values(result.ratings).filter((rating) => rating === 2).length,
              0,
            );
            const weakCards = sessionResults
              .flatMap((result) =>
                result.cardIds
                  .filter((id) => (result.ratings[id] ?? 3) <= 2)
                  .map((id) => cardsById.get(id))
                  .filter((card): card is ReviewCard => Boolean(card)),
              )
              .filter(
                (card, index, all) => all.findIndex((item) => item.id === card.id) === index,
              );
            const accuracy =
              rated > 0 ? Math.round(((rated - again - hard) / rated) * 100) : null;
            const blockBreakdown = sessionResults.map((result, index) => {
              const blockRated = Object.keys(result.ratings).length;
              const blockAgain = Object.values(result.ratings).filter(
                (rating) => rating === 1,
              ).length;
              const blockHard = Object.values(result.ratings).filter(
                (rating) => rating === 2,
              ).length;
              const blockSkipped = result.skipped.length;
              const blockAccuracy =
                blockRated > 0
                  ? Math.round(((blockRated - blockAgain - blockHard) / blockRated) * 100)
                  : null;
              return {
                index,
                result,
                blockRated,
                blockSkipped,
                blockAgain,
                blockHard,
                blockAccuracy,
              };
            });

            return (
              <>
                <p className="mt-2 text-sm text-[var(--color-ink-muted)]">
                  {sessionResults.length} block{sessionResults.length === 1 ? '' : 's'} ·{' '}
                  {rated} rated · {skipped} skipped · Again: {again} · Hard: {hard}
                  {accuracy === null ? '' : ` · Accuracy: ${accuracy}%`}
                </p>

                <ul className="mt-3 space-y-1 text-xs text-[var(--color-ink-muted)]">
                  {blockBreakdown.map((detail) => (
                    <li key={detail.result.blockId}>
                      Block {detail.index + 1}: {detail.result.blockTitle} ·{' '}
                      {detail.result.cardIds.length} cards · {detail.blockRated} rated ·{' '}
                      {detail.blockSkipped} skipped · Again:{' '}
                      {detail.blockAgain} · Hard: {detail.blockHard}
                      {detail.blockAccuracy === null
                        ? ''
                        : ` · Accuracy: ${detail.blockAccuracy}%`}
                    </li>
                  ))}
                </ul>

                {weakCards.length > 0 ? (
                  <ul className="mt-3 space-y-2">
                    {weakCards.map((card) => (
                      <li
                        key={card.id}
                        className="rounded-lg bg-[var(--color-surface-subtle)] px-3 py-2"
                      >
                        <RichCardText
                          text={card.front}
                          className="text-sm font-medium text-[var(--color-ink)]"
                        />
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="mt-3 text-sm text-[var(--color-ink-muted)]">
                    No Again or Hard cards in this session. Nice work.
                  </p>
                )}

                <div className="mt-4 flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => retryWeak(weakCards.map((card) => card.id))}
                    disabled={weakCards.length === 0}
                    className="inline-flex min-h-[42px] items-center rounded-lg bg-[var(--color-accent)] px-4 py-2 text-sm font-semibold text-white disabled:cursor-not-allowed disabled:opacity-50 cursor-pointer"
                  >
                    Review {weakCards.length} weak card{weakCards.length === 1 ? '' : 's'} again
                  </button>
                  <button
                    type="button"
                    onClick={copySessionSummary}
                    className="rounded-lg border border-[var(--color-border)] px-4 py-2 text-sm font-semibold"
                  >
                    Copy summary
                  </button>
                  <button
                    type="button"
                    onClick={saveSession}
                    className="rounded-lg border border-[var(--color-border)] px-4 py-2 text-sm font-semibold"
                  >
                    Save session
                  </button>
                  <button
                    type="button"
                    onClick={clearSessionResults}
                    className="rounded-lg border border-[var(--color-border)] px-4 py-2 text-sm font-semibold"
                  >
                    Clear results
                  </button>
                </div>
              </>
            );
          })()}
        </section>
      )}

      {sessionHistory.length > 0 && (
        <section className="rounded-2xl border border-[var(--color-border)] bg-[var(--color-surface-elevated)] p-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-lg font-semibold text-[var(--color-ink)]">Past sessions</h2>
            <button
              type="button"
              onClick={clearSessionHistory}
              className="text-xs font-semibold text-[var(--color-ink-muted)] underline cursor-pointer"
            >
              Clear history
            </button>
          </div>
          <div className="mt-3 flex flex-wrap gap-2 text-xs text-[var(--color-ink-muted)]">
            <span>
              {pastSessionTotals.count} session{pastSessionTotals.count === 1 ? '' : 's'}
            </span>
            <span>{pastSessionTotals.blocks} block{pastSessionTotals.blocks === 1 ? '' : 's'}</span>
            <span>{pastSessionTotals.rated} rated</span>
            <span>{pastSessionTotals.skipped} skipped</span>
            {pastSessionTotals.accuracy !== null && (
              <span>Avg accuracy: {pastSessionTotals.accuracy}%</span>
            )}
          </div>
          <ul className="mt-3 divide-y divide-[var(--color-border)]">
            {sessionHistory.map((entry) => {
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
                  total +
                  Object.values(block.ratings).filter((rating) => rating === 1).length,
                0,
              );
              const hard = entry.blocks.reduce(
                (total, block) =>
                  total +
                  Object.values(block.ratings).filter((rating) => rating === 2).length,
                0,
              );
              const weakCount = entry.blocks.reduce(
                (total, block) =>
                  total +
                  block.cardIds.filter((id) => (block.ratings[id] ?? 3) <= 2).length,
                0,
              );
              const accuracy =
                rated > 0 ? Math.round(((rated - again - hard) / rated) * 100) : null;
              const blockDetails = entry.blocks.map((block, index) => {
                const blockRated = Object.keys(block.ratings).length;
                const blockAgain = Object.values(block.ratings).filter(
                  (rating) => rating === 1,
                ).length;
                const blockHard = Object.values(block.ratings).filter(
                  (rating) => rating === 2,
                ).length;
                const blockSkipped = block.skipped.length;
                const blockAccuracy =
                  blockRated > 0
                    ? Math.round(((blockRated - blockAgain - blockHard) / blockRated) * 100)
                    : null;
                return {
                  index,
                  block,
                  blockRated,
                  blockSkipped,
                  blockAgain,
                  blockHard,
                  blockAccuracy,
                };
              });

              return (
                <li key={entry.id} className="py-2">
                  <p className="text-sm font-medium text-[var(--color-ink)]">
                    {new Date(entry.savedAt).toLocaleString()}
                  </p>
                  <p className="text-xs text-[var(--color-ink-muted)]">
                    {new Date(entry.examAt).toLocaleString()} · {entry.hours} hours ·{' '}
                    {entry.blocks.length} block{entry.blocks.length === 1 ? '' : 's'} ·{' '}
                    {rated} rated · {skipped} skipped · Again: {again} · Hard: {hard}
                    {accuracy === null ? '' : ` · Accuracy: ${accuracy}%`} · {weakCount} weak
                  </p>
                  <div className="mt-1 flex flex-wrap items-center gap-2">
                    {entry.plan && (
                      <button
                        type="button"
                        onClick={() => loadPastSession(entry)}
                        className="rounded-lg border border-[var(--color-border)] px-3 py-1.5 text-xs font-semibold cursor-pointer"
                      >
                        Load
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() =>
                        setExpandedSessionId(
                          expandedSessionId === entry.id ? null : entry.id,
                        )
                      }
                      className="rounded-lg border border-[var(--color-border)] px-3 py-1.5 text-xs font-semibold cursor-pointer"
                    >
                      {expandedSessionId === entry.id ? 'Hide details' : 'Details'}
                    </button>
                    <button
                      type="button"
                      onClick={() => setPendingSessionDelete(entry)}
                      aria-label={`Delete past session saved ${new Date(
                        entry.savedAt,
                      ).toLocaleDateString()}`}
                      title="Delete past session"
                      className="inline-flex h-11 w-11 items-center justify-center rounded-lg text-[var(--color-ink-muted)] hover:bg-[var(--color-danger-soft)] hover:text-[var(--color-danger)] cursor-pointer"
                    >
                      <Trash2 className="h-4 w-4" aria-hidden="true" />
                    </button>
                  </div>
                  {expandedSessionId === entry.id && (
                    <ul className="mt-2 space-y-1.5 border-l-2 border-[var(--color-border)] pl-3 text-xs text-[var(--color-ink-muted)]">
                      {blockDetails.map((detail) => (
                        <li key={detail.block.blockId}>
                          Block {detail.index + 1}: {detail.block.blockTitle} ·{' '}
                          {detail.block.cardIds.length} cards · {detail.blockRated} rated ·{' '}
                          {detail.blockSkipped} skipped · Again:{' '}
                          {detail.blockAgain} · Hard: {detail.blockHard}
                          {detail.blockAccuracy === null
                            ? ''
                            : ` · Accuracy: ${detail.blockAccuracy}%`}
                        </li>
                      ))}
                    </ul>
                  )}
                </li>
              );
            })}
          </ul>
        </section>
      )}

      <section className="rounded-2xl border border-[var(--color-border)] bg-[var(--color-surface-elevated)] p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-lg font-semibold text-[var(--color-ink)]">
              History backup
            </h2>
            <p className="mt-1 text-xs text-[var(--color-ink-muted)]">
              Export recent plans and past sessions as JSON, or import a bundle and
              merge it with what is stored here.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={exportHistory}
              className="rounded-lg border border-[var(--color-border)] px-3 py-2 text-xs font-semibold"
            >
              Export history
            </button>
            <button
              type="button"
              onClick={exportHistoryCsv}
              className="rounded-lg border border-[var(--color-border)] px-3 py-2 text-xs font-semibold"
            >
              Export CSV
            </button>
            <button
              type="button"
              onClick={openHistoryImport}
              className="rounded-lg border border-[var(--color-border)] px-3 py-2 text-xs font-semibold"
            >
              Import history
            </button>
            <button
              type="button"
              onClick={openPlanImport}
              className="rounded-lg border border-[var(--color-border)] px-3 py-2 text-xs font-semibold"
            >
              Import plan
            </button>
            <button
              type="button"
              onClick={() => setPendingClearAll(true)}
              className="rounded-lg border border-[var(--color-danger-border)] px-3 py-2 text-xs font-semibold text-[var(--color-danger)] hover:bg-[var(--color-danger-soft)]"
            >
              Clear all data
            </button>
          </div>
        </div>
        <input
          ref={historyFileRef}
          type="file"
          accept="application/json,.json"
          className="hidden"
          onChange={(event) => {
            const file = event.target.files?.[0];
            if (file) void importHistory(file);
          }}
        />
        <input
          ref={planFileRef}
          type="file"
          accept="application/json,.json"
          className="hidden"
          onChange={(event) => {
            const file = event.target.files?.[0];
            if (file) void importPlan(file);
          }}
        />
      </section>

      {!plan ? (
        <div className="rounded-2xl border border-dashed border-[var(--color-border)] bg-[var(--color-surface-elevated)] p-8 text-center">
          <h2 className="font-serif-display text-2xl text-[var(--color-ink)]">
            Make a plan for the next block
          </h2>
          <p className="mx-auto mt-2 max-w-xl text-sm text-[var(--color-ink-muted)]">
            Cram Mode will prioritize overdue, new, and low-ease cards, then fit as
            many as your available hours allow.
          </p>
        </div>
      ) : (
        <section className="space-y-4">
          <div className="rounded-2xl border border-[var(--color-border)] bg-[var(--color-surface-elevated)] p-5">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <h2 className="font-serif-display text-2xl text-[var(--color-ink)]">
                  {plan.blocks.length} block{plan.blocks.length === 1 ? '' : 's'} planned
                </h2>
                <p className="mt-1 text-sm text-[var(--color-ink-muted)]">
                  Exam: {new Date(examAt).toLocaleString()} · {hours} hours available ·{' '}
                  Exam in {formatDuration(examMinutes)} ·{' '}
                  {selectedTags.length > 0
                    ? `${plan.coveredCardCount} of ${filteredCards.length} matching due cards covered`
                    : `${plan.coveredCardCount} of ${cards.length} due cards covered`}
                </p>
              </div>
              <button
                type="button"
                onClick={clearPlan}
                className="inline-flex min-h-[44px] items-center gap-1.5 rounded-lg border border-[var(--color-border)] px-3 py-2 text-xs font-semibold text-[var(--color-ink-muted)] hover:bg-[var(--color-surface-subtle)] cursor-pointer"
              >
                <TimerReset className="h-3.5 w-3.5" aria-hidden="true" />
                Start fresh
              </button>
            </div>
            {plan.warning && (
              <p className="mt-3 rounded-lg bg-[var(--color-focus-amber-soft)] px-3 py-2 text-xs text-[var(--color-focus-amber)]">
                {plan.warning}
              </p>
            )}
          </div>

          <div className="space-y-3">
            {plan.blocks.map((block, index) => {
              const blockCards = block.cardIds
                .map((id) => cardsById.get(id))
                .filter((card): card is NonNullable<typeof card> => Boolean(card));
              return (
                <article
                  key={block.id}
                  className="rounded-2xl border border-[var(--color-border)] bg-[var(--color-surface-elevated)] p-5"
                >
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="rounded-full bg-[var(--color-surface-subtle)] px-2 py-1 text-xs font-semibold text-[var(--color-ink-muted)]">
                          Block {index + 1}
                        </span>
                        <span className="rounded-full bg-[var(--color-accent-soft)] px-2 py-1 text-xs font-semibold text-[var(--color-accent)]">
                          {block.kind === 'mixed' ? 'Mixed check' : 'Priority sprint'}
                        </span>
                        <span className="text-xs text-[var(--color-ink-muted)]">
                          {formatClock(block.startMinute)}–
                          {formatClock(block.endMinute)} · {block.studyMinutes} min
                          {block.breakAfterMinutes > 0
                            ? ` · ${block.breakAfterMinutes} min break`
                            : ''}
                        </span>
                      </div>
                      <h3 className="mt-2 text-lg font-semibold text-[var(--color-ink)]">
                        {block.title}
                      </h3>
                      <p className="mt-1 text-xs text-[var(--color-ink-muted)]">
                        {block.reason} · {block.cardIds.length} cards
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => startBlock(block)}
                      disabled={blockCards.length === 0}
                      className="inline-flex min-h-[44px] items-center gap-1.5 rounded-lg bg-[var(--color-accent)] px-3 py-2 text-xs font-semibold text-white hover:bg-[var(--color-accent-hover)] disabled:cursor-not-allowed disabled:opacity-50 cursor-pointer"
                    >
                      Start block
                    </button>
                  </div>
                  {blockCards.length > 0 && (
                    <div className="mt-3 rounded-xl border border-[var(--color-border)] p-3">
                      <p className="text-xs font-semibold uppercase tracking-wider text-[var(--color-ink-muted)]">
                        First card
                      </p>
                      <RichCardText
                        text={blockCards[0]!.front}
                        className="mt-1 text-sm font-medium text-[var(--color-ink)]"
                      />
                    </div>
                  )}
                </article>
              );
            })}
          </div>

          <div className="flex flex-wrap gap-2">
            <Link
              to="/review"
              className="inline-flex min-h-[44px] items-center gap-2 rounded-lg border border-[var(--color-border)] px-4 py-2.5 text-sm font-semibold text-[var(--color-ink)] hover:bg-[var(--color-surface-subtle)]"
            >
              Open normal review
            </Link>
            <button
              type="button"
              onClick={() => setShowShortcuts(true)}
              className="inline-flex min-h-[44px] items-center gap-2 rounded-lg border border-[var(--color-border)] px-4 py-2.5 text-sm font-semibold text-[var(--color-ink)] hover:bg-[var(--color-surface-subtle)] cursor-pointer"
            >
              Keyboard shortcuts
            </button>
            <Link
              to="/stats"
              className="inline-flex min-h-[44px] items-center gap-2 rounded-lg px-4 py-2.5 text-sm font-medium text-[var(--color-ink-muted)] hover:text-[var(--color-ink)]"
            >
              View stats
            </Link>
          </div>
        </section>
      )}

      {showShortcuts && (
        <Modal
          title="Keyboard shortcuts"
          subtitle="Cram session controls"
          titleId="cram-shortcuts-title"
          onClose={() => setShowShortcuts(false)}
        >
          <ul className="space-y-2 text-sm">
            <li className="flex items-center justify-between gap-3">
              <span>Flip the current card</span>
              <kbd className="rounded border border-[var(--color-border)] bg-[var(--color-surface-subtle)] px-2 py-1 text-xs font-semibold">
                Space
              </kbd>
            </li>
            <li className="flex items-center justify-between gap-3">
              <span>Rate the card after flipping</span>
              <kbd className="rounded border border-[var(--color-border)] bg-[var(--color-surface-subtle)] px-2 py-1 text-xs font-semibold">
                1–4
              </kbd>
            </li>
            <li className="flex items-center justify-between gap-3">
              <span>Skip the current card</span>
              <kbd className="rounded border border-[var(--color-border)] bg-[var(--color-surface-subtle)] px-2 py-1 text-xs font-semibold">
                S
              </kbd>
            </li>
          </ul>
        </Modal>
      )}
    </div>
  );
}

function CramSession({
  block,
  cards,
  initialState,
  onComplete,
  onExit,
  onRetryWeak,
  onBlockComplete,
  submitReview,
}: {
  block: CramBlock;
  cards: ReviewCard[];
  initialState: CramActiveBlockState | null;
  onComplete: () => void;
  onExit: () => void;
  onRetryWeak: (cardIds: string[]) => void;
  onBlockComplete: (summary: CramBlockSummary) => void;
  submitReview: ReturnType<typeof useSubmitReview>;
}) {
  const [index, setIndex] = useState(initialState?.index ?? 0);
  const [flipped, setFlipped] = useState(false);
  const [done, setDone] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [ratings, setRatings] = useState<Partial<Record<string, 1 | 2 | 3 | 4>>>(
    initialState?.ratings ?? {},
  );
  const [skipped, setSkipped] = useState<string[]>(initialState?.skipped ?? []);
  const card = cards[index];
  const blockReported = useRef(false);
  const [elapsed, setElapsed] = useState(initialState?.elapsed ?? 0);
  const [paused, setPaused] = useState(initialState?.paused ?? false);
  const blockSeconds = block.studyMinutes * 60;
  const progress = Math.min(100, Math.round((elapsed / blockSeconds) * 100));

  useEffect(() => {
    if (!done || blockReported.current) return;
    blockReported.current = true;
    onBlockComplete({
      blockId: block.id,
      blockTitle: block.title,
      cardIds: cards.map((item) => item.id),
      ratings: ratings as Record<string, 1 | 2 | 3 | 4>,
      skipped,
      completedAt: new Date().toISOString(),
    });
  }, [done, block.id, block.title, cards, ratings, skipped, onBlockComplete]);

  useEffect(() => {
    if (done || paused) return;
    const id = window.setInterval(() => setElapsed((value) => value + 1), 1000);
    return () => window.clearInterval(id);
  }, [done, paused]);

  useEffect(() => {
    if (done) return;
    saveCramActiveBlockState({
      block,
      index,
      ratings: ratings as Record<string, 1 | 2 | 3 | 4>,
      skipped,
      elapsed,
      paused,
      updatedAt: new Date().toISOString(),
    });
  }, [block, index, ratings, skipped, elapsed, paused, done]);

  const skip = () => {
    if (!card || submitReview.isPending) return;
    setError(null);
    setSkipped((previous) =>
      previous.includes(card.id) ? previous : [...previous, card.id],
    );
    if (index + 1 >= cards.length) {
      setDone(true);
    } else {
      setIndex((value) => value + 1);
      setFlipped(false);
    }
  };

  useEffect(() => {
    if (done) return;

    const onKeyDown = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      if (target && ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName)) return;

      if (event.key === 's' || event.key === 'S') {
        event.preventDefault();
        skip();
        return;
      }

      if (event.code === 'Space') {
        event.preventDefault();
        setFlipped((value) => !value);
        return;
      }

      if (flipped && ['1', '2', '3', '4'].includes(event.key)) {
        event.preventDefault();
        void rate(Number(event.key) as 1 | 2 | 3 | 4);
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [done, flipped, rate, skip]);

  if (!card) {
    return (
      <div className="mx-auto max-w-xl rounded-2xl border border-[var(--color-border)] bg-[var(--color-surface-elevated)] p-8 text-center">
        <h2 className="font-serif-display text-2xl">That block is complete.</h2>
        <button
          type="button"
          onClick={onComplete}
          className="mt-4 rounded-lg bg-[var(--color-accent)] px-4 py-2 text-sm font-semibold text-white"
        >
          Back to plan
        </button>
      </div>
    );
  }

  if (done) {
    const weakCards = cards.filter((item) => (ratings[item.id] ?? 3) <= 2);
    const againCount = cards.filter((item) => ratings[item.id] === 1).length;
    const hardCount = cards.filter((item) => ratings[item.id] === 2).length;
    const skippedCount = cards.filter((item) => skipped.includes(item.id)).length;

    return (
      <div className="mx-auto max-w-2xl rounded-2xl border border-[var(--color-border)] bg-[var(--color-surface-elevated)] p-6 sm:p-8">
        <h2 className="font-serif-display text-3xl">Block complete</h2>
        <p className="mt-2 text-sm text-[var(--color-ink-muted)]">
          You finished {block.cardIds.length} card{block.cardIds.length === 1 ? '' : 's'} in this block.
          Again: {againCount} · Hard: {hardCount} · Skipped: {skippedCount}
        </p>

        {weakCards.length > 0 ? (
          <div className="mt-5 rounded-xl border border-[var(--color-border)] p-4">
            <h3 className="text-left text-sm font-semibold text-[var(--color-ink)]">
              Review again
            </h3>
            <ul className="mt-2 space-y-2">
              {weakCards.map((item) => (
                <li
                  key={item.id}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-[var(--color-surface-subtle)] px-3 py-2"
                >
                  <RichCardText
                    text={item.front}
                    className="text-sm font-medium text-[var(--color-ink)]"
                  />
                  <span className="text-xs font-semibold uppercase tracking-wider text-[var(--color-ink-muted)]">
                    {ratings[item.id] === 1 ? 'Again' : 'Hard'}
                  </span>
                </li>
              ))}
            </ul>
            <button
              type="button"
              onClick={() => onRetryWeak(weakCards.map((item) => item.id))}
              className="mt-3 inline-flex min-h-[44px] w-full items-center justify-center rounded-lg bg-[var(--color-accent)] px-4 py-2 text-sm font-semibold text-white cursor-pointer"
            >
              Review {weakCards.length} weak card{weakCards.length === 1 ? '' : 's'} again
            </button>
          </div>
        ) : (
          <p className="mt-4 text-sm text-[var(--color-ink-muted)]">
            No Again or Hard cards in this block. Nice work.
          </p>
        )}

        <div className="mt-5 flex flex-wrap justify-center gap-2">
          <button
            type="button"
            onClick={onComplete}
            className="rounded-lg bg-[var(--color-accent)] px-4 py-2 text-sm font-semibold text-white"
          >
            Back to plan
          </button>
          <button
            type="button"
            onClick={onExit}
            className="rounded-lg border border-[var(--color-border)] px-4 py-2 text-sm font-semibold"
          >
            Choose another block
          </button>
        </div>
      </div>
    );
  }

  async function rate(rating: 1 | 2 | 3 | 4) {
    if (!card || submitReview.isPending) return;
    setError(null);
    try {
      await submitReview.mutateAsync({ cardId: card.id, rating });
      setRatings((previous) => ({ ...previous, [card.id]: rating }));
      if (index + 1 >= cards.length) {
        setDone(true);
      } else {
        setIndex((value) => value + 1);
        setFlipped(false);
      }
    } catch {
      setError('Could not save that review. Try again.');
    }
  }

  return (
    <div className="mx-auto max-w-3xl space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={skip}
            disabled={submitReview.isPending}
            className="inline-flex min-h-[44px] items-center gap-1.5 rounded-lg border border-[var(--color-border)] px-3 py-1.5 text-sm font-medium text-[var(--color-ink-muted)] hover:bg-[var(--color-surface-subtle)] disabled:opacity-60 cursor-pointer"
          >
            Skip card (S)
          </button>
          <button
            type="button"
            onClick={() => setPaused((value) => !value)}
            className="inline-flex min-h-[44px] items-center gap-1.5 rounded-lg border border-[var(--color-border)] px-3 py-1.5 text-sm font-medium text-[var(--color-ink-muted)] hover:bg-[var(--color-surface-subtle)] cursor-pointer"
          >
            {paused ? 'Resume timer' : 'Pause timer'}
          </button>
          <button
            type="button"
            onClick={onExit}
            className="inline-flex min-h-[44px] items-center gap-1.5 text-sm font-medium text-[var(--color-ink-muted)] hover:text-[var(--color-ink)]"
          >
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            Exit block
          </button>
        </div>
        <div className="text-sm text-[var(--color-ink-muted)]">
          Block {block.title} · {index + 1} / {cards.length}
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-xs text-[var(--color-ink-muted)]">
          Elapsed {formatElapsed(elapsed)} of {formatClock(block.studyMinutes)}
          {elapsed > blockSeconds ? ' · block time exceeded' : ''}
        </p>
        <div className="h-2 w-full overflow-hidden rounded-full bg-[var(--color-surface-subtle)] sm:w-48">
          <div
            className="h-full rounded-full bg-[var(--color-accent)]"
            style={{ width: `${progress}%` }}
          />
        </div>
      </div>

      <p aria-live="polite" className="sr-only">
        Card {index + 1} of {cards.length}. {flipped ? 'Answer shown.' : 'Front shown.'}
      </p>

      <p className="text-xs text-[var(--color-ink-muted)]">
        Keyboard: <kbd className="rounded border border-[var(--color-border)] px-1">Space</kbd> to flip ·
        <kbd className="ml-1 rounded border border-[var(--color-border)] px-1">1</kbd>–
        <kbd className="rounded border border-[var(--color-border)] px-1">4</kbd> to rate after flipping ·{' '}
        <kbd className="ml-1 rounded border border-[var(--color-border)] px-1">S</kbd> to skip.
      </p>

      {error && (
        <div
          role="alert"
          className="rounded-lg border border-[var(--color-danger-border)] bg-[var(--color-danger-soft)] px-4 py-3 text-sm text-[var(--color-danger)]"
        >
          {error}
        </div>
      )}

      <div className="rounded-2xl border border-[var(--color-border)] bg-[var(--color-surface-elevated)] p-5 sm:p-8">
        <div className="flex items-center justify-between gap-3 text-xs font-medium uppercase tracking-wider text-[var(--color-ink-muted)]">
          <span>Front</span>
          <span>{card.deckName}</span>
        </div>
        <div className="py-10 text-center">
          <RichCardText
            text={card.front}
            className="font-serif-display text-2xl leading-snug text-[var(--color-ink)] sm:text-3xl"
          />
        </div>
        <div className="flex justify-center">
          <button
            type="button"
            onClick={() => setFlipped((value) => !value)}
            aria-keyshortcuts="Space"
            className="inline-flex min-h-[44px] items-center gap-2 rounded-lg border border-[var(--color-border)] px-4 py-2 text-sm font-semibold"
          >
            Show answer
          </button>
        </div>
      </div>

      {flipped && (
        <div className="rounded-2xl border border-[var(--color-accent)]/35 bg-[var(--color-accent-soft)] p-5">
          <p className="text-xs font-semibold uppercase tracking-wider text-[var(--color-accent)]">
            Answer
          </p>
          <div className="mt-2 text-base leading-relaxed text-[var(--color-ink)]">
            <RichCardText text={card.back} />
          </div>
          <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-4">
            {[
              { rating: 1 as const, label: 'Again' },
              { rating: 2 as const, label: 'Hard' },
              { rating: 3 as const, label: 'Good' },
              { rating: 4 as const, label: 'Easy' },
            ].map((option) => (
              <button
                key={option.rating}
                type="button"
                disabled={submitReview.isPending}
                onClick={() => void rate(option.rating)}
                aria-keyshortcuts={String(option.rating)}
                className="min-h-[52px] rounded-lg border border-[var(--color-border)] bg-[var(--color-surface-elevated)] text-sm font-semibold text-[var(--color-ink)] hover:bg-[var(--color-surface-subtle)] disabled:opacity-60 cursor-pointer"
              >
                {option.rating}. {option.label}
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}