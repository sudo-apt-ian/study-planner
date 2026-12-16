import { evaluateReview, type ReviewCard, type ReviewRating } from '@study-planner/shared';
import { ArrowLeft, BarChart3, Check, RefreshCw, RotateCw } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useDecks } from '@/features/decks/decksApi';
import { useReviewQueue, useSubmitReview } from './reviewsApi';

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
  const decksQuery = useDecks();
  const queue = useReviewQueue(deckId);
  const submitReview = useSubmitReview();
  const [flipped, setFlipped] = useState(false);
  const [reviewedCount, setReviewedCount] = useState(0);
  const [goodEasyCount, setGoodEasyCount] = useState(0);
  const [actionError, setActionError] = useState<string | null>(null);

  const decks = decksQuery.data ?? [];
  const cards = queue.data?.cards ?? [];
  const dueCount = queue.data?.dueCount ?? 0;
  const card: ReviewCard | undefined = cards[0];

  useEffect(() => {
    setFlipped(false);
    setActionError(null);
  }, [card?.id]);

  const rate = useCallback(
    async (rating: ReviewRating) => {
      if (!card || !flipped || submitReview.isPending) return;

      setActionError(null);
      try {
        await submitReview.mutateAsync({ cardId: card.id, rating });
        setFlipped(false);
        setReviewedCount((count) => count + 1);
        if (rating === 3 || rating === 4) {
          setGoodEasyCount((count) => count + 1);
        }
      } catch (error) {
        setActionError(
          error instanceof Error ? error.message : 'Could not save your review. Please try again.',
        );
      }
    },
    [card, flipped, submitReview],
  );

  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      const target = event.target as HTMLElement | null;
      const tagName = target?.tagName;

      if (tagName === 'INPUT' || tagName === 'TEXTAREA' || tagName === 'SELECT') {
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
  }, [card, flipped, rate]);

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
        <div className="mx-auto max-w-xl rounded-2xl border border-[var(--color-border)] bg-[var(--color-surface-elevated)] p-8 sm:p-12 text-center space-y-5">
          <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-[var(--color-accent-soft)] text-[var(--color-accent)]">
            <Check className="h-6 w-6" aria-hidden="true" />
          </span>
          <div className="space-y-1.5">
            <h2 className="font-serif-display text-3xl text-[var(--color-ink)]">
              Session complete
            </h2>
            <p className="text-sm text-[var(--color-ink-muted)]">
              You reviewed <strong className="text-[var(--color-ink)]">{reviewedCount}</strong>{' '}
              card{reviewedCount === 1 ? '' : 's'} with{' '}
              <strong className="text-[var(--color-accent)]">{accuracy}%</strong> Good/Easy recall.
            </p>
          </div>
          <div className="flex flex-wrap items-center justify-center gap-2.5 pt-2">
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

  return (
    <div className="mx-auto max-w-3xl space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link
          to="/decks"
          className="inline-flex min-h-[40px] items-center gap-1.5 text-sm font-medium text-[var(--color-ink-muted)] hover:text-[var(--color-ink)]"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          Decks
        </Link>

        <div className="flex items-center gap-3">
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
                  {d.name} ({d.dueCount} due)
                </option>
              ))}
            </select>
          )}
          <span className="font-mono-tabular text-xs text-[var(--color-ink-muted)] whitespace-nowrap">
            {remainingCount > 0
              ? `${cards.length} / ${dueCount} due`
              : `${dueCount} due`}
          </span>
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

      {/* Keying by card.id guarantees a new card mounts on its Front face with zero answer flash */}
      <div key={card.id} className="[perspective:1200px]">
        <div
          role="button"
          tabIndex={0}
          aria-label={flipped ? 'Show front of card' : 'Show back of card'}
          onClick={() => setFlipped((value) => !value)}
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
              <span>Front</span>
              <span className="hidden sm:inline">Click or press Space to flip</span>
            </div>
            <div className="flex flex-1 items-center justify-center py-4 sm:py-8">
              <p className="font-serif-display whitespace-pre-wrap break-words text-center text-2xl leading-snug text-[var(--color-ink)] sm:text-3xl">
                {card.front}
              </p>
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
              <span className="hidden sm:inline">Press 1–4 to rate recall</span>
            </div>
            <div className="flex flex-1 items-center justify-center py-4 sm:py-8">
              <p className="whitespace-pre-wrap break-words text-center text-lg leading-relaxed text-[var(--color-ink)] sm:text-xl">
                {card.back}
              </p>
            </div>
          </div>
        </div>
      </div>

      {!flipped ? (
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
                  className={`flex min-h-[60px] flex-col items-start justify-center gap-1 rounded-xl border px-3.5 py-2.5 text-left transition-colors cursor-pointer disabled:cursor-wait disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 ${option.className}`}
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
            Press <kbd className="font-mono">1–4</kbd> to rate or{' '}
            <kbd className="font-mono">Space</kbd> to flip back.
          </p>
        </div>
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
