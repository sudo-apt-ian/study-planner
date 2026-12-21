import type {
  AiTutorLanguage,
  FeynmanReviewResponse,
  FeynmanSuggestedCard,
} from '@study-planner/shared';
import {
  AlertCircle,
  BookOpen,
  Check,
  CheckCircle2,
  GraduationCap,
  Loader2,
  Pencil,
  Plus,
  RotateCcw,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { useEffect, useMemo, useRef, useState, type FormEvent, type KeyboardEvent } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useToast } from '@/components/ToastProvider';
import { useCards, useCreateCard, useDecks } from '@/features/decks/decksApi';
import { useFeynmanReview } from '@/features/reviews/aiApi';
import { RichCardText, stripClozeSyntax } from '@/lib/cardText';
import { gsap, MOTION_CONDITIONS, useGSAP } from '@/lib/gsap';

interface FeynmanHistoryEntry {
  id: string;
  topic: string;
  explanation: string;
  score: number;
  passes: number;
  updatedAt: string;
}

const HISTORY_STORAGE_KEY = 'lirip.feynman.history';
const SCORE_RADIUS = 30;
const SCORE_CIRCUMFERENCE = 2 * Math.PI * SCORE_RADIUS;

function readHistory(): FeynmanHistoryEntry[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(HISTORY_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    return Array.isArray(parsed) ? (parsed as FeynmanHistoryEntry[]).slice(0, 8) : [];
  } catch {
    return [];
  }
}

function writeHistory(entries: FeynmanHistoryEntry[]) {
  try {
    window.localStorage.setItem(HISTORY_STORAGE_KEY, JSON.stringify(entries.slice(0, 8)));
  } catch {
    // Ignore storage quota errors.
  }
}

interface FeynmanHistoryExport {
  version: 1;
  exportedAt: string;
  entries: FeynmanHistoryEntry[];
}

function buildFeynmanHistoryExport(entries: FeynmanHistoryEntry[]): FeynmanHistoryExport {
  return {
    version: 1,
    exportedAt: new Date().toISOString(),
    entries,
  };
}

function isFeynmanHistoryEntry(value: unknown): value is FeynmanHistoryEntry {
  if (typeof value !== 'object' || value === null) return false;
  const entry = value as Partial<FeynmanHistoryEntry>;
  return (
    typeof entry.id === 'string' &&
    typeof entry.topic === 'string' &&
    typeof entry.explanation === 'string' &&
    typeof entry.score === 'number' &&
    typeof entry.passes === 'number' &&
    typeof entry.updatedAt === 'string'
  );
}

interface FeynmanHistoryParseResult {
  entries: FeynmanHistoryEntry[];
  skipped: number;
}

function parseFeynmanHistoryExportDetailed(
  value: unknown,
): FeynmanHistoryParseResult | null {
  if (typeof value !== 'object' || value === null) return null;
  const candidate = value as Partial<FeynmanHistoryExport>;
  if (
    candidate.version !== 1 ||
    typeof candidate.exportedAt !== 'string' ||
    Number.isNaN(Date.parse(candidate.exportedAt)) ||
    !Array.isArray(candidate.entries)
  ) {
    return null;
  }

  const entries = candidate.entries
    .map((entry) => (isFeynmanHistoryEntry(entry) ? entry : null))
    .filter((entry): entry is FeynmanHistoryEntry => entry !== null);

  return {
    entries,
    skipped: candidate.entries.length - entries.length,
  };
}

