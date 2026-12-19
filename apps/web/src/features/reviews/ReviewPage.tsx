import { evaluateReview, type ReviewCard, type ReviewRating } from '@study-planner/shared';
import { useQueryClient } from '@tanstack/react-query';
import {
  ArrowLeft,
  BarChart3,
  Check,
  Edit3,
  GraduationCap,
  Keyboard,
  RefreshCw,
  RotateCw,
  Sparkles,
  Undo2,
} from 'lucide-react';
import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type FormEvent,
  type PointerEvent as ReactPointerEvent,
} from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useToast } from '@/components/ToastProvider';
import { CardFormModal } from '@/features/decks/CardFormModal';
import { useDecks, useUpdateCard } from '@/features/decks/decksApi';
import {
  RichCardText,
  compareTypedAnswer,
  hasClozeSyntax,
  type TypedAnswerResult,
} from '@/lib/cardText';
import { gsap, MOTION_CONDITIONS, useGSAP } from '@/lib/gsap';
import { CardTutorPanel } from './CardTutorPanel';
import { useReviewQueue, useSubmitReview, useUndoReview } from './reviewsApi';

interface RatingOption {
  rating: ReviewRating;
  label: string;
  key: string;
  className: string;
}

const RATING_OPTIONS: RatingOption[] = [
  {
    rating: 1,
    label: 'Again',
    key: '1',
    className:
      'border-[var(--color-danger-border)] bg-[var(--color-danger-soft)] text-[var(--color-danger)] hover:brightness-95 focus-visible:ring-[var(--color-danger)]',
  },
  {
    rating: 2,
    label: 'Hard',
    key: '2',
    className:
      'border-[var(--color-focus-amber-border)] bg-[var(--color-focus-amber-soft)] text-[var(--color-focus-amber)] hover:brightness-95 focus-visible:ring-[var(--color-focus-amber)]',
  },
  {
    rating: 3,
    label: 'Good',
    key: '3',
    className:
      'border-[var(--color-accent)]/35 bg-[var(--color-accent-soft)] text-[var(--color-accent)] hover:bg-[var(--color-accent)] hover:text-white focus-visible:ring-[var(--color-accent)]',
  },
  {
    rating: 4,
    label: 'Easy',
    key: '4',
    className:
      'border-[var(--color-info-border)] bg-[var(--color-info-soft)] text-[var(--color-info)] hover:brightness-95 focus-visible:ring-[var(--color-info)]',
  },
];

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function ReviewSession({
  deckId,
  onSelectDeck,
}: {
  deckId: string | null;
  onSelectDeck: (nextDeckId: string | null) => void;
}) {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const decksQuery = useDecks();
  const queue = useReviewQueue(deckId);
  const submitReview = useSubmitReview();
  const undoReview = useUndoReview();
  const updateCard = useUpdateCard();

  const [flipped, setFlipped] = useState(false);
  const [reviewedCount, setReviewedCount] = useState(0);
  const [goodEasyCount, setGoodEasyCount] = useState(0);
  const [actionError, setActionError] = useState<string | null>(null);
  const [lastReview, setLastReview] = useState<{
    reviewId: string;
    wasGoodEasy: boolean;
  } | null>(null);

  // Interactive modes
  const [typeMode, setTypeMode] = useState(false);
  const [typedAnswer, setTypedAnswer] = useState('');
  const [typedResult, setTypedResult] = useState<TypedAnswerResult | null>(null);
  const [editingCard, setEditingCard] = useState<ReviewCard | null>(null);

  // Swipe-to-rate pointer state
  const sessionRef = useRef<HTMLDivElement>(null);
  const dragStartRef = useRef<{ x: number; y: number; pointerId: number } | null>(null);
  const didDragRef = useRef(false);
  const [dragOffset, setDragOffset] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [isDragging, setIsDragging] = useState(false);

  const decks = decksQuery.data ?? [];
  const cards = queue.data?.cards ?? [];
  const dueCount = queue.data?.dueCount ?? 0;
  const card: ReviewCard | undefined = cards[0];

  // Crisp card-swap entrance when advancing or undoing a card
  useGSAP(
    () => {
      if (!card) return;
      const mm = gsap.matchMedia();
      mm.add(MOTION_CONDITIONS, (ctx) => {
        if (ctx.conditions?.reduceMotion) return;
        gsap.fromTo(
          '.review-card-stage',
          { y: 14, scale: 0.985, opacity: 0 },
          {
            y: 0,
            scale: 1,
            opacity: 1,
            duration: 0.28,
            ease: 'power3.out',
            clearProps: 'transform,opacity',
          },
        );
      });
    },
    { scope: sessionRef, dependencies: [card?.id] },
  );

  // Staggered rating buttons reveal once card flips
  useGSAP(
    () => {
      if (!flipped || !card) return;
      const mm = gsap.matchMedia();
      mm.add(MOTION_CONDITIONS, (ctx) => {
        if (ctx.conditions?.reduceMotion) return;
        gsap.from('.rating-btn', {
          y: 10,
          opacity: 0,
          duration: 0.22,
          stagger: 0.04,
          ease: 'power2.out',
          clearProps: 'transform,opacity',
        });
      });
    },
    { scope: sessionRef, dependencies: [flipped, card?.id] },
  );

  // Celebratory timeline when all due cards are completed
  useGSAP(
    () => {
      if (card || reviewedCount === 0) return;
      const mm = gsap.matchMedia();
      mm.add(MOTION_CONDITIONS, (ctx) => {
        if (ctx.conditions?.reduceMotion) return;
        const tl = gsap.timeline({ defaults: { ease: 'power3.out' } });
        tl.from('.review-complete-card', {
          y: 16,
          opacity: 0,
          scale: 0.97,
          duration: 0.36,
          clearProps: 'transform,opacity',
        })
          .from(
            '.review-complete-badge',
            {
              scale: 0.5,
              opacity: 0,
              duration: 0.42,
              ease: 'back.out(1.7)',
              clearProps: 'transform,opacity',
            },
            '<0.08',
          )
          .from(
            '.review-complete-sparkle',
            {
              scale: 0,
              rotation: -45,
              duration: 0.36,
              ease: 'back.out(2)',
              clearProps: 'transform',
            },
            '<0.1',
          );
      });
    },
    { scope: sessionRef, dependencies: [Boolean(card), reviewedCount] },
  );

  useEffect(() => {
    setFlipped(false);
    setActionError(null);
    setTypedAnswer('');
    setTypedResult(null);
    setDragOffset({ x: 0, y: 0 });
    setIsDragging(false);
  }, [card?.id]);

  const rate = useCallback(
    async (rating: ReviewRating) => {
      if (!card || !flipped || submitReview.isPending) return;

      setActionError(null);
      try {
        const result = await submitReview.mutateAsync({ cardId: card.id, rating });
        const wasGoodEasy = rating === 3 || rating === 4;
        setFlipped(false);
        setReviewedCount((count) => count + 1);
        if (wasGoodEasy) {
          setGoodEasyCount((count) => count + 1);
        }
        setLastReview({ reviewId: result.review.id, wasGoodEasy });
      } catch (error) {
        setActionError(
          error instanceof Error ? error.message : 'Could not save your review. Please try again.',
        );
      }
    },
    [card, flipped, submitReview],
  );

  const handleUndo = useCallback(async () => {
    if (!lastReview || undoReview.isPending) return;
    setActionError(null);
    try {
      await undoReview.mutateAsync(lastReview.reviewId);
      setReviewedCount((count) => Math.max(0, count - 1));
      if (lastReview.wasGoodEasy) {
        setGoodEasyCount((count) => Math.max(0, count - 1));
      }
      setLastReview(null);
      toast({ tone: 'info', message: 'Last rating undone — card restored.' });
    } catch (error) {
      setActionError(error instanceof Error ? error.message : 'Could not undo last rating.');
    }
  }, [lastReview, undoReview, toast]);

  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      if (editingCard) return;

      const target = event.target as HTMLElement | null;
      const tagName = target?.tagName;

      if (tagName === 'INPUT' || tagName === 'TEXTAREA' || tagName === 'SELECT') {
        return;
      }

      if ((event.key.toLowerCase() === 'z' && !event.altKey) && lastReview) {
        event.preventDefault();
        void handleUndo();
        return;
      }

      if (event.key.toLowerCase() === 'e' && !event.metaKey && !event.ctrlKey && card) {
        event.preventDefault();
        setEditingCard(card);
        return;
      }

      if (event.code === 'Space') {
        if (!card) return;
        if (tagName === 'BUTTON' || tagName === 'A') return;
        event.preventDefault();
        setFlipped((value) => !value);
        return;
      }

      if (event.key === 'Enter' && card && !flipped) {
        if (tagName === 'BUTTON' || tagName === 'A') return;
        event.preventDefault();
        setFlipped(true);
        return;
      }

      if (flipped && event.key >= '1' && event.key <= '4' && card) {
        event.preventDefault();
        void rate(Number(event.key) as ReviewRating);
      }
    }

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [card, editingCard, flipped, handleUndo, lastReview, rate]);

  function handleTypeSubmit(e: FormEvent) {
    e.preventDefault();
    if (!card) return;
    const expected = hasClozeSyntax(card.front) ? card.front : card.back;
    setTypedResult(compareTypedAnswer(typedAnswer, expected));
    setFlipped(true);
  }

  function handlePointerDown(e: ReactPointerEvent<HTMLDivElement>) {
    if (!flipped || submitReview.isPending) return;
    dragStartRef.current = { x: e.clientX, y: e.clientY, pointerId: e.pointerId };
    didDragRef.current = false;
    e.currentTarget.setPointerCapture(e.pointerId);
  }

  function handlePointerMove(e: ReactPointerEvent<HTMLDivElement>) {
    if (!dragStartRef.current || dragStartRef.current.pointerId !== e.pointerId) return;
    const dx = e.clientX - dragStartRef.current.x;
    const dy = e.clientY - dragStartRef.current.y;
    if (Math.abs(dx) > 8 || Math.abs(dy) > 8) {
      didDragRef.current = true;
      setIsDragging(true);
    }
    if (didDragRef.current) {
      setDragOffset({ x: dx, y: Math.min(20, dy) });
    }
  }

  function handlePointerUp(e: ReactPointerEvent<HTMLDivElement>) {
    if (!dragStartRef.current || dragStartRef.current.pointerId !== e.pointerId) return;
    const dx = e.clientX - dragStartRef.current.x;
    const dy = e.clientY - dragStartRef.current.y;
    dragStartRef.current = null;
    setIsDragging(false);
    setDragOffset({ x: 0, y: 0 });

    if (!didDragRef.current) return;

    if (dx > 95) {
      void rate(3); // Good
    } else if (dx < -95) {
      void rate(1); // Again
    } else if (dy < -85) {
      void rate(4); // Easy
    }
  }

  const swipeHint =
    !isDragging
      ? null
      : dragOffset.x > 45
        ? { label: 'Good', className: 'bg-[var(--color-accent)] text-white' }
        : dragOffset.x < -45
          ? { label: 'Again', className: 'bg-[var(--color-danger)] text-white' }
          : dragOffset.y < -45
            ? { label: 'Easy', className: 'bg-[var(--color-info)] text-white' }
            : null;

  if (queue.isLoading) {
    return (
      <div className="space-y-6">
        <div className="h-8 w-40 animate-pulse rounded-lg bg-[var(--color-surface-subtle)]" />
        <div className="h-10 w-64 animate-pulse rounded-lg bg-[var(--color-surface-subtle)]" />
        <div className="h-72 animate-pulse rounded-2xl bg-[var(--color-surface-subtle)]" />
        <div className="h-12 animate-pulse rounded-xl bg-[var(--color-surface-subtle)]" />
      </div>
    );
  }

  if (queue.isError) {
    return (
      <div
        role="alert"
        className="rounded-2xl border border-[var(--color-danger-border)] bg-[var(--color-danger-soft)] p-8 text-center space-y-3"
      >
        <h2 className="text-lg font-semibold text-[var(--color-danger)]">
          Could not load the review queue
        </h2>
        <p className="text-sm text-[var(--color-ink-muted)]">
          {queue.error instanceof Error
            ? queue.error.message
            : 'Please check your connection and try again.'}
        </p>
        <button
          type="button"
          onClick={() => void queue.refetch()}
          className="inline-flex min-h-[44px] items-center gap-2 rounded-lg bg-[var(--color-danger)] px-4 py-2 text-sm font-semibold text-white hover:opacity-90 cursor-pointer"
        >
          <RefreshCw className="h-4 w-4" aria-hidden="true" />
          Try again
        </button>
      </div>
    );
  }

  if (!card) {
    if (reviewedCount > 0) {
      const accuracy = Math.round((goodEasyCount / reviewedCount) * 100);
      return (
        <div ref={sessionRef}>
          <div className="review-complete-card mx-auto max-w-xl rounded-2xl border border-[var(--color-border)] bg-[var(--color-surface-elevated)] p-8 sm:p-12 text-center space-y-5">
            <div className="review-complete-badge relative mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-[var(--color-accent-soft)] text-[var(--color-accent)]">
              <Check className="h-7 w-7" aria-hidden="true" />
              <Sparkles
                className="review-complete-sparkle absolute -right-1 -top-1 h-5 w-5 text-[var(--color-focus-amber)]"
                aria-hidden="true"
              />
            </div>
          <div className="space-y-1.5">
            <h2 className="font-serif-display text-3xl text-[var(--color-ink)]">
              Session complete!
            </h2>
            <p className="text-sm text-[var(--color-ink-muted)]">
              You reviewed <strong className="text-[var(--color-ink)]">{reviewedCount}</strong>{' '}
              card{reviewedCount === 1 ? '' : 's'} with{' '}
              <strong className="text-[var(--color-accent)]">{accuracy}%</strong> Good/Easy recall.
            </p>
          </div>
          <div className="flex flex-wrap items-center justify-center gap-2.5 pt-2">
            {lastReview && (
              <button
                type="button"
                disabled={undoReview.isPending}
                onClick={() => void handleUndo()}
                className="inline-flex min-h-[44px] items-center gap-1.5 rounded-lg border border-[var(--color-border)] px-4 py-2.5 text-sm font-medium text-[var(--color-ink)] hover:bg-[var(--color-surface-subtle)] cursor-pointer"
              >
                <Undo2 className="h-4 w-4" aria-hidden="true" />
                Undo last
              </button>
            )}
            {dueCount > 0 && (
              <button
                type="button"
                onClick={() => void queue.refetch()}
                className="inline-flex min-h-[44px] items-center gap-2 rounded-lg bg-[var(--color-accent)] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[var(--color-accent-hover)] cursor-pointer"
              >
                Continue ({dueCount} more due)
              </button>
            )}
            <Link
              to="/decks"
              className={`inline-flex min-h-[44px] items-center gap-2 rounded-lg px-4 py-2.5 text-sm font-semibold ${
                dueCount > 0
                  ? 'border border-[var(--color-border)] text-[var(--color-ink)] hover:bg-[var(--color-surface-subtle)]'
                  : 'bg-[var(--color-accent)] text-white hover:bg-[var(--color-accent-hover)]'
              }`}
            >
              Back to decks
            </Link>
            <Link
              to="/stats"
              className="inline-flex min-h-[44px] items-center gap-2 rounded-lg border border-[var(--color-border)] px-4 py-2.5 text-sm font-medium text-[var(--color-ink)] hover:bg-[var(--color-surface-subtle)]"
            >
              <BarChart3 className="h-4 w-4" aria-hidden="true" />
              View stats
            </Link>
          </div>
          </div>
        </div>
      );
    }

    return (
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h1 className="font-serif-display text-4xl text-[var(--color-ink)]">Review</h1>
          {decks.length > 0 && (
            <select
              aria-label="Filter review queue by deck"
              value={deckId ?? ''}
              onChange={(e) => onSelectDeck(e.target.value || null)}
              className="min-h-[44px] rounded-lg border border-[var(--color-border)] bg-[var(--color-surface-elevated)] px-3 py-2 text-sm text-[var(--color-ink)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-accent)]"
            >
              <option value="">All due decks</option>
              {decks.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.name} ({d.dueCount} due)
                </option>
              ))}
            </select>
          )}
        </div>

        <div className="mx-auto max-w-xl rounded-2xl border border-dashed border-[var(--color-border)] bg-[var(--color-surface-elevated)] p-10 sm:p-12 text-center space-y-3">
          <h2 className="font-serif-display text-2xl text-[var(--color-ink)]">No cards due</h2>
          <p className="text-sm text-[var(--color-ink-muted)]">
            {deckId
              ? 'This deck has no cards waiting for review right now.'
              : 'You are all caught up. New cards and scheduled reviews will appear here as they come due.'}
          </p>
          <Link
            to="/decks"
            className="inline-flex min-h-[44px] items-center gap-2 rounded-lg bg-[var(--color-accent)] px-4 py-2 text-sm font-semibold text-white hover:bg-[var(--color-accent-hover)]"
          >
            Browse decks
          </Link>
        </div>
      </div>
    );
  }

  const total = reviewedCount + cards.length;
  const position = Math.min(reviewedCount + 1, total);
  const progress = total === 0 ? 0 : (position / total) * 100;
  const remainingCount = dueCount > cards.length ? dueCount - cards.length : 0;
  const cardHasCloze = hasClozeSyntax(card.front);

  return (
    <div ref={sessionRef} className="mx-auto max-w-3xl space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Link
          to="/decks"
          className="inline-flex min-h-[40px] items-center gap-1.5 text-sm font-medium text-[var(--color-ink-muted)] hover:text-[var(--color-ink)]"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          Decks
        </Link>

        <div className="flex flex-wrap items-center gap-2">
          {lastReview && (
            <button
              type="button"
              disabled={undoReview.isPending}
              onClick={() => void handleUndo()}
              title="Undo last rating (Z)"
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-[var(--color-border)] bg-[var(--color-surface-elevated)] px-3 py-1.5 text-xs font-semibold text-[var(--color-ink)] hover:bg-[var(--color-surface-subtle)] cursor-pointer disabled:opacity-50"
            >
              <Undo2 className="h-3.5 w-3.5" aria-hidden="true" />
              Undo
            </button>
          )}

          <button
            type="button"
            aria-pressed={typeMode}
            onClick={() => setTypeMode((v) => !v)}
            className={`inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
              typeMode
                ? 'border-[var(--color-accent)] bg-[var(--color-accent-soft)] text-[var(--color-accent)]'
                : 'border-[var(--color-border)] bg-[var(--color-surface-elevated)] text-[var(--color-ink-muted)] hover:text-[var(--color-ink)]'
            }`}
          >
            <Keyboard className="h-3.5 w-3.5" aria-hidden="true" />
            Type answer
          </button>

          <Link
            to={`/feynman?deckId=${card.deckId}&cardId=${card.id}`}
            title="Practice teaching this card with the Feynman Technique"
            className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-[var(--color-border)] bg-[var(--color-surface-elevated)] px-3 py-1.5 text-xs font-medium text-[var(--color-ink-muted)] hover:border-[var(--color-accent)]/50 hover:text-[var(--color-accent)]"
          >
            <GraduationCap className="h-3.5 w-3.5" aria-hidden="true" />
            <span className="hidden sm:inline">Feynman</span>
          </Link>

          <button
            type="button"
            onClick={() => setEditingCard(card)}
            title="Quick edit card (E)"
            aria-label="Edit current flashcard"
            className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-[var(--color-border)] bg-[var(--color-surface-elevated)] px-3 py-1.5 text-xs font-medium text-[var(--color-ink-muted)] hover:text-[var(--color-ink)] cursor-pointer"
          >
            <Edit3 className="h-3.5 w-3.5" aria-hidden="true" />
            <span className="hidden sm:inline">Edit</span>
          </button>

          {decks.length > 0 && (
            <select
              aria-label="Filter review queue by deck"
              value={deckId ?? ''}
              onChange={(e) => onSelectDeck(e.target.value || null)}
              className="min-h-[40px] rounded-lg border border-[var(--color-border)] bg-[var(--color-surface-elevated)] px-3 py-1.5 text-xs font-medium text-[var(--color-ink)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-accent)]"
            >
              <option value="">All due decks</option>
              {decks.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.name} ({d.dueCount})
                </option>
              ))}
            </select>
          )}
        </div>
      </div>

      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h1 className="font-serif-display text-3xl sm:text-4xl text-[var(--color-ink)]">
          Review
        </h1>
        <p className="text-xs sm:text-sm text-[var(--color-ink-muted)]">
          <span className="font-medium text-[var(--color-ink)]">{card.deckName}</span>
          {card.repetitions === 0
            ? ' · new card'
            : ` · ${card.interval} day${card.interval === 1 ? '' : 's'} interval`}
          {' · '}
          <span className="font-mono-tabular">
            {remainingCount > 0 ? `${cards.length}/${dueCount} due` : `${dueCount} due`}
          </span>
        </p>
      </div>

      <div className="space-y-1.5">
        <div className="flex items-center justify-between text-xs text-[var(--color-ink-muted)]">
          <span>Session progress</span>
          <span className="font-mono-tabular">
            {position} / {total}
          </span>
        </div>
        <div className="h-2 overflow-hidden rounded-full bg-[var(--color-surface-subtle)]">
          <div
            className="h-full rounded-full bg-[var(--color-accent)] transition-[width] duration-300"
            style={{ width: `${progress}%` }}
          />
        </div>
      </div>

      <p className="sr-only" aria-live="polite" aria-atomic="true">
        {`Card ${position} of ${total}. ${flipped ? 'Answer shown.' : 'Front shown.'}`}
      </p>

      {actionError && (
        <div
          role="alert"
          className="rounded-lg border border-[var(--color-danger-border)] bg-[var(--color-danger-soft)] px-4 py-3 text-sm text-[var(--color-danger)]"
        >
          {actionError}
        </div>
      )}

      {/* Keyed by card.id to eliminate reverse-flip answer flash; supports pointer swipe when flipped */}
      <div
        key={card.id}
        className="review-card-stage relative [perspective:1200px] touch-pan-y select-none"
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={() => {
          dragStartRef.current = null;
          setIsDragging(false);
          setDragOffset({ x: 0, y: 0 });
        }}
        style={{
          transform: isDragging
            ? `translate3d(${dragOffset.x}px, ${dragOffset.y}px, 0) rotate(${dragOffset.x * 0.035}deg)`
            : undefined,
          transition: isDragging ? 'none' : 'transform 220ms cubic-bezier(0.22, 1, 0.36, 1)',
        }}
      >
        {swipeHint && (
          <div className="pointer-events-none absolute inset-x-0 top-4 z-20 flex justify-center">
            <span
              className={`rounded-full px-4 py-1 text-xs font-bold uppercase tracking-wider shadow-md ${swipeHint.className}`}
            >
              Release for {swipeHint.label}
            </span>
          </div>
        )}

        <div
          role="button"
          tabIndex={0}
          aria-label={flipped ? 'Show front of card' : 'Show back of card'}
          onClick={() => {
            if (didDragRef.current) {
              didDragRef.current = false;
              return;
            }
            setFlipped((value) => !value);
          }}
          onKeyDown={(e) => {
            if (e.code === 'Space' || e.key === 'Enter') {
              e.preventDefault();
              setFlipped((value) => !value);
            }
          }}
          className="card-flip-inner relative w-full min-h-[240px] sm:min-h-[340px] cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-accent)] rounded-2xl"
          style={{
            transform: flipped ? 'rotateY(180deg)' : 'rotateY(0deg)',
          }}
        >
          <div
            className="absolute inset-0 flex flex-col rounded-2xl border border-[var(--color-border)] bg-[var(--color-surface-elevated)] p-5 shadow-sm sm:p-8"
            style={{ backfaceVisibility: 'hidden', WebkitBackfaceVisibility: 'hidden' }}
            aria-hidden={flipped}
          >
            <div className="flex items-center justify-between gap-3 text-xs font-medium uppercase tracking-wider text-[var(--color-ink-muted)]">
              <span>{cardHasCloze ? 'Fill in the blank' : 'Front'}</span>
              <span className="hidden sm:inline">Click or press Space to flip</span>
            </div>
            <div className="flex flex-1 items-center justify-center py-4 sm:py-8">
              <RichCardText
                text={card.front}
                revealCloze={false}
                className="font-serif-display text-center text-2xl leading-snug text-[var(--color-ink)] sm:text-3xl w-full"
              />
            </div>
          </div>

          <div
            className="absolute inset-0 flex flex-col rounded-2xl border border-[var(--color-accent)]/35 bg-[var(--color-accent-soft)] p-5 shadow-sm sm:p-8"
            style={{
              backfaceVisibility: 'hidden',
              WebkitBackfaceVisibility: 'hidden',
              transform: 'rotateY(180deg)',
            }}
            aria-hidden={!flipped}
          >
            <div className="flex items-center justify-between gap-3 text-xs font-medium uppercase tracking-wider text-[var(--color-accent)]">
              <span>Answer</span>
              <span className="hidden sm:inline">Swipe ← Again · → Good · ↑ Easy</span>
            </div>
            <div className="flex flex-1 flex-col items-center justify-center gap-4 py-4 sm:py-6">
              {cardHasCloze && (
                <RichCardText
                  text={card.front}
                  revealCloze={true}
                  className="font-serif-display text-center text-xl leading-snug text-[var(--color-ink)] sm:text-2xl w-full"
                />
              )}
              <RichCardText
                text={card.back}
                revealCloze={true}
                className="text-center text-lg leading-relaxed text-[var(--color-ink)] sm:text-xl w-full"
              />

              {typedResult && (
                <div className="w-full max-w-md rounded-xl border border-[var(--color-border)] bg-[var(--color-surface-elevated)] p-3 text-left text-xs space-y-1.5">
                  <div className="flex items-center justify-between font-semibold">
                    <span className="text-[var(--color-ink-muted)]">Your typed recall</span>
                    <span
                      className={
                        typedResult.score >= 80
                          ? 'text-[var(--color-accent)]'
                          : typedResult.score >= 50
                            ? 'text-[var(--color-focus-amber)]'
                            : 'text-[var(--color-danger)]'
                      }
                    >
                      {typedResult.isExact ? 'Exact match!' : `${typedResult.score}% match`}
                    </span>
                  </div>
                  <div className="flex flex-wrap gap-1">
                    {typedResult.tokens.map((tok, i) => (
                      <span
                        key={i}
                        className={`rounded px-1.5 py-0.5 ${
                          tok.matched
                            ? 'bg-[var(--color-accent-soft)] text-[var(--color-accent)] font-medium'
                            : 'bg-[var(--color-danger-soft)] text-[var(--color-danger)]'
                        }`}
                      >
                        {tok.text}
                      </span>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>

      {!flipped ? (
        typeMode ? (
          <form onSubmit={handleTypeSubmit} className="space-y-2.5">
            <div className="flex flex-col sm:flex-row gap-2">
              <input
                type="text"
                autoFocus
                value={typedAnswer}
                onChange={(e) => setTypedAnswer(e.target.value)}
                placeholder="Type your answer and press Enter to check..."
                aria-label="Type your answer"
                className="min-h-[48px] flex-1 rounded-xl border border-[var(--color-border)] bg-[var(--color-surface-elevated)] px-4 py-2.5 text-sm text-[var(--color-ink)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-accent)]"
              />
              <button
                type="submit"
                className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-xl bg-[var(--color-accent)] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[var(--color-accent-hover)] cursor-pointer"
              >
                Check &amp; flip
              </button>
            </div>
          </form>
        ) : (
          <div className="flex flex-col items-center gap-2">
            <button
              type="button"
              onClick={() => setFlipped(true)}
              className="inline-flex min-h-[48px] w-full sm:w-auto sm:min-w-[240px] items-center justify-center gap-2 rounded-xl bg-[var(--color-accent)] px-6 py-3 text-sm font-semibold text-white hover:bg-[var(--color-accent-hover)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-accent)] cursor-pointer"
            >
              <RotateCw className="h-4 w-4" aria-hidden="true" />
              Show answer
              <kbd className="hidden sm:inline-block rounded bg-white/20 px-1.5 py-0.5 font-mono text-[11px]">
                Space
              </kbd>
            </button>
            <p className="text-xs text-[var(--color-ink-muted)]">
              Recall the answer first, then flip to rate honestly.
            </p>
          </div>
        )
      ) : (
        <div className="space-y-2.5">
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            {RATING_OPTIONS.map((option) => {
              const preview = evaluateReview(card, option.rating);
              return (
                <button
                  key={option.rating}
                  type="button"
                  disabled={submitReview.isPending}
                  aria-keyshortcuts={option.key}
                  onClick={() => void rate(option.rating)}
                  className={`rating-btn flex min-h-[60px] flex-col items-start justify-center gap-1 rounded-xl border px-3.5 py-2.5 text-left transition-colors cursor-pointer disabled:cursor-wait disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 ${option.className}`}
                >
                  <span className="flex w-full items-center justify-between text-xs font-medium">
                    <span className="font-mono-tabular opacity-70">{option.key}</span>
                    <span className="font-mono-tabular">{preview.interval}d</span>
                  </span>
                  <span className="text-sm font-semibold">{option.label}</span>
                </button>
              );
            })}
          </div>
          <p className="text-center text-xs text-[var(--color-ink-muted)]">
            Swipe card or press <kbd className="font-mono">1–4</kbd> to rate ·{' '}
            <kbd className="font-mono">Z</kbd> undo · <kbd className="font-mono">E</kbd> edit
          </p>
          <CardTutorPanel cardId={card.id} />
        </div>
      )}

      {editingCard && (
        <CardFormModal
          deckId={editingCard.deckId}
          initial={editingCard}
          onClose={() => setEditingCard(null)}
          onSubmit={async (data) => {
            await updateCard.mutateAsync({ id: editingCard.id, data });
            void queryClient.invalidateQueries({ queryKey: ['review-queue'] });
            toast({ message: 'Flashcard updated.' });
          }}
        />
      )}
    </div>
  );
}

export function ReviewPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const rawDeckId = searchParams.get('deckId');
  const deckId = rawDeckId && UUID_PATTERN.test(rawDeckId) ? rawDeckId : null;

  function handleSelectDeck(nextDeckId: string | null) {
    if (nextDeckId) {
      setSearchParams({ deckId: nextDeckId });
    } else {
      setSearchParams({});
    }
  }

  return (
    <ReviewSession
      key={deckId ?? 'all'}
      deckId={deckId}
      onSelectDeck={handleSelectDeck}
    />
  );
}
