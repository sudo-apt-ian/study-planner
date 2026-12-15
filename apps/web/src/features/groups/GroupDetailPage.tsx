import {
  ArrowLeft,
  Copy,
  Loader2,
  LogOut,
  Play,
  Plus,
  Users,
} from 'lucide-react';
import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import type { QuizStatus } from '@study-planner/shared';
import {
  useCreateQuiz,
  useGroup,
  useGroupQuizzes,
  useLeaveGroup,
} from './groupsApi';
import { useDecks } from '@/features/decks/decksApi';
import { QuizRoom } from './QuizRoom';

const STATUS_STYLES: Record<QuizStatus, string> = {
  lobby: 'border-amber-200 bg-amber-50 text-amber-800',
  active: 'border-emerald-200 bg-emerald-50 text-emerald-800',
  finished: 'border-slate-200 bg-slate-100 text-slate-700',
};

const STATUS_LABELS: Record<QuizStatus, string> = {
  lobby: 'Lobby',
  active: 'Live',
  finished: 'Finished',
};

export function GroupDetailPage() {
  const { groupId } = useParams<{ groupId: string }>();
  const groupQuery = useGroup(groupId);
  const quizzesQuery = useGroupQuizzes(groupId);
  const decksQuery = useDecks();
  const createQuiz = useCreateQuiz(groupId ?? '');
  const leaveGroup = useLeaveGroup(groupId ?? '');
  const [selectedQuizId, setSelectedQuizId] = useState<string | null>(null);
  const [selectedDeckId, setSelectedDeckId] = useState('');
  const [copied, setCopied] = useState(false);
  const [questionCount, setQuestionCount] = useState(5);
  const navigate = useNavigate();

  const group = groupQuery.data;
  const quizzes = quizzesQuery.data ?? [];
  const decks = decksQuery.data ?? [];
  const usableDecks = decks.filter((deck) => deck.totalCards >= questionCount);
  const activeDeckId = selectedDeckId || usableDecks[0]?.id || '';

  if (selectedQuizId && groupId) {
    return (
      <QuizRoom
        key={selectedQuizId}
        groupId={groupId}
        quizId={selectedQuizId}
        onExit={() => setSelectedQuizId(null)}
        onQuizCreated={setSelectedQuizId}
      />
    );
  }

  if (groupQuery.isLoading) {
    return (
      <div className="space-y-4">
        <div className="h-8 w-64 animate-pulse rounded-lg bg-[var(--color-border)]" />
        <div className="h-64 animate-pulse rounded-2xl border border-[var(--color-border)] bg-[var(--color-surface-elevated)]" />
      </div>
    );
  }

  if (groupQuery.isError || !group) {
    return (
      <div className="space-y-4">
        <Link
          to="/groups"
          className="inline-flex items-center gap-2 text-sm font-medium text-[var(--color-ink-muted)] hover:text-[var(--color-ink)]"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          Back to groups
        </Link>
        <div
          role="alert"
          className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-[var(--color-danger)]"
        >
          Could not load this group. It may not exist or you may not be a member.
        </div>
      </div>
    );
  }

  async function handleCopyCode() {
    if (!group) return;
    try {
      await navigator.clipboard.writeText(group.group.inviteCode);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2_000);
    } catch {
      setCopied(false);
    }
  }

  function handleLeave() {
    if (!window.confirm('Leave this group?')) return;
    leaveGroup.mutate(undefined, {
      onSuccess: () => navigate('/groups'),
    });
  }

  function handleCreateQuiz(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!activeDeckId) return;
    createQuiz.mutate(
      { deckId: activeDeckId, questionCount },
      {
        onSuccess: (data) => setSelectedQuizId(data.quiz.id),
      },
    );
  }

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <Link
            to="/groups"
            className="mb-3 inline-flex items-center gap-2 text-sm font-medium text-[var(--color-ink-muted)] hover:text-[var(--color-ink)]"
          >
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            All groups
          </Link>
          <div className="flex flex-wrap items-center gap-3">
            <h1 className="text-3xl font-semibold tracking-tight text-[var(--color-ink)]">
              {group.group.name}
            </h1>
            <span className="inline-flex items-center gap-1.5 rounded-full border border-[var(--color-border)] px-3 py-1 text-xs font-medium text-[var(--color-ink-muted)]">
              <Users className="h-3 w-3" aria-hidden="true" />
              {group.members.length} members
            </span>
          </div>
        </div>
        <button
          type="button"
          onClick={handleLeave}
          disabled={leaveGroup.isPending}
          className="inline-flex items-center gap-2 rounded-lg border border-[var(--color-border)] px-4 py-2.5 text-sm font-semibold text-[var(--color-ink)] hover:bg-[var(--color-surface)] disabled:cursor-not-allowed disabled:opacity-60 cursor-pointer"
        >
          {leaveGroup.isPending ? (
            <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
          ) : (
            <LogOut className="h-4 w-4" aria-hidden="true" />
          )}
          Leave group
        </button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_340px] gap-6 items-start">
        <div className="space-y-8">
          <section
            aria-labelledby="create-quiz-heading"
            className="rounded-2xl border border-[var(--color-border)] bg-[var(--color-surface-elevated)] p-6"
          >
            <h2
              id="create-quiz-heading"
              className="flex items-center gap-2 text-xl font-semibold text-[var(--color-ink)]"
            >
              <Plus className="h-5 w-5 text-[var(--color-accent)]" aria-hidden="true" />
              Start a quiz
            </h2>
            <p className="mt-2 text-sm text-[var(--color-ink-muted)]">
              Pick one of your decks. Everyone in the group gets the same multiple-choice
              questions, and points are awarded for correct answers and speed.
            </p>
            <form onSubmit={handleCreateQuiz} className="mt-4 grid grid-cols-1 sm:grid-cols-[minmax(0,1fr)_140px_auto] gap-3 sm:items-end">
              <label className="block">
                <span className="mb-1 block text-sm font-medium text-[var(--color-ink)]">
                  Deck
                </span>
                <select
                  value={activeDeckId}
                  onChange={(event) => setSelectedDeckId(event.target.value)}
                  disabled={usableDecks.length === 0 || decksQuery.isLoading}
                  className="w-full rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)] px-3 py-2.5 text-sm text-[var(--color-ink)] outline-none focus:border-[var(--color-accent)] disabled:cursor-not-allowed disabled:opacity-60"
                >
                  {usableDecks.length === 0 ? (
                    <option value="">No deck with enough cards</option>
                  ) : null}
                  {usableDecks.map((deck) => (
                    <option key={deck.id} value={deck.id}>
                      {deck.name} ({deck.totalCards} cards)
                    </option>
                  ))}
                </select>
              </label>
              <label className="block">
                <span className="mb-1 block text-sm font-medium text-[var(--color-ink)]">
                  Questions
                </span>
                <select
                  value={questionCount}
                  onChange={(event) => setQuestionCount(Number(event.target.value))}
                  className="w-full rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)] px-3 py-2.5 text-sm text-[var(--color-ink)] outline-none focus:border-[var(--color-accent)]"
                >
                  {[5, 10, 15, 20].map((count) => (
                    <option key={count} value={count}>
                      {count}
                    </option>
                  ))}
                </select>
              </label>
              <button
                type="submit"
                disabled={createQuiz.isPending || !activeDeckId || decksQuery.isLoading}
                className="inline-flex items-center justify-center gap-2 rounded-lg bg-[var(--color-accent)] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[var(--color-accent-hover)] disabled:cursor-not-allowed disabled:opacity-60 cursor-pointer"
              >
                {createQuiz.isPending ? (
                  <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                ) : (
                  <Play className="h-4 w-4" aria-hidden="true" />
                )}
                Create
              </button>
            </form>
            {createQuiz.error ? (
              <p className="mt-3 text-sm text-[var(--color-danger)]" role="alert">
                {createQuiz.error.message}
              </p>
            ) : null}
            {usableDecks.length === 0 && !decksQuery.isLoading ? (
              <p className="mt-3 text-sm text-[var(--color-ink-muted)]">
                Create a deck with at least {questionCount} cards before starting a quiz.
              </p>
            ) : null}
          </section>

          <section aria-labelledby="quizzes-heading">
            <div className="mb-4 flex items-center justify-between">
              <h2
                id="quizzes-heading"
                className="text-xl font-semibold text-[var(--color-ink)]"
              >
                Quizzes
              </h2>
              <span className="text-sm text-[var(--color-ink-muted)]">
                {quizzes.length} {quizzes.length === 1 ? 'quiz' : 'quizzes'}
              </span>
            </div>

            {quizzesQuery.isLoading ? (
              <div className="h-32 animate-pulse rounded-2xl border border-[var(--color-border)] bg-[var(--color-surface-elevated)]" />
            ) : quizzesQuery.isError ? (
              <div
                role="alert"
                className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-[var(--color-danger)]"
              >
                Could not load quizzes.
              </div>
            ) : quizzes.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-[var(--color-border)] bg-[var(--color-surface-elevated)] p-8 text-center">
                <p className="text-sm text-[var(--color-ink-muted)]">
                  No quizzes yet. Create one above to start a group battle.
                </p>
              </div>
            ) : (
              <ul className="space-y-3">
                {quizzes.map((quiz) => (
                  <li
                    key={quiz.id}
                    className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[var(--color-border)] bg-[var(--color-surface-elevated)] p-4"
                  >
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="truncate font-semibold text-[var(--color-ink)]">
                          {quiz.title}
                        </h3>
                        <span
                          className={`rounded-full border px-2 py-0.5 text-xs font-semibold ${STATUS_STYLES[quiz.status]}`}
                        >
                          {STATUS_LABELS[quiz.status]}
                        </span>
                      </div>
                      <p className="mt-1 text-sm text-[var(--color-ink-muted)]">
                        {quiz.hostName} · {quiz.questionCount} questions ·{' '}
                        {quiz.answeredCount} answered
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setSelectedQuizId(quiz.id)}
                      className="rounded-lg border border-[var(--color-border)] px-3 py-2 text-sm font-semibold text-[var(--color-ink)] hover:bg-[var(--color-surface)] cursor-pointer"
                    >
                      {quiz.status === 'lobby' ? 'Open lobby' : 'Open quiz'}
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>

        <aside className="space-y-4 lg:sticky lg:top-6">
          <section className="rounded-2xl border border-[var(--color-border)] bg-[var(--color-surface-elevated)] p-5">
            <h2 className="text-sm font-semibold text-[var(--color-ink)]">Invite</h2>
            <p className="mt-2 text-sm text-[var(--color-ink-muted)]">
              Share this code with friends. They can join from the Groups page.
            </p>
            <div className="mt-3 flex items-center gap-2">
              <code className="flex-1 rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)] px-3 py-2 font-mono text-lg tracking-[0.18em] text-[var(--color-ink)]">
                {group.group.inviteCode}
              </code>
              <button
                type="button"
                onClick={handleCopyCode}
                className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--color-border)] px-3 py-2 text-sm font-semibold text-[var(--color-ink)] hover:bg-[var(--color-surface)] cursor-pointer"
              >
                <Copy className="h-4 w-4" aria-hidden="true" />
                {copied ? 'Copied' : 'Copy'}
              </button>
            </div>
          </section>

          <section className="rounded-2xl border border-[var(--color-border)] bg-[var(--color-surface-elevated)] p-5">
            <h2 className="text-sm font-semibold text-[var(--color-ink)]">Members</h2>
            <ul className="mt-3 space-y-2">
              {group.members.map((member) => (
                <li
                  key={member.userId}
                  className="flex items-center justify-between gap-2 text-sm"
                >
                  <span className="text-[var(--color-ink)]">
                    {member.userName}
                    {member.role === 'owner' ? (
                      <span className="ml-2 rounded-full bg-[var(--color-accent-soft)] px-2 py-0.5 text-xs font-semibold text-[var(--color-accent)]">
                        Host
                      </span>
                    ) : null}
                  </span>
                  <span className="text-xs text-[var(--color-ink-muted)]">
                    {member.role === 'owner' ? 'Owner' : 'Member'}
                  </span>
                </li>
              ))}
            </ul>
          </section>
        </aside>
      </div>
    </div>
  );
}