import { Check, Loader2, RotateCcw } from 'lucide-react';
import type {
  AddMissedResult,
  QuizReview,
  QuizReviewAnswer,
  QuizReviewQuestion,
} from '@study-planner/shared';

interface QuizReviewProps {
  review: QuizReview;
  addPending: boolean;
  addError: string | null;
  addResult: AddMissedResult | null;
  onAddMissed: () => void;
  onOpenReview: () => void;
}

function answerText(
  question: QuizReviewQuestion,
  answer: QuizReviewAnswer | null,
): string {
  if (!answer || answer.selectedOption === null) return 'No answer';
  return question.options[answer.selectedOption] ?? '—';
}

function resultMessage(result: AddMissedResult): string {
  const skipped =
    result.skippedUnavailable > 0
      ? ` Skipped ${result.skippedUnavailable} unavailable card(s).`
      : '';

  if (result.added > 0) {
    const existing =
      result.alreadyHave > 0 ? ` Already had ${result.alreadyHave}.` : '';
    return `Added ${result.added} card(s) to Quiz Misses.${existing}${skipped}`;
  }

  if (result.alreadyHave > 0) {
    return `Those cards are already in Quiz Misses.${skipped}`;
  }

  return `No new cards to add.${skipped}`;
}

export function QuizReview({
  review,
  addPending,
  addError,
  addResult,
  onAddMissed,
  onOpenReview,
}: QuizReviewProps) {
  if (review.missedCount === 0) {
    return (
      <section className="rounded-2xl border border-[var(--color-border)] bg-[var(--color-surface-elevated)] p-6">
        <h2 className="text-xl font-semibold text-[var(--color-ink)]">Review quiz</h2>
        <p className="mt-2 text-sm text-[var(--color-ink-muted)]">
          No missed cards — you got every question correct.
        </p>
      </section>
    );
  }

  return (
    <section className="rounded-2xl border border-[var(--color-border)] bg-[var(--color-surface-elevated)] p-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h2 className="text-xl font-semibold text-[var(--color-ink)]">
            Review quiz
          </h2>
          <p className="mt-2 text-sm text-[var(--color-ink-muted)]">
            You missed {review.missedCount} of {review.questions.length}{' '}
            questions. Review the answers, then add your missed cards to a
            personal Quiz Misses deck.
          </p>
        </div>

        {review.allMissesAdded ? (
          <button
            type="button"
            onClick={onOpenReview}
            className="inline-flex items-center gap-2 rounded-lg bg-[var(--color-accent)] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[var(--color-accent-hover)] cursor-pointer"
          >
            <Check className="h-4 w-4" aria-hidden="true" />
            Open review
          </button>
        ) : (
          <button
            type="button"
            onClick={onAddMissed}
            disabled={addPending}
            className="inline-flex items-center gap-2 rounded-lg bg-[var(--color-accent)] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[var(--color-accent-hover)] disabled:cursor-not-allowed disabled:opacity-60 cursor-pointer"
          >
            {addPending ? (
              <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
            ) : (
              <RotateCcw className="h-4 w-4" aria-hidden="true" />
            )}
            {addPending ? 'Adding…' : 'Add my missed cards to Quiz Misses'}
          </button>
        )}
      </div>

      {addError ? (
        <p role="alert" className="mt-3 text-sm text-[var(--color-danger)]">
          {addError}
        </p>
      ) : null}

      {addResult ? (
        <p aria-live="polite" className="mt-3 rounded-lg bg-[var(--color-surface)] px-3 py-2 text-sm text-[var(--color-ink-muted)]">
          {resultMessage(addResult)}
        </p>
      ) : null}

      <ol className="mt-5 space-y-3">
        {review.questions.map((question) => {
          const missed =
            question.yourAnswer === null || !question.yourAnswer.isCorrect;
          return (
            <li
              key={question.id}
              className={`rounded-xl border p-4 ${
                missed
                  ? 'border-red-200 bg-red-50/40'
                  : 'border-[var(--color-border)]'
              }`}
            >
              <div className="flex flex-wrap items-start justify-between gap-2">
                <h3 className="font-semibold text-[var(--color-ink)]">
                  {question.index + 1}. {question.prompt}
                </h3>
                <span
                  className={`rounded-full border px-2 py-0.5 text-xs font-semibold ${
                    missed
                      ? 'border-red-200 bg-red-50 text-red-800'
                      : 'border-emerald-200 bg-emerald-50 text-emerald-800'
                  }`}
                >
                  {missed ? 'Missed' : 'Correct'}
                </span>
              </div>

              <div className="mt-3 grid grid-cols-1 gap-1 text-sm sm:grid-cols-2">
                <p className="text-[var(--color-ink-muted)]">
                  Your answer:{' '}
                  <span className="font-medium text-[var(--color-ink)]">
                    {answerText(question, question.yourAnswer)}
                    {question.yourAnswer && question.yourAnswer.isCorrect
                      ? ` (+${question.yourAnswer.points})`
                      : ''}
                  </span>
                </p>
                <p className="text-[var(--color-ink-muted)]">
                  Correct answer:{' '}
                  <span className="font-medium text-[var(--color-ink)]">
                    {question.correctAnswer}
                  </span>
                </p>
              </div>

              {question.addedToQuizMisses ? (
                <p className="mt-2 inline-flex items-center gap-1 text-xs font-semibold text-emerald-700">
                  <Check className="h-3 w-3" aria-hidden="true" />
                  Saved to Quiz Misses
                </p>
              ) : null}

              <details className="mt-3">
                <summary className="cursor-pointer text-sm font-medium text-[var(--color-accent)]">
                  Everyone’s answers
                </summary>
                <ul className="mt-2 space-y-1 text-sm text-[var(--color-ink-muted)]">
                  {question.answers.map((answer) => (
                    <li key={answer.userId} className="flex items-center gap-2">
                      <span className="text-[var(--color-ink)]">
                        {answer.userName}
                      </span>
                      <span>
                        {answer.selectedOption === null
                          ? 'No answer'
                          : (question.options[answer.selectedOption] ?? '—')}
                      </span>
                      <span className="ml-auto">
                        {answer.isCorrect ? '✓' : '✗'}
                      </span>
                    </li>
                  ))}
                </ul>
              </details>
            </li>
          );
        })}
      </ol>
    </section>
  );
}