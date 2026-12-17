import {
  ArrowLeft,
  ChevronDown,
  Copy,
  Link2,
  Loader2,
  LogOut,
  Play,
  Plus,
  SlidersHorizontal,
  Trash2,
  Users,
  Trophy,
} from 'lucide-react';
import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import type { QuizStatus } from '@study-planner/shared';
import {
  useAddGroupQuestionBankItem,
  useCreateQuiz,
  useDeleteGroupQuestionBankItem,
  useGroup,
  useGroupQuestionBank,
  useGroupQuizzes,
  useGroupTemplates,
  useLeaveGroup,
  useReplayQuiz,
  useUseTemplate,
} from './groupsApi';
import { CustomQuizBuilder } from './CustomQuizBuilder';
import { useDecks } from '@/features/decks/decksApi';
import { QuizRoom } from './QuizRoom';
import type { QuizTemplate, QuizSettings } from '@study-planner/shared';
import { defaultQuizSettings } from '@study-planner/shared';
import { QuizSettingsForm } from './QuizSettingsForm';

function presenceLabel(lastSeenAt: string | null): string {
  if (!lastSeenAt) return 'Offline';
  const seconds = Math.max(
    0,
    Math.floor((Date.now() - new Date(lastSeenAt).getTime()) / 1_000),
  );
  if (seconds < 90) return 'Online';
  if (seconds < 3_600) return `Last seen ${Math.floor(seconds / 60)}m ago`;
  return `Last seen ${new Date(lastSeenAt).toLocaleDateString()}`;
}

const STATUS_STYLES: Record<QuizStatus, string> = {
  lobby:
    'border-[var(--color-focus-amber-border)] bg-[var(--color-focus-amber-soft)] text-[var(--color-focus-amber)]',
  active:
    'border-[var(--color-accent)]/30 bg-[var(--color-accent-soft)] text-[var(--color-accent)]',
  finished:
    'border-[var(--color-border)] bg-[var(--color-surface-subtle)] text-[var(--color-ink-muted)]',
};

const STATUS_LABELS: Record<QuizStatus, string> = {
  lobby: 'Lobby',
  active: 'Live',
  finished: 'Finished',
};

function TemplateItem({
  template,
  groupId,
  onUsed,
}: {
  template: QuizTemplate;
  groupId: string;
  onUsed: (quizId: string) => void;
}) {
  const useTemplate = useUseTemplate(groupId, template.id);

  return (
    <li className="rounded-xl border border-[var(--color-border)] bg-[var(--color-surface-elevated)] p-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h3 className="truncate font-semibold text-[var(--color-ink)]">
            {template.name}
          </h3>
          <p className="mt-1 text-sm text-[var(--color-ink-muted)]">
            {template.questionCount} questions · saved{' '}
            {new Date(template.createdAt).toLocaleDateString()}
          </p>
        </div>
        <button
          type="button"
          onClick={() =>
            useTemplate.mutate(undefined, {
              onSuccess: (data) => onUsed(data.quiz.id),
            })
          }
          disabled={useTemplate.isPending}
          className="rounded-lg border border-[var(--color-border)] px-3 py-2 text-sm font-semibold text-[var(--color-ink)] hover:bg-[var(--color-surface)] disabled:cursor-not-allowed disabled:opacity-60 cursor-pointer"
        >
          {useTemplate.isPending ? 'Opening…' : 'Use template'}
        </button>
      </div>
      {useTemplate.error ? (
        <p role="alert" className="mt-2 text-sm text-[var(--color-danger)]">
          {useTemplate.error.message}
        </p>
      ) : null}
    </li>
  );
}

