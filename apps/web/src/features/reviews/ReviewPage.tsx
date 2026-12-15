import { evaluateReview, type ReviewCard, type ReviewRating } from '@study-planner/shared';
import { Check, ArrowLeft, RefreshCw } from 'lucide-react';
import { useEffect, useCallback, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useSubmitReview, useReviewQueue } from './reviewsApi';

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
      'border-red-200 bg-red-50 text-red-800 hover:bg-red-100 focus-visible:ring-red-400',
  },
  {
    rating: 2,
    label: 'Hard',
    key: '2',
    className:
      'border-amber-200 bg-amber-50 text-amber-900 hover:bg-amber-100 focus-visible:ring-amber-400',
  },
  {
    rating: 3,
    label: 'Good',
    key: '3',
    className:
      'border-[var(--color-accent)]/30 bg-[var(--color-accent-soft)] text-[var(--color-accent)] hover:bg-[var(--color-accent)] hover:text-white focus-visible:ring-[var(--color-accent)]',
  },
  {
    rating: 4,
    label: 'Easy',
    key: '4',
    className:
      'border-blue-200 bg-blue-50 text-blue-800 hover:bg-blue-100 focus-visible:ring-blue-400',
  },
];

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function ReviewSession({ deckId }: { deckId: string | null }) {
  const queue = useReviewQueue(deckId);
  const submitReview = useSubmitReview();
  const [index] = useState(0);
  const [flipped, setFlipped] = useState(false);
  const [reviewedCount, setReviewedCount] = useState(0);
  const [actionError, setActionError] = useState<string | null>(null);

  const cards = queue.data?.cards ?? [];
  const dueCount = queue.data?.dueCount ?? 0;
  const card: ReviewCard | undefined = cards[index];

  useEffect(() => {
    setFlipped(false);
    setActionError(null);
  }, [card?.id]);

  const rate = useCallback(
    async (rating: ReviewRating) => {
      if (!card || submitReview.isPending) return;

      setActionError(null);
      try {
        await submitReview.mutateAsync({ cardId: card.id, rating });
        setReviewedCount((count) => count + 1);
        // The reviewed card is removed from the cached queue, so the next card
        // shifts into the current index. No refetch is needed.
      } catch (error) {
        setActionError(
          error instanceof Error ? error.message : 'Could not save your review. Please try again.',
        );
      }
    },
    [card, submitReview],
  );

  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      const target = event.target as HTMLElement | null;
      const tagName = target?.tagName;

      if (tagName === 'INPUT' || tagName === 'TEXTAREA' || tagName === 'SELECT') {
        return;
      }

      // Let buttons and links handle their own Space/Enter activation.
      if (
        (tagName === 'BUTTON' || tagName === 'A') &&
        (event.code === 'Space' || event.key === 'Enter')
      ) {
        return;
      }

      if (event.code === 'Space' || event.key === 'Enter') {
        if (!card) return;
        event.preventDefault();
        setFlipped((value) => !value);
        return;
      }

      if (event.key >= '1' && event.key <= '4' && card) {
        event.preventDefault();
        void rate(Number(event.key) as ReviewRating);
      }
    }

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [card?.id, rate]);

  if (queue.isLoading) {
    return (
      <div className="space-y-6">
        <div className="h-8 w-40 animate-pulse rounded-lg bg-[var(--color-surface-subtle)]" />
        <div className="h-10 w-64 animate-pulse rounded-lg bg-[var(--color-surface-subtle)]" />
        <div className="h-80 animate-pulse rounded-2xl bg-[var(--color-surface-subtle)]" />
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          {[1, 2, 3, 4].map((option) => (
            <div
              key={option}
              className="h-20 animate-pulse rounded-xl bg-[var(--color-surface-subtle)]"
            />
          ))}
        </div>
      </div>
    );
  }

  if (queue.isError) {
    return (
      <div role="alert" className="rounded-2xl border border-red-200 bg-red-50 p-8 text-center space-y-3">
        <h2 className="text-lg font-semibold text-[var(--color-danger)]">Could not load the review queue</h2>
        <p className="text-sm text-red-800/80">
          {queue.error instanceof Error ? queue.error.message : 'Check that the API and database are running.'}
        </p>
        <button
          type="button"
          onClick={() => void queue.refetch()}
          className="inline-flex items-center gap-2 rounded-lg bg-[var(--color-danger)] px-4 py-2 text-sm font-semibold text-white hover:opacity-90 cursor-pointer"
        >
          <RefreshCw className="w-4 h-4" aria-hidden="true" />
          Try again
        </button>
      </div>
    );
  }

  if (!card) {
    if (reviewedCount > 0) {
      return (
        <div className="mx-auto max-w-xl rounded-2xl border border-[var(--color-border)] bg-[var(--color-surface-elevated)] p-12 text-center space-y-4">
          <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-[var(--color-accent-soft)] text-[var(--color-accent)]">
            <Check className="w-6 h-6" aria-hidden="true" />
          </span>
          <h2 className="text-2xl font-semibold tracking-tight text-[var(--color-ink)]">Queue complete</h2>
          <p className="text-sm text-[var(--color-ink-muted)]">
            You reviewed {reviewedCount} card{reviewedCount === 1 ? '' : 's'} in this session.
          </p>
          <Link
            to="/decks"
            className="inline-flex items-center gap-2 rounded-lg bg-[var(--color-accent)] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[var(--color-accent-hover)] cursor-pointer"
          >
            Back to decks
          </Link>
        </div>
      );
    }

    return (
      <div className="mx-auto max-w-xl rounded-2xl border border-dashed border-[var(--color-border)] bg-[var(--color-surface-elevated)] p-12 text-center space-y-3">
        <h2 className="text-xl font-semibold text-[var(--color-ink)]">No cards due</h2>
        <p className="text-sm text-[var(--color-ink-muted)]">
          {deckId
            ? 'This deck has no cards waiting for review right now.'
            : 'You are all caught up. New cards and reviews will appear here as they come due.'}
        </p>
        <Link
          to="/decks"
          className="inline-flex items-center gap-2 text-sm font-semibold text-[var(--color-accent)] hover:underline"
        >
          Browse decks
        </Link>
      </div>
    );
  }

  const total = reviewedCount + cards.length;
  const position = Math.min(reviewedCount + (card ? index + 1 : 0), total);
  const progress = total === 0 ? 0 : (position / total) * 100;
  const remainingCount = dueCount > cards.length ? dueCount - cards.length : 0;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link
          to="/decks"
          className="inline-flex items-center gap-1.5 text-sm font-medium text-[var(--color-ink-muted)] hover:text-[var(--color-ink)]"
        >
          <ArrowLeft className="w-4 h-4" aria-hidden="true" />
          Decks
        </Link>
        <p className="text-xs text-[var(--color-ink-muted)]">
          {remainingCount > 0
            ? `Showing ${cards.length} of ${dueCount} due cards`
            : `${dueCount} due card${dueCount === 1 ? '' : 's'}`}
        </p>
      </div>

      <div>
        <p className="text-xs font-semibold uppercase tracking-wider text-[var(--color-accent)]">
          Spaced repetition
        </p>
        <h1 className="mt-1 text-3xl font-semibold tracking-tight text-[var(--color-ink)]">Review</h1>
        {card && (
          <p className="mt-1 text-sm text-[var(--color-ink-muted)]">
            {card.deckName}
            {card.repetitions === 0 ? ' · new card' : ` · ${card.interval} day${card.interval === 1 ? '' : 's'} interval`}
          </p>
        )}
      </div>

      <div className="space-y-2">
        <div className="flex items-center justify-between text-xs text-[var(--color-ink-muted)]">
          <span>Progress</span>
          <span>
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
        {!card && reviewedCount === 0
          ? 'No cards due.'
          : card
            ? `Card ${reviewedCount + 1} of ${reviewedCount + cards.length}.`
            : 'Queue complete.'}
      </p>

      {actionError && (
        <div role="alert" className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-[var(--color-danger)]">
          {actionError}
        </div>
      )}

      <div className="[perspective:1200px]">
        <div
          role="button"
          tabIndex={0}
          aria-label={flipped ? 'Show front of card' : 'Show back of card'}
          onClick={() => setFlipped((value) => !value)}
          style={{
            position: 'relative',
            width: '100%',
            minHeight: 360,
            transformStyle: 'preserve-3d',
            transition: 'transform 500ms cubic-bezier(0.23, 1, 0.32, 1)',
            transform: flipped ? 'rotateY(180deg)' : 'rotateY(0deg)',
            cursor: 'pointer',
          }}
        >
          <div
            className="absolute inset-0 flex flex-col rounded-2xl border border-[var(--color-border)] bg-[var(--color-surface-elevated)] p-6 shadow-sm sm:p-8"
            style={{ backfaceVisibility: 'hidden', WebkitBackfaceVisibility: 'hidden' }}
            aria-hidden={flipped}
          >
            <div className="flex items-center justify-between gap-3 text-xs font-medium uppercase tracking-wider text-[var(--color-ink-muted)]">
              <span>Front</span>
              <span>Click or press Space to flip</span>
            </div>
            <div className="flex flex-1 items-center justify-center py-8">
              <p className="whitespace-pre-wrap break-words text-center text-xl leading-relaxed text-[var(--color-ink)] sm:text-2xl">
                {card.front}
              </p>
            </div>
          </div>

          <div
            className="absolute inset-0 flex flex-col rounded-2xl border border-[var(--color-accent)]/30 bg-[var(--color-accent-soft)] p-6 shadow-sm sm:p-8"
            style={{
              backfaceVisibility: 'hidden',
              WebkitBackfaceVisibility: 'hidden',
              transform: 'rotateY(180deg)',
            }}
            aria-hidden={!flipped}
          >
            <div className="flex items-center justify-between gap-3 text-xs font-medium uppercase tracking-wider text-[var(--color-accent)]">
              <span>Back</span>
              <span>Press 1-4 to rate recall</span>
            </div>
            <div className="flex flex-1 items-center justify-center py-8">
              <p className="whitespace-pre-wrap break-words text-center text-xl leading-relaxed text-[var(--color-ink)] sm:text-2xl">
                {card.back}
              </p>
            </div>
          </div>
        </div>
      </div>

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
              className={`flex flex-col items-start gap-1 rounded-xl border px-3 py-3 text-left transition-colors cursor-pointer disabled:cursor-wait disabled:opacity-60 ${option.className}`}
            >
              <span className="flex w-full items-center justify-between text-xs font-medium">
                <span className="font-mono-tabular text-[var(--color-ink-muted)]">{option.key}</span>
                <span>{preview.interval}d</span>
              </span>
              <span className="text-sm font-semibold">{option.label}</span>
            </button>
          );
        })}
      </div>

      <p className="text-center text-xs text-[var(--color-ink-muted)]">
        Space flips the card. Rate what you actually recalled — Honest ratings make the schedule useful.
      </p>
    </div>
  );
}

export function ReviewPage() {
  const [searchParams] = useSearchParams();
  const rawDeckId = searchParams.get('deckId');
  const deckId = rawDeckId && UUID_PATTERN.test(rawDeckId) ? rawDeckId : null;

  // Remount when the deck filter changes so the session index resets.
  return <ReviewSession key={deckId ?? 'all'} deckId={deckId} />;
}