import { Loader2, Plus, Trash2 } from 'lucide-react';
import { useState } from 'react';
import type { DeckWithCounts, QuizSettings } from '@study-planner/shared';
import type { CreateQuizInput } from './groupsApi';
import { useCreateCustomQuiz, useCreateMixedQuiz } from './groupsApi';

interface CustomQuestion {
  prompt: string;
  options: string[];
  correctOption: number;
}

interface CustomQuizBuilderProps {
  groupId: string;
  settings: QuizSettings;
  onCreated: (quizId: string) => void;
  mixed?: boolean;
  decks?: DeckWithCounts[];
  deckId?: string;
  deckCount?: number;
  onDeckChange?: (deckId: string) => void;
  onDeckCountChange?: (count: number) => void;
}

function emptyQuestion(): CustomQuestion {
  return {
    prompt: '',
    options: ['', '', '', ''],
    correctOption: 0,
  };
}

export function CustomQuizBuilder({
  groupId,
  settings,
  onCreated,
  mixed = false,
  decks = [],
  deckId = '',
  deckCount = 5,
  onDeckChange,
  onDeckCountChange,
}: CustomQuizBuilderProps) {
  const mixedQuiz = useCreateMixedQuiz(groupId);
  const customQuiz = useCreateCustomQuiz(groupId);
  const createQuiz = mixed ? mixedQuiz : customQuiz;
  const [questions, setQuestions] = useState<CustomQuestion[]>([emptyQuestion()]);
  const [validationError, setValidationError] = useState<string | null>(null);

  function updateQuestion(
    index: number,
    patch: Partial<CustomQuestion>,
  ): void {
    setQuestions((current) =>
      current.map((question, questionIndex) =>
        questionIndex === index ? { ...question, ...patch } : question,
      ),
    );
  }

  function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setValidationError(null);

    const trimmed = questions.map((question) => ({
      prompt: question.prompt.trim(),
      options: question.options.map((option) => option.trim()),
      correctOption: question.correctOption,
    }));

    const invalid = trimmed.find(
      (question) =>
        question.prompt.length === 0 ||
        question.options.some((option) => option.length === 0) ||
        new Set(question.options.map((option) => option.toLowerCase())).size !== 4,
    );

    if (invalid) {
      setValidationError(
        'Every question needs a prompt and four unique, non-empty options.',
      );
      return;
    }

    if (mixed) {
      if (!deckId || deckCount < 1) {
        setValidationError('Choose a deck and at least one deck question.');
        return;
      }
      if (trimmed.length + deckCount > 20) {
        setValidationError('A mixed quiz can have at most 20 questions.');
        return;
      }
    }

    const input: CreateQuizInput =
      mixed
        ? {
            deckId,
            customQuestions: trimmed,
            questionCount: trimmed.length + deckCount,
            settings,
          }
        : { customQuestions: trimmed, settings };
    createQuiz.mutate(input, {
      onSuccess: (data) => onCreated(data.quiz.id),
    });
  }

  return (
    <form onSubmit={handleSubmit} className="mt-4 space-y-4">
      <div className="flex items-center justify-between gap-3">
        <p className="text-sm text-[var(--color-ink-muted)]">
          Write your own questions. Each one needs four options and one correct
          answer.
        </p>
        <span className="shrink-0 text-xs font-medium text-[var(--color-ink-muted)]">
          {questions.length}/20
        </span>
      </div>

      {mixed && decks.length === 0 ? (
        <p className="text-sm text-[var(--color-danger)]">
          Create a deck before making a mixed quiz.
        </p>
      ) : null}

      {mixed ? (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-[minmax(0,1fr)_160px]">
          <label className="block">
            <span className="mb-1 block text-sm font-medium text-[var(--color-ink)]">
              Deck questions
            </span>
            <select
              value={deckId}
              onChange={(event) => onDeckChange?.(event.target.value)}
              disabled={decks.length === 0}
              className="w-full rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)] px-3 py-2.5 text-sm text-[var(--color-ink)] outline-none focus:border-[var(--color-accent)] disabled:cursor-not-allowed disabled:opacity-60"
            >
              <option value="">Choose a deck</option>
              {decks.map((deck) => (
                <option key={deck.id} value={deck.id}>
                  {deck.name} ({deck.totalCards} cards)
                </option>
              ))}
            </select>
          </label>
          <label className="block">
            <span className="mb-1 block text-sm font-medium text-[var(--color-ink)]">
              From deck
            </span>
            <select
              value={deckCount}
              onChange={(event) => onDeckCountChange?.(Number(event.target.value))}
              disabled={decks.length === 0}
              className="w-full rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)] px-3 py-2.5 text-sm text-[var(--color-ink)] outline-none focus:border-[var(--color-accent)] disabled:cursor-not-allowed disabled:opacity-60"
            >
              {[1, 2, 3, 4, 5].map((count) => (
                <option key={count} value={count}>
                  {count}
                </option>
              ))}
            </select>
          </label>
        </div>
      ) : null}

      <div className="space-y-3">
        {questions.map((question, questionIndex) => (
          <div
            key={questionIndex}
            className="rounded-xl border border-[var(--color-border)] p-4"
          >
            <div className="flex items-center justify-between gap-3">
              <h3 className="text-sm font-semibold text-[var(--color-ink)]">
                Question {questionIndex + 1}
              </h3>
              <button
                type="button"
                onClick={() =>
                  setQuestions((current) => current.filter((_, index) => index !== questionIndex))
                }
                disabled={questions.length === 1}
                className="inline-flex items-center gap-1 rounded-md border border-[var(--color-border)] px-2 py-1 text-xs font-medium text-[var(--color-ink-muted)] hover:bg-[var(--color-surface)] disabled:cursor-not-allowed disabled:opacity-50 cursor-pointer"
              >
                <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                Remove
              </button>
            </div>

            <label className="mt-3 block">
              <span className="mb-1 block text-sm font-medium text-[var(--color-ink)]">
                Prompt
              </span>
              <textarea
                value={question.prompt}
                onChange={(event) =>
                  updateQuestion(questionIndex, { prompt: event.target.value })
                }
                rows={2}
                maxLength={500}
                className="w-full rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)] px-3 py-2 text-sm text-[var(--color-ink)] outline-none focus:border-[var(--color-accent)]"
                placeholder="What is the question?"
              />
            </label>

            <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2">
              {question.options.map((option, optionIndex) => (
                <label
                  key={optionIndex}
                  className="flex items-center gap-2 rounded-lg border border-[var(--color-border)] px-3 py-2"
                >
                  <input
                    type="radio"
                    name={`correct-${questionIndex}`}
                    checked={question.correctOption === optionIndex}
                    onChange={() =>
                      updateQuestion(questionIndex, { correctOption: optionIndex })
                    }
                    className="h-4 w-4 accent-[var(--color-accent)]"
                    aria-label={`Mark option ${optionIndex + 1} correct for question ${questionIndex + 1}`}
                  />
                  <input
                    value={option}
                    onChange={(event) => {
                      const options = [...question.options];
                      options[optionIndex] = event.target.value;
                      updateQuestion(questionIndex, { options });
                    }}
                    maxLength={200}
                    className="min-w-0 flex-1 bg-transparent text-sm text-[var(--color-ink)] outline-none"
                    placeholder={`Option ${optionIndex + 1}`}
                  />
                </label>
              ))}
            </div>
          </div>
        ))}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <button
          type="button"
          onClick={() =>
            setQuestions((current) =>
              current.length < 20 ? [...current, emptyQuestion()] : current,
            )
          }
          disabled={questions.length >= 20}
          className="inline-flex items-center gap-2 rounded-lg border border-[var(--color-border)] px-3 py-2 text-sm font-semibold text-[var(--color-ink)] hover:bg-[var(--color-surface)] disabled:cursor-not-allowed disabled:opacity-50 cursor-pointer"
        >
          <Plus className="h-4 w-4" aria-hidden="true" />
          Add question
        </button>

        <button
          type="submit"
          disabled={createQuiz.isPending}
          className="inline-flex items-center justify-center gap-2 rounded-lg bg-[var(--color-accent)] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[var(--color-accent-hover)] disabled:cursor-not-allowed disabled:opacity-60 cursor-pointer"
        >
          {createQuiz.isPending ? (
            <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
          ) : (
            <Plus className="h-4 w-4" aria-hidden="true" />
          )}
          Create {mixed ? 'mixed' : 'custom'} quiz
        </button>
      </div>

      {validationError ? (
        <p role="alert" className="text-sm text-[var(--color-danger)]">
          {validationError}
        </p>
      ) : null}
      {createQuiz.error ? (
        <p role="alert" className="text-sm text-[var(--color-danger)]">
          {createQuiz.error.message}
        </p>
      ) : null}
    </form>
  );
}