export function GroupDetailPage() {
  const { groupId, quizId: routeQuizId } = useParams<{ groupId: string; quizId?: string }>();
  const groupQuery = useGroup(groupId);
  const quizzesQuery = useGroupQuizzes(groupId);
  const bankQuery = useGroupQuestionBank(groupId);
  const addBankItem = useAddGroupQuestionBankItem(groupId ?? '');
  const deleteBankItem = useDeleteGroupQuestionBankItem(groupId ?? '');
  const [bankPrompt, setBankPrompt] = useState('');
  const [bankOptions, setBankOptions] = useState(['', '', '', '']);
  const [bankCorrect, setBankCorrect] = useState(0);
  const [bankError, setBankError] = useState<string | null>(null);
  const decksQuery = useDecks();
  const createQuiz = useCreateQuiz(groupId ?? '');
  const replayQuiz = useReplayQuiz(groupId ?? '');
  const leaveGroup = useLeaveGroup(groupId ?? '');
  const [selectedDeckId, setSelectedDeckId] = useState('');
  const [copied, setCopied] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);
  const [questionCount, setQuestionCount] = useState(5);
  const [settings, setSettings] = useState<QuizSettings>(defaultQuizSettings);
  const [creationMode, setCreationMode] = useState<
    'deck' | 'custom' | 'mixed'
  >('deck');
  const [mixedDeckId, setMixedDeckId] = useState('');
  const [mixedDeckCount, setMixedDeckCount] = useState(5);
  const [activeTab, setActiveTab] = useState<'quizzes' | 'bank' | 'templates'>('quizzes');
  const templatesQuery = useGroupTemplates(groupId);
  const navigate = useNavigate();
  const [leaderboardScope, setLeaderboardScope] = useState<'weekly' | 'all-time'>(
    'weekly',
  );
  const [quizFilter, setQuizFilter] = useState<
    'all' | 'lobby' | 'active' | 'finished'
  >('all');

  const selectedQuizId = routeQuizId ?? null;

  function openQuiz(quizId: string | null) {
    if (!groupId) return;
    navigate(quizId ? `/groups/${groupId}/quizzes/${quizId}` : `/groups/${groupId}`);
  }

  const group = groupQuery.data;
  const quizzes = quizzesQuery.data ?? [];
  const decks = decksQuery.data ?? [];
  const leaderboard = group
    ? leaderboardScope === 'weekly'
      ? group.weeklyLeaderboard
      : group.allTimeLeaderboard
    : [];
  const weeklyLeader = group?.weeklyLeaderboard[0];
  const allTimeLeader = group?.allTimeLeaderboard[0];
  const filteredQuizzes = quizzes.filter(
    (quiz) => quizFilter === 'all' || quiz.status === quizFilter,
  );
  const usableDecks = decks.filter((deck) => deck.totalCards >= questionCount);
  const usableMixedDecks = decks.filter(
    (deck) => deck.totalCards >= mixedDeckCount,
  );
  const activeDeckId = selectedDeckId || usableDecks[0]?.id || '';

  const settingsSummary = [
    settings.timerSeconds ? `${settings.timerSeconds}s timer` : 'No timer',
    settings.teamsEnabled ? `Teams (${settings.teamSize})` : 'Solo',
    settings.shuffleQuestions || settings.shuffleOptions ? 'Shuffled' : 'Ordered',
  ].join(' · ');

  if (selectedQuizId && groupId) {
    return (
      <QuizRoom
        key={selectedQuizId}
        groupId={groupId}
        quizId={selectedQuizId}
        onExit={() => openQuiz(null)}
        onQuizCreated={(quizId) => openQuiz(quizId)}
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
          className="rounded-xl border border-[var(--color-danger-border)] bg-[var(--color-danger-soft)] p-4 text-sm text-[var(--color-danger)]"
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

  async function handleCopyLink() {
    if (!group) return;
    try {
      const url = `${window.location.origin}/groups?invite=${encodeURIComponent(
        group.group.inviteCode,
      )}`;
      await navigator.clipboard.writeText(url);
      setCopiedLink(true);
      window.setTimeout(() => setCopiedLink(false), 2_000);
    } catch {
      setCopiedLink(false);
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
      { deckId: activeDeckId, questionCount, settings },
      {
        onSuccess: (data) => openQuiz(data.quiz.id),
      },
    );
  }

  function handleAddBankItem(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const prompt = bankPrompt.trim();
    const options = bankOptions.map((option) => option.trim());
    if (
      !prompt ||
      options.some((option) => option.length === 0) ||
      new Set(options.map((option) => option.toLowerCase())).size !== 4
    ) {
      setBankError(
        'Enter a prompt and four unique, non-empty options.',
      );
      return;
    }
    setBankError(null);
    addBankItem.mutate(
      { prompt, options, correctOption: bankCorrect },
      {
        onSuccess: () => {
          setBankPrompt('');
          setBankOptions(['', '', '', '']);
          setBankCorrect(0);
        },
      },
    );
  }

  function handleDeleteBankItem(itemId: string) {
    if (!window.confirm('Delete this question from the bank?')) return;
    deleteBankItem.mutate(itemId);
  }

  function handleCreateFromBank() {
    const ids = (bankQuery.data ?? []).slice(0, 20).map((item) => item.id);
    if (ids.length === 0) return;
    createQuiz.mutate(
      { bankQuestionIds: ids, settings },
      {
        onSuccess: (data) => openQuiz(data.quiz.id),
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
        <div className="space-y-6">
          <div
            role="tablist"
            aria-label="Group workspace sections"
            className="flex flex-wrap items-center gap-1.5 rounded-xl border border-[var(--color-border)] bg-[var(--color-surface-elevated)] p-1.5"
          >
            {(
              [
                ['quizzes', 'Quizzes', quizzes.length],
                ['bank', 'Question Bank', bankQuery.data?.length ?? 0],
                ['templates', 'Templates', templatesQuery.data?.length ?? 0],
              ] as const
            ).map(([tabKey, label, count]) => {
              const selected = activeTab === tabKey;
              return (
                <button
                  key={tabKey}
                  type="button"
                  role="tab"
                  aria-selected={selected}
                  onClick={() => setActiveTab(tabKey)}
                  className={`inline-flex min-h-[40px] flex-1 items-center justify-center gap-2 rounded-lg px-3.5 py-2 text-sm font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-accent)] cursor-pointer ${
                    selected
                      ? 'bg-[var(--color-accent)] text-white'
                      : 'text-[var(--color-ink-muted)] hover:bg-[var(--color-surface-subtle)] hover:text-[var(--color-ink)]'
                  }`}
                >
                  <span>{label}</span>
                  <span
                    className={`rounded-full px-2 py-0.5 font-mono-tabular text-[11px] ${
                      selected
                        ? 'bg-white/20 text-white'
                        : 'bg-[var(--color-surface-subtle)] text-[var(--color-ink-muted)]'
                    }`}
                  >
                    {count}
                  </span>
                </button>
              );
            })}
          </div>

          {activeTab === 'quizzes' && (
            <>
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
              {creationMode === 'custom'
                ? 'Write your own questions. Everyone in the group gets the same multiple-choice questions, and points are awarded for correct answers and speed.'
                : creationMode === 'mixed'
                  ? 'Combine your own questions with cards from a deck. Add custom questions first, then choose how many deck cards to include.'
                  : 'Pick one of your decks. Everyone in the group gets the same multiple-choice questions, and points are awarded for correct answers and speed.'}
            </p>
            <div className="mt-4 inline-flex rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)] p-1">
              <button
                type="button"
                onClick={() => setCreationMode('deck')}
                className={`rounded-md px-3 py-1.5 text-sm font-semibold ${
                  creationMode === 'deck'
                    ? 'bg-[var(--color-surface-elevated)] text-[var(--color-ink)]'
                    : 'text-[var(--color-ink-muted)] hover:text-[var(--color-ink)]'
                } cursor-pointer`}
              >
                From deck
              </button>
              <button
                type="button"
                onClick={() => setCreationMode('custom')}
                className={`rounded-md px-3 py-1.5 text-sm font-semibold ${
                  creationMode === 'custom'
                    ? 'bg-[var(--color-surface-elevated)] text-[var(--color-ink)]'
                    : 'text-[var(--color-ink-muted)] hover:text-[var(--color-ink)]'
                } cursor-pointer`}
              >
                Custom questions
              </button>
              <button
                type="button"
                onClick={() => setCreationMode('mixed')}
                className={`rounded-md px-3 py-1.5 text-sm font-semibold ${
                  creationMode === 'mixed'
                    ? 'bg-[var(--color-surface-elevated)] text-[var(--color-ink)]'
                    : 'text-[var(--color-ink-muted)] hover:text-[var(--color-ink)]'
                } cursor-pointer`}
              >
                Deck + custom
              </button>
            </div>

            <details className="group mt-4 rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)] px-4 py-3">
              <summary className="flex list-none items-center justify-between gap-3 text-sm font-medium text-[var(--color-ink)] cursor-pointer select-none">
                <span className="inline-flex items-center gap-2">
                  <SlidersHorizontal
                    className="h-4 w-4 text-[var(--color-accent)]"
                    aria-hidden="true"
                  />
                  Advanced quiz settings
                </span>
                <span className="inline-flex items-center gap-2 text-xs text-[var(--color-ink-muted)]">
                  <span className="hidden sm:inline font-mono-tabular">{settingsSummary}</span>
                  <ChevronDown
                    className="h-4 w-4 transition-transform group-open:rotate-180"
                    aria-hidden="true"
                  />
                </span>
              </summary>
              <div className="pb-1">
                <QuizSettingsForm settings={settings} onChange={setSettings} />
              </div>
            </details>

            {creationMode === 'custom' ? (
              <CustomQuizBuilder
                groupId={groupId ?? ''}
                settings={settings}
                onCreated={(quizId) => openQuiz(quizId)}
              />
            ) : creationMode === 'mixed' ? (
              <CustomQuizBuilder
                groupId={groupId ?? ''}
                settings={settings}
                mixed
                decks={usableMixedDecks}
                deckId={mixedDeckId}
                deckCount={mixedDeckCount}
                onDeckChange={setMixedDeckId}
                onDeckCountChange={setMixedDeckCount}
                onCreated={(quizId) => openQuiz(quizId)}
              />
            ) : (
              <>
                <form
                  onSubmit={handleCreateQuiz}
                  className="mt-4 grid grid-cols-1 sm:grid-cols-[minmax(0,1fr)_140px_auto] gap-3 sm:items-end"
                >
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
                    Create a deck with at least {questionCount} cards before
                    starting a quiz.
                  </p>
                ) : null}
              </>
            )}
          </section>

              <section aria-labelledby="quizzes-heading">
                <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
                  <div>
                    <h2
                      id="quizzes-heading"
                      className="text-xl font-semibold text-[var(--color-ink)]"
                    >
                      Quizzes
                    </h2>
                    <span className="text-sm text-[var(--color-ink-muted)]">
                      {filteredQuizzes.length}{' '}
                      {filteredQuizzes.length === 1 ? 'quiz' : 'quizzes'}
                    </span>
                  </div>
                  <div className="inline-flex flex-wrap rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)] p-1">
                    {(
                      [
                        ['all', 'All'],
                        ['lobby', 'Lobby'],
                        ['active', 'Live'],
                        ['finished', 'Finished'],
                      ] as const
                    ).map(([value, label]) => (
                      <button
                        key={value}
                        type="button"
                        onClick={() => setQuizFilter(value)}
                        className={`rounded-md px-2.5 py-1 text-xs font-semibold ${
                          quizFilter === value
                            ? 'bg-[var(--color-surface-elevated)] text-[var(--color-ink)]'
                            : 'text-[var(--color-ink-muted)] hover:text-[var(--color-ink)]'
                        } cursor-pointer`}
                      >
                        {label}
                      </button>
                    ))}
                  </div>
                </div>

                {quizzesQuery.isLoading ? (
                  <div className="h-32 animate-pulse rounded-2xl border border-[var(--color-border)] bg-[var(--color-surface-elevated)]" />
                ) : quizzesQuery.isError ? (
                  <div
                    role="alert"
                    className="rounded-xl border border-[var(--color-danger-border)] bg-[var(--color-danger-soft)] p-4 text-sm text-[var(--color-danger)]"
                  >
                    Could not load quizzes.
                  </div>
                ) : filteredQuizzes.length === 0 ? (
                  <div className="rounded-2xl border border-dashed border-[var(--color-border)] bg-[var(--color-surface-elevated)] p-8 text-center">
                    <p className="text-sm text-[var(--color-ink-muted)]">
                      {quizzes.length === 0
                        ? 'No quizzes yet. Create one above to start a group battle.'
                        : 'No quizzes in this view.'}
                    </p>
                  </div>
                ) : (
                  <ul className="space-y-3">
                    {filteredQuizzes.map((quiz) => (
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
                          {quiz.status === 'finished' ? (
                            <p className="mt-1 text-xs text-[var(--color-ink-muted)]">
                              {quiz.participantCount} player
                              {quiz.participantCount === 1 ? '' : 's'} · top score{' '}
                              {quiz.topScore} · finished{' '}
                              {quiz.finishedAt
                                ? new Date(quiz.finishedAt).toLocaleDateString()
                                : 'earlier'}
                            </p>
                          ) : null}
                        </div>
                        <div className="flex flex-wrap gap-2">
                          {quiz.status === 'finished' ? (
                            <>
                              <button
                                type="button"
                                onClick={() => openQuiz(quiz.id)}
                                className="min-h-[40px] rounded-lg bg-[var(--color-accent)] px-3.5 py-2 text-sm font-semibold text-white hover:bg-[var(--color-accent-hover)] cursor-pointer"
                              >
                                View results
                              </button>
                              {quiz.createdBy === group?.you ? (
                                <button
                                  type="button"
                                  disabled={replayQuiz.isPending}
                                  onClick={() =>
                                    replayQuiz.mutate(quiz.id, {
                                      onSuccess: (data) => openQuiz(data.quiz.id),
                                    })
                                  }
                                  className="min-h-[40px] rounded-lg border border-[var(--color-border)] px-3.5 py-2 text-sm font-semibold text-[var(--color-ink)] hover:bg-[var(--color-surface)] disabled:cursor-not-allowed disabled:opacity-60 cursor-pointer"
                                >
                                  {replayQuiz.isPending ? 'Creating…' : 'Create again'}
                                </button>
                              ) : null}
                            </>
                          ) : (
                            <button
                              type="button"
                              onClick={() => openQuiz(quiz.id)}
                              className="min-h-[40px] rounded-lg border border-[var(--color-border)] px-3.5 py-2 text-sm font-semibold text-[var(--color-ink)] hover:bg-[var(--color-surface)] cursor-pointer"
                            >
                              {quiz.status === 'lobby' ? 'Open lobby' : 'Open quiz'}
                            </button>
                          )}
                        </div>
                      </li>
                    ))}
                  </ul>
                )}

                {replayQuiz.error ? (
                  <p role="alert" className="mt-3 text-sm text-[var(--color-danger)]">
                    {replayQuiz.error.message}
                  </p>
                ) : null}
              </section>
            </>
          )}

          {activeTab === 'bank' && (
          <section
            aria-labelledby="bank-heading"
            className="rounded-2xl border border-[var(--color-border)] bg-[var(--color-surface-elevated)] p-6"
          >
            <h2
              id="bank-heading"
              className="flex items-center gap-2 text-xl font-semibold text-[var(--color-ink)]"
            >
              <Plus className="h-5 w-5 text-[var(--color-accent)]" aria-hidden="true" />
              Group question bank
            </h2>
            <p className="mt-2 text-sm text-[var(--color-ink-muted)]">
              Host-authored questions for this group. Build a quiz directly from
              the bank, or add questions here for later quizzes.
            </p>

            {group.group.createdBy === group.you ? (
              <form onSubmit={handleAddBankItem} className="mt-4 space-y-3">
                <label className="block">
                  <span className="mb-1 block text-sm font-medium text-[var(--color-ink)]">
                    Prompt
                  </span>
                  <input
                    value={bankPrompt}
                    onChange={(event) => setBankPrompt(event.target.value)}
                    maxLength={500}
                    placeholder="What should the group memorize?"
                    className="w-full rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)] px-3 py-2.5 text-sm text-[var(--color-ink)] outline-none focus:border-[var(--color-accent)]"
                  />
                </label>

                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  {bankOptions.map((option, optionIndex) => (
                    <label
                      key={optionIndex}
                      className="flex items-center gap-2 rounded-lg border border-[var(--color-border)] px-3 py-2"
                    >
                      <input
                        type="radio"
                        name="bank-correct"
                        checked={bankCorrect === optionIndex}
                        onChange={() => setBankCorrect(optionIndex)}
                        className="h-4 w-4 accent-[var(--color-accent)]"
                        aria-label={`Mark option ${optionIndex + 1} correct`}
                      />
                      <input
                        value={option}
                        onChange={(event) => {
                          const next = [...bankOptions];
                          next[optionIndex] = event.target.value;
                          setBankOptions(next);
                        }}
                        maxLength={200}
                        className="min-w-0 flex-1 bg-transparent text-sm text-[var(--color-ink)] outline-none"
                        placeholder={`Option ${optionIndex + 1}`}
                      />
                    </label>
                  ))}
                </div>

                <button
                  type="submit"
                  disabled={addBankItem.isPending}
                  className="inline-flex items-center justify-center gap-2 rounded-lg bg-[var(--color-accent)] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[var(--color-accent-hover)] disabled:cursor-not-allowed disabled:opacity-60 cursor-pointer"
                >
                  {addBankItem.isPending ? (
                    <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                  ) : (
                    <Plus className="h-4 w-4" aria-hidden="true" />
                  )}
                  Add to bank
                </button>
              </form>
            ) : (
              <p className="mt-4 text-sm text-[var(--color-ink-muted)]">
                Only the group owner can add or delete bank questions.
              </p>
            )}

            {bankError ? (
              <p role="alert" className="mt-3 text-sm text-[var(--color-danger)]">
                {bankError}
              </p>
            ) : null}
            {addBankItem.error ? (
              <p role="alert" className="mt-3 text-sm text-[var(--color-danger)]">
                {addBankItem.error.message}
              </p>
            ) : null}

            {bankQuery.isLoading ? (
              <p className="mt-4 text-sm text-[var(--color-ink-muted)]">
                Loading bank…
              </p>
            ) : null}
            {bankQuery.error ? (
              <p role="alert" className="mt-4 text-sm text-[var(--color-danger)]">
                {bankQuery.error.message}
              </p>
            ) : null}

            {bankQuery.data && bankQuery.data.length === 0 ? (
              <p className="mt-4 text-sm text-[var(--color-ink-muted)]">
                The bank is empty. Add a question to get started.
              </p>
            ) : null}

            {bankQuery.data && bankQuery.data.length > 0 ? (
              <>
                <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
                  <p className="text-sm text-[var(--color-ink-muted)]">
                    {bankQuery.data.length}{' '}
                    {bankQuery.data.length === 1 ? 'question' : 'questions'} in the
                    bank
                  </p>
                  <button
                    type="button"
                    onClick={handleCreateFromBank}
                    disabled={createQuiz.isPending || bankQuery.data.length === 0}
                    className="inline-flex items-center justify-center gap-2 rounded-lg bg-[var(--color-accent)] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[var(--color-accent-hover)] disabled:cursor-not-allowed disabled:opacity-60 cursor-pointer"
                  >
                    {createQuiz.isPending ? (
                      <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                    ) : (
                      <Play className="h-4 w-4" aria-hidden="true" />
                    )}
                    Create quiz from bank
                  </button>
                </div>
                {bankQuery.data.length > 20 ? (
                  <p className="mt-2 text-xs text-[var(--color-ink-muted)]">
                    Using the 20 most recent bank questions for this quiz.
                  </p>
                ) : null}
                <ul className="mt-3 space-y-2">
                  {bankQuery.data.slice(0, 20).map((item) => (
                    <li
                      key={item.id}
                      className="flex items-start justify-between gap-3 rounded-lg border border-[var(--color-border)] px-3 py-2"
                    >
                      <div className="min-w-0">
                        <p className="text-sm font-medium text-[var(--color-ink)]">
                          {item.prompt}
                        </p>
                        <p className="mt-1 text-xs text-[var(--color-ink-muted)]">
                          {item.options.join(' · ')}
                        </p>
                      </div>
                      {group.group.createdBy === group.you ? (
                        <button
                          type="button"
                          onClick={() => handleDeleteBankItem(item.id)}
                          disabled={deleteBankItem.isPending}
                          aria-label={`Delete bank question: ${item.prompt}`}
                          className="inline-flex items-center gap-1 rounded-md border border-[var(--color-border)] px-2 py-1 text-xs font-medium text-[var(--color-ink-muted)] hover:bg-[var(--color-surface)] disabled:cursor-not-allowed disabled:opacity-50 cursor-pointer"
                        >
                          <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                          Delete
                        </button>
                      ) : null}
                    </li>
                  ))}
                </ul>
              </>
            ) : null}
          </section>
          )}

          {activeTab === 'templates' && (
          <section aria-labelledby="templates-heading">
            <div className="mb-4 flex items-center justify-between">
              <h2
                id="templates-heading"
                className="text-xl font-semibold text-[var(--color-ink)]"
              >
                Templates
              </h2>
              <span className="text-sm text-[var(--color-ink-muted)]">
                {templatesQuery.data?.length ?? 0}{' '}
                {(templatesQuery.data?.length ?? 0) === 1 ? 'template' : 'templates'}
              </span>
            </div>

            {templatesQuery.isLoading ? (
              <div className="h-24 animate-pulse rounded-2xl border border-[var(--color-border)] bg-[var(--color-surface-elevated)]" />
            ) : templatesQuery.isError ? (
              <div
                role="alert"
                className="rounded-xl border border-[var(--color-danger-border)] bg-[var(--color-danger-soft)] p-4 text-sm text-[var(--color-danger)]"
              >
                Could not load templates.
              </div>
            ) : (templatesQuery.data ?? []).length === 0 ? (
              <div className="rounded-2xl border border-dashed border-[var(--color-border)] bg-[var(--color-surface-elevated)] p-6 text-sm text-[var(--color-ink-muted)]">
                No templates yet. Open a finished quiz and choose “Save as
                template” to reuse its questions.
              </div>
            ) : (
              <ul className="space-y-3">
                {(templatesQuery.data ?? []).map((template) => (
                  <TemplateItem
                    key={template.id}
                    template={template}
                    groupId={groupId ?? ''}
                    onUsed={openQuiz}
                  />
                ))}
              </ul>
            )}
          </section>
          )}
        </div>

        <aside className="space-y-4 lg:sticky lg:top-6">
          <section className="rounded-2xl border border-[var(--color-border)] bg-[var(--color-surface-elevated)] p-5">
            <h2 className="text-sm font-semibold text-[var(--color-ink)]">Invite</h2>
            <p className="mt-2 text-sm text-[var(--color-ink-muted)]">
              Share this code with friends. They can join from the Groups page.
            </p>
            <div className="mt-3 space-y-2">
              <code className="block w-full rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)] px-3 py-2.5 text-center font-mono text-lg tracking-[0.18em] text-[var(--color-ink)]">
                {group.group.inviteCode}
              </code>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={handleCopyCode}
                  className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-lg border border-[var(--color-border)] px-3 py-2 text-xs font-semibold text-[var(--color-ink)] hover:bg-[var(--color-surface)] cursor-pointer"
                >
                  <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                  {copied ? 'Copied' : 'Copy code'}
                </button>
                <button
                  type="button"
                  onClick={handleCopyLink}
                  className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-lg border border-[var(--color-border)] px-3 py-2 text-xs font-semibold text-[var(--color-ink)] hover:bg-[var(--color-surface)] cursor-pointer"
                >
                  <Link2 className="h-3.5 w-3.5" aria-hidden="true" />
                  {copiedLink ? 'Copied link' : 'Copy link'}
                </button>
              </div>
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
                    {presenceLabel(member.lastSeenAt)}
                  </span>
                </li>
              ))}
            </ul>
          </section>

          <section className="rounded-2xl border border-[var(--color-border)] bg-[var(--color-surface-elevated)] p-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-sm font-semibold text-[var(--color-ink)]">
                Leaderboard
              </h2>
              <div className="inline-flex rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)] p-1">
                <button
                  type="button"
                  onClick={() => setLeaderboardScope('weekly')}
                  className={`rounded-md px-2.5 py-1 text-xs font-semibold ${
                    leaderboardScope === 'weekly'
                      ? 'bg-[var(--color-surface-elevated)] text-[var(--color-ink)]'
                      : 'text-[var(--color-ink-muted)] hover:text-[var(--color-ink)]'
                  } cursor-pointer`}
                >
                  This week
                </button>
                <button
                  type="button"
                  onClick={() => setLeaderboardScope('all-time')}
                  className={`rounded-md px-2.5 py-1 text-xs font-semibold ${
                    leaderboardScope === 'all-time'
                      ? 'bg-[var(--color-surface-elevated)] text-[var(--color-ink)]'
                      : 'text-[var(--color-ink-muted)] hover:text-[var(--color-ink)]'
                  } cursor-pointer`}
                >
                  All time
                </button>
              </div>
            </div>
            <p className="mt-1 text-xs text-[var(--color-ink-muted)]">
              {leaderboardScope === 'weekly'
                ? 'Points from finished quizzes in the last 7 days.'
                : 'All-time points from every finished quiz.'}
            </p>
            <div className="mt-3 rounded-xl bg-[var(--color-accent-soft)] p-3">
              <div className="flex items-start gap-2">
                <Trophy
                  className="mt-0.5 h-4 w-4 shrink-0 text-[var(--color-accent)]"
                  aria-hidden="true"
                />
                <div className="min-w-0">
                  <p className="text-xs font-semibold uppercase tracking-wide text-[var(--color-ink-muted)]">
                    Weekly challenge
                  </p>
                  <p className="mt-0.5 text-sm text-[var(--color-ink)]">
                    {weeklyLeader
                      ? `${weeklyLeader.userName} leads with ${weeklyLeader.points} pts from ${weeklyLeader.quizzesCompleted} quiz${
                          weeklyLeader.quizzesCompleted === 1 ? '' : 'es'
                        }${
                          weeklyLeader.streak > 1
                            ? ` · ${weeklyLeader.streak}-week streak`
                            : ''
                        }.`
                      : 'Finish a quiz to set the weekly pace.'}
                  </p>
                </div>
              </div>
              <p className="mt-2 border-t border-[var(--color-border)] pt-2 text-xs text-[var(--color-ink-muted)]">
                All-time leader:{' '}
                {allTimeLeader
                  ? `${allTimeLeader.userName} · ${allTimeLeader.points} pts`
                  : 'no completed quizzes yet'}
              </p>
            </div>
            {leaderboard.length === 0 ? (
              <p className="mt-3 text-sm text-[var(--color-ink-muted)]">
                No completed quizzes yet.
              </p>
            ) : (
              <ol className="mt-3 space-y-2">
                {leaderboard.slice(0, 10).map((entry, index) => {
                  const isWeekLeader =
                    leaderboardScope === 'weekly' &&
                    weeklyLeader?.userId === entry.userId;
                  const isAllTimeLeader =
                    leaderboardScope === 'all-time' &&
                    allTimeLeader?.userId === entry.userId;
                  return (
                    <li
                      key={entry.userId}
                      className="flex items-center justify-between gap-2 text-sm"
                    >
                      <span className="flex min-w-0 items-center gap-2">
                        <span className="w-4 shrink-0 text-xs text-[var(--color-ink-muted)]">
                          {index + 1}
                        </span>
                        <span className="truncate">
                          {entry.userName}
                          {isWeekLeader ? (
                            <span className="ml-2 rounded-full bg-[var(--color-accent-soft)] px-2 py-0.5 text-[10px] font-semibold text-[var(--color-accent)]">
                              Week leader
                            </span>
                          ) : null}
                          {isAllTimeLeader ? (
                            <span className="ml-2 rounded-full bg-[var(--color-surface)] px-2 py-0.5 text-[10px] font-semibold text-[var(--color-ink-muted)]">
                              All-time leader
                            </span>
                          ) : null}
                        </span>
                      </span>
                      <span className="shrink-0 text-xs text-[var(--color-ink-muted)]">
                        {entry.points} pts · {entry.quizzesCompleted} quiz
                        {entry.quizzesCompleted === 1 ? '' : 'es'}
                        {entry.streak > 1
                          ? ` · ${entry.streak}-week streak`
                          : ''}
                      </span>
                    </li>
                  );
                })}
              </ol>
            )}
          </section>
        </aside>
      </div>
    </div>
  );
}