export function FeynmanPage() {
  const { toast } = useToast();
  const [searchParams] = useSearchParams();
  const initialDeckId = searchParams.get('deckId') ?? '';
  const initialCardId = searchParams.get('cardId') ?? '';

  const decksQuery = useDecks();
  const decks = decksQuery.data ?? [];

  const [sourceDeckId, setSourceDeckId] = useState(initialDeckId);
  const [sourceCardId, setSourceCardId] = useState(initialCardId);
  const [targetDeckId, setTargetDeckId] = useState(initialDeckId);

  const cardsQuery = useCards({ deckId: sourceDeckId || undefined });
  const sourceCards = cardsQuery.data ?? [];
  const linkedCard = useMemo(
    () => sourceCards.find((c) => c.id === sourceCardId) ?? null,
    [sourceCards, sourceCardId],
  );

  const [topic, setTopic] = useState('');
  const [explanation, setExplanation] = useState('');
  const [language, setLanguage] = useState<AiTutorLanguage>('en');
  const [result, setResult] = useState<FeynmanReviewResponse | null>(null);
  const [savedCardIndexes, setSavedCardIndexes] = useState<number[]>([]);
  const [passCount, setPassCount] = useState(0);
  const [formError, setFormError] = useState<string | null>(null);
  const [history, setHistory] = useState<FeynmanHistoryEntry[]>(readHistory);
  const [editingHistoryId, setEditingHistoryId] = useState<string | null>(null);
  const [confirmClearHistory, setConfirmClearHistory] = useState(false);
  const feynmanFileRef = useRef<HTMLInputElement>(null);

  const feynmanMutation = useFeynmanReview();
  const createCard = useCreateCard();

  const pageRef = useRef<HTMLDivElement>(null);
  const scoreCircleRef = useRef<SVGCircleElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  // Sync default save target deck once decks load
  useEffect(() => {
    if (!targetDeckId && decks[0]) {
      setTargetDeckId(decks[0].id);
    }
  }, [decks, targetDeckId]);

  // Populate topic when arriving from /review?deckId=...&cardId=... or selecting a card
  useEffect(() => {
    if (linkedCard) {
      setTopic(stripClozeSyntax(linkedCard.front).slice(0, 200));
    }
  }, [linkedCard]);

  // Initial subtle card entrance
  useGSAP(
    () => {
      const mm = gsap.matchMedia();
      mm.add(MOTION_CONDITIONS, (ctx) => {
        if (ctx.conditions?.reduceMotion) return;
        gsap.from('.feynman-card', {
          y: 14,
          opacity: 0,
          duration: 0.34,
          stagger: 0.055,
          ease: 'power2.out',
          clearProps: 'transform,opacity',
        });
      });
    },
    { scope: pageRef },
  );

  // Animate feedback reveal + circular score ring
  useGSAP(
    () => {
      if (!result) return;
      const targetOffset = SCORE_CIRCUMFERENCE * (1 - result.score / 100);
      const mm = gsap.matchMedia();
      mm.add(MOTION_CONDITIONS, (ctx) => {
        if (ctx.conditions?.reduceMotion) {
          if (scoreCircleRef.current) {
            gsap.set(scoreCircleRef.current, { strokeDashoffset: targetOffset });
          }
          return;
        }
        const tl = gsap.timeline({ defaults: { ease: 'power2.out' } });
        tl.fromTo(
          '.feynman-result',
          { y: 14, opacity: 0 },
          { y: 0, opacity: 1, duration: 0.32, clearProps: 'transform,opacity' },
        );
        if (scoreCircleRef.current) {
          tl.fromTo(
            scoreCircleRef.current,
            { strokeDashoffset: SCORE_CIRCUMFERENCE },
            { strokeDashoffset: targetOffset, duration: 0.7, ease: 'power3.out' },
            '<0.05',
          );
        }
      });
    },
    { scope: pageRef, dependencies: [result] },
  );

  const wordCount = explanation.trim() ? explanation.trim().split(/\s+/).length : 0;
  const activeStep = result ? (savedCardIndexes.length > 0 ? 4 : 3) : explanation.trim().length >= 15 ? 2 : 1;

  async function evaluateExplanation() {
    const cleanTopic = topic.trim();
    const cleanExplanation = explanation.trim();

    if (cleanTopic.length < 2) {
      setFormError('Enter a concept or topic you want to explain.');
      return;
    }
    if (cleanExplanation.length < 15) {
      setFormError('Write at least 2–3 short sentences explaining it in your own simple words.');
      return;
    }

    setFormError(null);
    setSavedCardIndexes([]);

    try {
      const feedback = await feynmanMutation.mutateAsync({
        topic: cleanTopic,
        explanation: cleanExplanation,
        cardId: linkedCard?.id,
        referenceAnswer: linkedCard?.back,
        language,
      });

      const nextPasses = passCount + 1;
      setPassCount(nextPasses);
      setResult(feedback);
      const editingId = editingHistoryId;

      setHistory((prev) => {
        if (editingId) {
          const updated = prev.map((entry) =>
            entry.id === editingId
              ? {
                  ...entry,
                  topic: cleanTopic,
                  explanation: cleanExplanation,
                  score: feedback.score,
                  passes: nextPasses,
                  updatedAt: new Date().toISOString(),
                }
              : entry,
          );
          writeHistory(updated);
          return updated;
        }
        const filtered = prev.filter(
          (entry) => entry.topic.toLowerCase() !== cleanTopic.toLowerCase(),
        );
        const next: FeynmanHistoryEntry[] = [
          {
            id: `${Date.now()}`,
            topic: cleanTopic,
            explanation: cleanExplanation,
            score: feedback.score,
            passes: nextPasses,
            updatedAt: new Date().toISOString(),
          },
          ...filtered,
        ].slice(0, 8);
        writeHistory(next);
        return next;
      });
      if (editingId) {
        setEditingHistoryId(null);
        toast({ message: 'Feynman note updated.' });
      }
    } catch (err) {
      setFormError(
        err instanceof Error ? err.message : 'Could not evaluate explanation. Please try again.',
      );
    }
  }

  function handleSubmit(e: FormEvent) {
    e.preventDefault();
    void evaluateExplanation();
  }

  function handleTextareaKeyDown(e: KeyboardEvent<HTMLTextAreaElement>) {
    if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') {
      e.preventDefault();
      void evaluateExplanation();
    }
  }

  async function handleSaveSuggestedCard(card: FeynmanSuggestedCard, index: number) {
    const deckIdToUse = targetDeckId || decks[0]?.id;
    if (!deckIdToUse) {
      toast({ tone: 'error', message: 'Create a deck first on the Decks page.' });
      return;
    }
    try {
      await createCard.mutateAsync({
        deckId: deckIdToUse,
        front: card.front,
        back: card.back,
        tags: card.tags.length > 0 ? card.tags : ['feynman'],
      });
      setSavedCardIndexes((prev) => (prev.includes(index) ? prev : [...prev, index]));
      const deckName = decks.find((d) => d.id === deckIdToUse)?.name ?? 'deck';
      toast({ message: `Saved Feynman flashcard to "${deckName}".` });
    } catch {
      toast({ tone: 'error', message: 'Could not save flashcard. Please try again.' });
    }
  }

  function handleReset() {
    setSourceCardId('');
    setTopic('');
    setExplanation('');
    setResult(null);
    setPassCount(0);
    setSavedCardIndexes([]);
    setFormError(null);
    setEditingHistoryId(null);
  }

  function handleEditHistory(entry: FeynmanHistoryEntry) {
    setEditingHistoryId(entry.id);
    setSourceCardId('');
    setTopic(entry.topic);
    setExplanation(entry.explanation);
    setPassCount(entry.passes);
    setResult(null);
    setSavedCardIndexes([]);
    setFormError(null);
    textareaRef.current?.focus();
  }

  function handleCancelEdit() {
    setEditingHistoryId(null);
  }

  function handleLoadHistory(entry: FeynmanHistoryEntry) {
    setSourceCardId('');
    setTopic(entry.topic);
    setExplanation(entry.explanation);
    setPassCount(entry.passes);
    setResult(null);
    setSavedCardIndexes([]);
    setFormError(null);
    textareaRef.current?.focus();
  }

  function handleDeleteHistory(id: string) {
    setHistory((prev) => {
      const next = prev.filter((item) => item.id !== id);
      writeHistory(next);
      return next;
    });
  }

  function clearHistory() {
    setHistory([]);
    writeHistory([]);
    setConfirmClearHistory(false);
    setEditingHistoryId(null);
  }

  const exportFeynmanHistory = () => {
    const payload = buildFeynmanHistoryExport(history);
    const blob = new Blob([JSON.stringify(payload, null, 2)], {
      type: 'application/json',
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `lirip-feynman-history-${new Date()
      .toISOString()
      .slice(0, 10)}.json`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
    toast({ message: 'Feynman notes exported.' });
  };

  const importFeynmanHistory = async (file: File) => {
    try {
      const parsed = parseFeynmanHistoryExportDetailed(
        JSON.parse(await file.text()) as unknown,
      );
      if (!parsed) {
        toast({ tone: 'error', message: 'Invalid Feynman history file.' });
        return;
      }
      const merged = [...history, ...parsed.entries]
        .filter(
          (entry, index, all) => all.findIndex((item) => item.id === entry.id) === index,
        )
        .slice(0, 8);
      setHistory(merged);
      writeHistory(merged);
      const skippedText =
        parsed.skipped === 0
          ? ''
          : ` · skipped ${parsed.skipped} invalid ${parsed.skipped === 1 ? 'entry' : 'entries'}`;
      toast({
        message: `Imported ${parsed.entries.length} Feynman note(s).${skippedText}`,
      });
    } catch {
      toast({ tone: 'error', message: 'Could not read Feynman history file.' });
    } finally {
      if (feynmanFileRef.current) feynmanFileRef.current.value = '';
    }
  };

  const openFeynmanImport = () => feynmanFileRef.current?.click();

  const scoreTone =
    !result
      ? 'var(--color-accent)'
      : result.score >= 80
        ? 'var(--color-accent)'
        : result.score >= 55
          ? 'var(--color-focus-amber)'
          : 'var(--color-danger)';

  return (
    <div ref={pageRef} className="space-y-6">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-serif-display text-4xl text-[var(--color-ink)]">
            Feynman Technique
          </h1>
          <p className="mt-1 max-w-2xl text-sm text-[var(--color-ink-muted)]">
            Teach a concept in plain language, spot what you missed, simplify the jargon, and turn
            gaps straight into spaced-repetition flashcards.
          </p>
        </div>

        <div
          role="group"
          aria-label="Feedback language"
          className="inline-flex rounded-xl border border-[var(--color-border)] bg-[var(--color-surface-elevated)] p-1 text-xs font-semibold"
        >
          <button
            type="button"
            onClick={() => setLanguage('en')}
            className={`min-h-[44px] rounded-lg px-3 py-1.5 transition-colors cursor-pointer ${
              language === 'en'
                ? 'bg-[var(--color-accent-soft)] text-[var(--color-accent)]'
                : 'text-[var(--color-ink-muted)] hover:text-[var(--color-ink)]'
            }`}
          >
            English
          </button>
          <button
            type="button"
            onClick={() => setLanguage('tl')}
            className={`min-h-[44px] rounded-lg px-3 py-1.5 transition-colors cursor-pointer ${
              language === 'tl'
                ? 'bg-[var(--color-accent-soft)] text-[var(--color-accent)]'
                : 'text-[var(--color-ink-muted)] hover:text-[var(--color-ink)]'
            }`}
          >
            Taglish
          </button>
        </div>
      </header>

      {/* Compact 4-step Feynman progress strip */}
      <ol className="feynman-card grid grid-cols-2 gap-2 sm:grid-cols-4">
        {[
          { step: 1, label: 'Pick a concept' },
          { step: 2, label: 'Teach it simply' },
          { step: 3, label: 'Spot gaps' },
          { step: 4, label: 'Lock into cards' },
        ].map(({ step, label }) => {
          const done = step < activeStep;
          const current = step === activeStep;
          return (
            <li
              key={step}
              className={`flex items-center gap-2 rounded-xl border px-3 py-2 text-xs font-medium ${
                current
                  ? 'border-[var(--color-accent)] bg-[var(--color-accent-soft)] text-[var(--color-accent)] font-semibold'
                  : done
                    ? 'border-[var(--color-border)] bg-[var(--color-surface-elevated)] text-[var(--color-ink)]'
                    : 'border-[var(--color-border)] bg-[var(--color-surface-elevated)] text-[var(--color-ink-muted)]'
              }`}
            >
              <span
                className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full font-mono-tabular text-[11px] font-semibold ${
                  current
                    ? 'bg-[var(--color-accent)] text-white'
                    : done
                      ? 'bg-[var(--color-accent-soft)] text-[var(--color-accent)]'
                      : 'bg-[var(--color-surface-subtle)] text-[var(--color-ink-muted)]'
                }`}
              >
                {done ? <Check className="h-3 w-3" aria-hidden="true" /> : step}
              </span>
              <span className="truncate">{label}</span>
            </li>
          );
        })}
      </ol>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,2fr)_minmax(280px,1fr)] lg:items-start">
        <div className="space-y-6">
          <form
            onSubmit={handleSubmit}
            className="feynman-card rounded-2xl border border-[var(--color-border)] bg-[var(--color-surface-elevated)] p-5 sm:p-6 space-y-5"
          >
            {editingHistoryId && (
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[var(--color-accent)] bg-[var(--color-accent-soft)] px-3 py-2 text-xs text-[var(--color-ink)]">
                <span>Editing a recent note. Your next check will update that note.</span>
                <button
                  type="button"
                  onClick={handleCancelEdit}
                  className="font-semibold underline cursor-pointer"
                >
                  Cancel edit
                </button>
              </div>
            )}

            {decks.length > 0 && (
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)] p-3.5">
                <label className="block space-y-1">
                  <span className="text-xs font-medium text-[var(--color-ink-muted)]">
                    Optional: pick a deck
                  </span>
                  <select
                    value={sourceDeckId}
                    onChange={(e) => {
                      setSourceDeckId(e.target.value);
                      setSourceCardId('');
                      if (e.target.value) setTargetDeckId(e.target.value);
                    }}
                    className="min-h-[44px] w-full rounded-lg border border-[var(--color-border)] bg-[var(--color-surface-elevated)] px-3 py-1.5 text-xs text-[var(--color-ink)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-accent)]"
                  >
                    <option value="">Freeform topic (no linked card)</option>
                    {decks.map((d) => (
                      <option key={d.id} value={d.id}>
                        {d.name} ({d.totalCards})
                      </option>
                    ))}
                  </select>
                </label>

                <label className="block space-y-1">
                  <span className="text-xs font-medium text-[var(--color-ink-muted)]">
                    Optional: practice a specific card
                  </span>
                  <select
                    value={sourceCardId}
                    disabled={!sourceDeckId || sourceCards.length === 0}
                    onChange={(e) => setSourceCardId(e.target.value)}
                    className="min-h-[44px] w-full rounded-lg border border-[var(--color-border)] bg-[var(--color-surface-elevated)] px-3 py-1.5 text-xs text-[var(--color-ink)] disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-accent)]"
                  >
                    <option value="">
                      {!sourceDeckId
                        ? 'Select a deck first'
                        : sourceCards.length === 0
                          ? 'No cards in deck'
                          : 'Choose a flashcard...'}
                    </option>
                    {sourceCards.map((c) => {
                      const preview = stripClozeSyntax(c.front);
                      return (
                        <option key={c.id} value={c.id}>
                          {preview.length > 68 ? `${preview.slice(0, 68)}…` : preview}
                        </option>
                      );
                    })}
                  </select>
                </label>
              </div>
            )}

            <div className="space-y-1.5">
              <label
                htmlFor="feynman-topic"
                className="block text-sm font-semibold text-[var(--color-ink)]"
              >
                Concept or topic
              </label>
              <input
                id="feynman-topic"
                type="text"
                value={topic}
                onChange={(e) => setTopic(e.target.value)}
                maxLength={200}
                placeholder="e.g., How HTTP cookies prevent XSS, or Why SM-2 spaces reviews"
                className="min-h-[44px] w-full rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)] px-3.5 py-2.5 text-sm text-[var(--color-ink)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-accent)]"
              />
            </div>

            <div className="space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <label
                  htmlFor="feynman-explanation"
                  className="block text-sm font-semibold text-[var(--color-ink)]"
                >
                  Explain it simply — like teaching a 12-year-old
                </label>
                <span className="font-mono-tabular text-xs text-[var(--color-ink-muted)]">
                  {wordCount} {wordCount === 1 ? 'word' : 'words'}
                </span>
              </div>
              <textarea
                ref={textareaRef}
                id="feynman-explanation"
                rows={6}
                value={explanation}
                onChange={(e) => setExplanation(e.target.value)}
                onKeyDown={handleTextareaKeyDown}
                maxLength={3000}
                placeholder={
                  language === 'tl'
                    ? 'Isulat dito sa sarili mong salita... Gumamit ng simpleng halimbawa ("Parang...") at ipaliwanag kung bakit ito gumagana.'
                    : 'Write it in your own plain words... Use a simple analogy ("Think of it like...") and explain why it works without textbook jargon.'
                }
                className="w-full rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)] px-3.5 py-3 text-sm leading-relaxed text-[var(--color-ink)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-accent)]"
              />
              <p className="text-xs text-[var(--color-ink-muted)]">
                Tip: Press <kbd className="font-mono">Ctrl + Enter</kbd> to evaluate.
                {linkedCard ? ' Your explanation will be checked against the linked flashcard.' : ''}
              </p>
            </div>

            {formError && (
              <div
                role="alert"
                className="rounded-xl border border-[var(--color-danger-border)] bg-[var(--color-danger-soft)] px-3.5 py-2.5 text-sm text-[var(--color-danger)]"
              >
                {formError}
              </div>
            )}

            <div className="flex flex-wrap items-center justify-between gap-2.5 pt-1">
              <button
                type="submit"
                disabled={feynmanMutation.isPending}
                className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-[var(--color-accent)] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[var(--color-accent-hover)] disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-accent)] cursor-pointer"
              >
                {feynmanMutation.isPending ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                    Checking clarity...
                  </>
                ) : (
                  <>
                    <Sparkles className="h-4 w-4" aria-hidden="true" />
                    {passCount > 0 ? `Re-check explanation (Pass #${passCount + 1})` : 'Check my understanding'}
                  </>
                )}
              </button>

              {(topic || explanation || result) && (
                <button
                  type="button"
                  onClick={handleReset}
                  className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-[var(--color-border)] px-3.5 py-2 text-xs font-semibold text-[var(--color-ink-muted)] hover:bg-[var(--color-surface-subtle)] hover:text-[var(--color-ink)] cursor-pointer"
                >
                  <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                  Clear
                </button>
              )}
            </div>
          </form>

          {result && (
            <section
              aria-label="Feynman feedback"
              className="feynman-result rounded-2xl border border-[var(--color-border)] bg-[var(--color-surface-elevated)] p-5 sm:p-6 space-y-5"
            >
              <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[var(--color-border)] pb-4">
                <div className="flex items-center gap-4">
                  <div className="relative h-20 w-20 shrink-0">
                    <svg viewBox="0 0 72 72" className="h-full w-full -rotate-90" aria-hidden="true">
                      <circle
                        cx="36"
                        cy="36"
                        r={SCORE_RADIUS}
                        fill="none"
                        stroke="var(--color-surface-subtle)"
                        strokeWidth="6"
                      />
                      <circle
                        ref={scoreCircleRef}
                        cx="36"
                        cy="36"
                        r={SCORE_RADIUS}
                        fill="none"
                        stroke={scoreTone}
                        strokeWidth="6"
                        strokeLinecap="round"
                        strokeDasharray={SCORE_CIRCUMFERENCE}
                        strokeDashoffset={SCORE_CIRCUMFERENCE * (1 - result.score / 100)}
                      />
                    </svg>
                    <span className="absolute inset-0 flex items-center justify-center font-mono-tabular text-lg font-bold text-[var(--color-ink)]">
                      {result.score}
                    </span>
                  </div>

                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <h2 className="text-lg font-semibold text-[var(--color-ink)]">
                        Clarity &amp; Mastery Score
                      </h2>
                      <span className="rounded-full bg-[var(--color-accent-soft)] px-2.5 py-0.5 font-mono text-[11px] font-semibold text-[var(--color-accent)]">
                        {result.provider === 'gemini'
                          ? 'Gemini AI'
                          : result.provider === 'groq'
                            ? 'Groq AI'
                            : 'Local Coach'}
                      </span>
                    </div>
                    <p className="text-sm text-[var(--color-ink-muted)]">{result.verdict}</p>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    textareaRef.current?.focus();
                    textareaRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
                  }}
                  className="inline-flex min-h-[44px] items-center gap-1.5 rounded-lg border border-[var(--color-border)] px-3 py-1.5 text-xs font-semibold text-[var(--color-ink)] hover:bg-[var(--color-surface-subtle)] cursor-pointer"
                >
                  Refine &amp; try Pass #{passCount + 1}
                </button>
              </div>

              <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                <div className="rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)] p-4 space-y-2">
                  <h3 className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-[var(--color-accent)]">
                    <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                    What clicked
                  </h3>
                  <ul className="space-y-1.5 text-sm text-[var(--color-ink)]">
                    {result.strengths.map((item, idx) => (
                      <li key={idx} className="flex items-start gap-2">
                        <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-[var(--color-accent)]" />
                        <span>{item}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                <div className="rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)] p-4 space-y-2">
                  <h3 className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-[var(--color-focus-amber)]">
                    <AlertCircle className="h-4 w-4" aria-hidden="true" />
                    Gaps to fill
                  </h3>
                  {result.gaps.length === 0 ? (
                    <p className="text-sm text-[var(--color-ink-muted)]">
                      No major gaps detected — your explanation is crisp and complete!
                    </p>
                  ) : (
                    <ul className="space-y-1.5 text-sm text-[var(--color-ink)]">
                      {result.gaps.map((item, idx) => (
                        <li key={idx} className="flex items-start gap-2">
                          <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-[var(--color-focus-amber)]" />
                          <span>{item}</span>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              </div>

              {result.jargonToSimplify.length > 0 && (
                <div className="space-y-2">
                  <h3 className="text-xs font-semibold uppercase tracking-wider text-[var(--color-ink-muted)]">
                    Jargon to unpack or simplify
                  </h3>
                  <div className="flex flex-wrap gap-1.5">
                    {result.jargonToSimplify.map((word) => (
                      <span
                        key={word}
                        className="rounded-full border border-[var(--color-focus-amber-border)] bg-[var(--color-focus-amber-soft)] px-3 py-1 font-mono text-xs font-medium text-[var(--color-focus-amber)]"
                      >
                        {word}
                      </span>
                    ))}
                  </div>
                </div>
              )}

              <div className="rounded-xl border border-[var(--color-accent)]/25 bg-[var(--color-accent-soft)]/50 p-4 space-y-1.5">
                <h3 className="text-xs font-semibold uppercase tracking-wider text-[var(--color-accent)]">
                  Simplified explanation
                </h3>
                <RichCardText
                  text={result.simplifiedVersion}
                  revealCloze
                  className="text-sm leading-relaxed text-[var(--color-ink)]"
                />
              </div>

              {result.suggestedCards.length > 0 && (
                <div className="space-y-3 border-t border-[var(--color-border)] pt-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h3 className="flex items-center gap-1.5 text-sm font-semibold text-[var(--color-ink)]">
                      <BookOpen className="h-4 w-4 text-[var(--color-accent)]" aria-hidden="true" />
                      Turn gaps into flashcards
                    </h3>
                    {decks.length > 0 && (
                      <select
                        aria-label="Target deck for saved Feynman flashcards"
                        value={targetDeckId}
                        onChange={(e) => setTargetDeckId(e.target.value)}
                        className="min-h-[44px] rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)] px-2.5 py-1 text-xs font-medium text-[var(--color-ink)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-accent)]"
                      >
                        {decks.map((d) => (
                          <option key={d.id} value={d.id}>
                            Save to: {d.name}
                          </option>
                        ))}
                      </select>
                    )}
                  </div>

                  <ul className="space-y-2.5">
                    {result.suggestedCards.map((suggested, index) => {
                      const saved = savedCardIndexes.includes(index);
                      return (
                        <li
                          key={index}
                          className="flex flex-col gap-3 rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)] p-3.5 sm:flex-row sm:items-start sm:justify-between"
                        >
                          <div className="min-w-0 flex-1 space-y-1">
                            <RichCardText
                              text={suggested.front}
                              revealCloze
                              className="text-sm font-medium text-[var(--color-ink)]"
                            />
                            <RichCardText
                              text={suggested.back}
                              revealCloze
                              className="text-xs text-[var(--color-ink-muted)]"
                            />
                          </div>
                          <button
                            type="button"
                            disabled={saved || createCard.isPending || decks.length === 0}
                            onClick={() => void handleSaveSuggestedCard(suggested, index)}
                            className={`inline-flex min-h-[44px] shrink-0 items-center justify-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer disabled:cursor-default ${
                              saved
                                ? 'bg-[var(--color-accent-soft)] text-[var(--color-accent)]'
                                : 'bg-[var(--color-accent)] text-white hover:bg-[var(--color-accent-hover)] disabled:opacity-50'
                            }`}
                          >
                            {saved ? (
                              <>
                                <Check className="h-3.5 w-3.5" aria-hidden="true" />
                                Saved
                              </>
                            ) : (
                              <>
                                <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                                Save card
                              </>
                            )}
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                </div>
              )}
            </section>
          )}
        </div>

        <aside className="space-y-4">
          <div className="feynman-card rounded-2xl border border-[var(--color-border)] bg-[var(--color-surface-elevated)] p-5 space-y-3">
            <h2 className="flex items-center gap-2 text-sm font-semibold text-[var(--color-ink)]">
              <GraduationCap className="h-4 w-4 text-[var(--color-accent)]" aria-hidden="true" />
              How Feynman works
            </h2>
            <ol className="space-y-2 text-xs leading-relaxed text-[var(--color-ink-muted)]">
              <li>
                <strong className="text-[var(--color-ink)]">1. Choose one idea.</strong> Narrower
                topics expose hidden gaps faster.
              </li>
              <li>
                <strong className="text-[var(--color-ink)]">2. Explain simply.</strong> Pretend
                you are teaching a curious beginner — no memorized buzzwords.
              </li>
              <li>
                <strong className="text-[var(--color-ink)]">3. Patch the gaps.</strong> Wherever
                you hesitate or fall back on jargon is exactly what to review next.
              </li>
              <li>
                <strong className="text-[var(--color-ink)]">4. Lock it in.</strong> Save weak spots
                as flashcards so Lirip’s SM-2 schedule makes them permanent.
              </li>
            </ol>
          </div>

          <div className="feynman-card rounded-2xl border border-[var(--color-border)] bg-[var(--color-surface-elevated)] p-5 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-sm font-semibold text-[var(--color-ink)]">Recent notes</h2>
              <div className="flex items-center gap-2">
                <span className="font-mono-tabular text-xs text-[var(--color-ink-muted)]">
                  {history.length} saved
                </span>
                {history.length > 0 &&
                  (confirmClearHistory ? (
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={clearHistory}
                        className="text-xs font-semibold text-[var(--color-danger)] underline cursor-pointer"
                      >
                        Confirm
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmClearHistory(false)}
                        className="text-xs text-[var(--color-ink-muted)] underline cursor-pointer"
                      >
                        Cancel
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setConfirmClearHistory(true)}
                      className="text-xs font-semibold text-[var(--color-ink-muted)] underline cursor-pointer"
                    >
                      Clear history
                    </button>
                  ))}
              </div>
            </div>

            {history.length === 0 ? (
              <p className="text-xs text-[var(--color-ink-muted)]">
                Your Feynman practice sessions will appear here so you can refine them over multiple
                passes.
              </p>
            ) : (
              <ul className="divide-y divide-[var(--color-border)]">
                {history.map((entry) => (
                  <li
                    key={entry.id}
                    className={`flex items-center justify-between gap-2 py-2.5 ${
                      entry.id === editingHistoryId
                        ? 'rounded-lg bg-[var(--color-accent-soft)] px-2'
                        : ''
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => handleLoadHistory(entry)}
                      className="min-w-0 flex-1 text-left hover:text-[var(--color-accent)] cursor-pointer"
                    >
                      <p className="truncate text-xs font-semibold text-[var(--color-ink)]">
                        {entry.topic}
                      </p>
                      <p className="text-[11px] text-[var(--color-ink-muted)]">
                        Score <span className="font-mono-tabular font-semibold">{entry.score}</span>{' '}
                        · Pass #{entry.passes}
                        {entry.id === editingHistoryId ? ' · Editing' : ''}
                      </p>
                    </button>
                    <div className="flex shrink-0 items-center gap-1">
                      <button
                        type="button"
                        onClick={() => handleEditHistory(entry)}
                        aria-label={`Edit ${entry.topic}`}
                        className="flex h-11 w-11 items-center justify-center rounded-md text-[var(--color-ink-muted)] hover:bg-[var(--color-accent-soft)] hover:text-[var(--color-accent)] cursor-pointer"
                      >
                        <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteHistory(entry.id)}
                        aria-label={`Remove ${entry.topic} from recent notes`}
                        className="flex h-11 w-11 shrink-0 items-center justify-center rounded-md text-[var(--color-ink-muted)] hover:bg-[var(--color-danger-soft)] hover:text-[var(--color-danger)] cursor-pointer"
                      >
                        <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                    </div>
                  </li>
                ))}
              </ul>
            )}

            <div className="flex flex-wrap gap-2">
              {history.length > 0 && (
                <button
                  type="button"
                  onClick={exportFeynmanHistory}
                  className="min-h-[44px] rounded-lg border border-[var(--color-border)] px-3 text-xs font-semibold cursor-pointer"
                >
                  Export notes
                </button>
              )}
              <button
                type="button"
                onClick={openFeynmanImport}
                className="min-h-[44px] rounded-lg border border-[var(--color-border)] px-3 text-xs font-semibold cursor-pointer"
              >
                Import notes
              </button>
            </div>
            <input
              ref={feynmanFileRef}
              type="file"
              accept="application/json,.json"
              className="hidden"
              onChange={(event) => {
                const file = event.target.files?.[0];
                if (file) void importFeynmanHistory(file);
              }}
            />
          </div>
        </aside>
      </div>
    </div>
  );
}
