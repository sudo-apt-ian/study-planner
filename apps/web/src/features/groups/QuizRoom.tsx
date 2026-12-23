import {
  ArrowLeft,
  Check,
  Loader2,
  Lock,
  Play,
  Share2,
  Trophy,
  X,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  buildQuizTeams,
  type QuizStatus,
} from '@study-planner/shared';
import {
  useAddMissed,
  useCreateQuiz,
  useFinishQuiz,
  useNextQuiz,
  useQuizState,
  useReplayQuiz,
  useSaveTemplate,
  useSetQuizReady,
  useStartQuiz,
  useAnswerQuiz,
  useQuizResults,
} from './groupsApi';
import { QuizResultsDashboard } from './QuizResultsDashboard';
import { QuizReview } from './QuizReview';

interface QuizRoomProps {
  groupId: string;
  quizId: string;
  onExit: () => void;
  onQuizCreated: (quizId: string) => void;
}

const STATUS_STYLES: Record<QuizStatus, string> = {
  lobby: 'border-amber-200 bg-amber-50 text-amber-800',
  active: 'border-emerald-200 bg-emerald-50 text-emerald-800',
  finished: 'border-slate-200 bg-slate-100 text-slate-700',
};

const STATUS_LABELS: Record<QuizStatus, string> = {
  lobby: 'Lobby',
  active: 'Live quiz',
  finished: 'Results',
};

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

export function QuizRoom({
  groupId,
  quizId,
  onExit,
  onQuizCreated,
}: QuizRoomProps) {
  const stateQuery = useQuizState(groupId, quizId);
  const resultsQuery = useQuizResults(
    groupId,
    quizId,
    stateQuery.data?.quiz.status === 'finished',
  );
  const timerEndsAt = stateQuery.data?.timerEndsAt ?? null;
  const revealAt = stateQuery.data?.revealAt ?? null;
  const quizStatus = stateQuery.data?.quiz.status;
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    if (quizStatus !== 'active') return;
    if (!timerEndsAt && !revealAt) return;
    setNow(Date.now());
    const interval = window.setInterval(() => setNow(Date.now()), 250);
    return () => window.clearInterval(interval);
  }, [timerEndsAt, revealAt, quizStatus]);
  const startQuiz = useStartQuiz(groupId, quizId);
  const answerQuiz = useAnswerQuiz(groupId, quizId);
  const nextQuiz = useNextQuiz(groupId, quizId);
  const finishQuiz = useFinishQuiz(groupId, quizId);
  const createQuiz = useCreateQuiz(groupId);
  const replayQuiz = useReplayQuiz(groupId);
  const addMissed = useAddMissed(groupId, quizId);
  const saveTemplate = useSaveTemplate(groupId, quizId);
  const setQuizReady = useSetQuizReady(groupId, quizId);
  const navigate = useNavigate();
  const [actionError, setActionError] = useState<string | null>(null);
  const [templateNotice, setTemplateNotice] = useState<string | null>(null);
  const [shareNotice, setShareNotice] = useState<string | null>(null);

  function handleSaveTemplate(): void {
    const name = window.prompt('Name this template');
    if (!name || !name.trim()) return;
    setTemplateNotice(null);
    saveTemplate.mutate(
      { name: name.trim() },
      {
        onSuccess: () => setTemplateNotice('Template saved.'),
        onError: (error) => setTemplateNotice(error.message),
      },
    );
  }

  async function handleShareResults(): Promise<void> {
    const top = state.leaderboard[0];
    const summary = `${state.quiz.title} — ${
      top ? `${top.userName} led with ${top.score} points` : 'Quiz finished'
    } (${state.leaderboard.length} player${state.leaderboard.length === 1 ? '' : 's'}).`;
    try {
      await navigator.clipboard.writeText(summary);
      setShareNotice('Results copied to the clipboard.');
    } catch {
      setShareNotice('Could not copy the results.');
    }
  }

  // Keep every hook above the early returns below. A previous version placed
  // the keydown effect after the loading/error returns, so the hook count
  // changed when quiz state arrived and React blanked the room with
  // "Rendered more hooks than during the previous render."
  useEffect(() => {
    const data = stateQuery.data;
    if (!data || data.quiz.status !== 'active') return;
    const question = data.question;
    if (!question || data.myAnswer || answerQuiz.isPending) return;
    if (data.timerEndsAt && Date.now() >= new Date(data.timerEndsAt).getTime()) return;

    function handleKeyDown(event: KeyboardEvent): void {
      if (!question) return;
      const target = event.target as HTMLElement | null;
      if (
        target &&
        ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName)
      ) {
        return;
      }
      if (!['1', '2', '3', '4'].includes(event.key)) return;
      const optionIndex = Number(event.key) - 1;
      if (optionIndex >= question.options.length) return;
      event.preventDefault();
      answerQuiz.mutate(
        { questionId: question.id, selectedOption: optionIndex },
        { onError: (error) => setActionError(error.message) },
      );
    }

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [stateQuery.data, answerQuiz]);

  if (stateQuery.isLoading) {
    return (
      <div className="space-y-4">
        <div className="h-8 w-56 animate-pulse rounded-lg bg-[var(--color-border)]" />
        <div className="h-64 animate-pulse rounded-2xl border border-[var(--color-border)] bg-[var(--color-surface-elevated)]" />
      </div>
    );
  }

  if (stateQuery.isError || !stateQuery.data) {
    return (
      <div className="space-y-4">
        <button
          type="button"
          onClick={onExit}
          className="inline-flex items-center gap-2 text-sm font-medium text-[var(--color-ink-muted)] hover:text-[var(--color-ink)] cursor-pointer"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          Back to group
        </button>
        <div
          role="alert"
          className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-[var(--color-danger)]"
        >
          Could not load this quiz. It may have been deleted or you may no longer be in the group.
        </div>
      </div>
    );
  }

  const state = stateQuery.data;
  const revealAtTime = state.revealAt ? new Date(state.revealAt).getTime() : null;
  const revealReady = revealAtTime === null || now >= revealAtTime;
  const revealRemaining =
    revealAtTime === null ? 0 : Math.max(0, Math.ceil((revealAtTime - now) / 1_000));
  const showReveal = state.allAnswered && revealReady;
  const question = state.question;
  const myAnswer = state.myAnswer;
  const timerRemaining =
    timerEndsAt && state.quiz.status === 'active'
      ? Math.max(
          0,
          Math.ceil((new Date(timerEndsAt).getTime() - now) / 1_000),
        )
      : null;
  const timeUp = timerRemaining === 0;
  const isLastQuestion =
    state.quiz.currentQuestion + 1 === state.quiz.questionCount;
  const pendingAnswer = answerQuiz.isPending;
  const answeredCount = state.currentAnswers.length;
  const waitingFor = Math.max(0, state.members.length - answeredCount);
  const me = state.members.find((member) => member.userId === state.you);
  const readyCount = state.members.filter((member) => member.ready).length;
  const allMembersReady =
    state.members.length > 0 && state.members.every((member) => member.ready);
  const teams =
    state.teams.length > 0
      ? state.teams
      : state.quiz.settings.teamsEnabled
        ? buildQuizTeams(
            state.members,
            state.leaderboard,
            state.quiz.settings.teamSize,
          )
        : [];

  function handleToggleReady(): void {
    setActionError(null);
    setQuizReady.mutate(!me?.ready, {
      onError: (error) => setActionError(error.message),
    });
  }

  function handleStart() {
    setActionError(null);
    startQuiz.mutate(undefined, { onError: (error) => setActionError(error.message) });
  }

  function handleAnswer(optionIndex: number) {
    if (!question || myAnswer || pendingAnswer || timeUp) return;
    setActionError(null);
    answerQuiz.mutate(
      { questionId: question.id, selectedOption: optionIndex },
      { onError: (error) => setActionError(error.message) },
    );
  }

  function handleNext() {
    if (!state.quiz.isHost) return;
    setActionError(null);
    if (!state.allAnswered && !window.confirm('Not everyone has answered. Advance anyway?')) {
      return;
    }
    nextQuiz.mutate(undefined, { onError: (error) => setActionError(error.message) });
  }

  function handleFinish() {
    if (!state.quiz.isHost) return;
    if (!window.confirm('End this quiz now?')) return;
    setActionError(null);
    finishQuiz.mutate(undefined, { onError: (error) => setActionError(error.message) });
  }

  function handlePlayAgain(): void {
    setActionError(null);
    if (state.quiz.deckId) {
      createQuiz.mutate(
        {
          deckId: state.quiz.deckId,
          questionCount: state.quiz.questionCount,
          settings: state.quiz.settings,
        },
        {
          onSuccess: (data) => onQuizCreated(data.quiz.id),
          onError: (error) => setActionError(error.message),
        },
      );
      return;
    }
    replayQuiz.mutate(state.quiz.id, {
      onSuccess: (data) => onQuizCreated(data.quiz.id),
      onError: (error) => setActionError(error.message),
    });
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <button
            type="button"
            onClick={onExit}
            className="mb-3 inline-flex items-center gap-2 text-sm font-medium text-[var(--color-ink-muted)] hover:text-[var(--color-ink)] cursor-pointer"
          >
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            Back to group
          </button>
          <div className="flex flex-wrap items-center gap-3">
            <h1 className="text-2xl font-semibold tracking-tight text-[var(--color-ink)]">
              {state.quiz.title}
            </h1>
            <span
              className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-semibold ${STATUS_STYLES[state.quiz.status]}`}
            >
              {state.quiz.status === 'active' ? (
                <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-emerald-500 motion-reduce:animate-none" />
              ) : state.quiz.status === 'lobby' ? (
                <Lock className="h-3 w-3" aria-hidden="true" />
              ) : (
                <Trophy className="h-3 w-3" aria-hidden="true" />
              )}
              {STATUS_LABELS[state.quiz.status]}
            </span>
          </div>
        </div>
        <div className="text-sm text-[var(--color-ink-muted)]">
          {state.quiz.status === 'active' && question
            ? `Question ${question.index + 1} of ${state.quiz.questionCount}`
            : `${state.quiz.questionCount} questions`}
        </div>
      </div>

      {actionError ? (
        <div
          role="alert"
          className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-[var(--color-danger)]"
        >
          {actionError}
        </div>
      ) : null}

      {state.quiz.status === 'active' && question ? (
        <div className="sticky top-0 z-10 flex items-center justify-between gap-3 rounded-xl border border-[var(--color-border)] bg-[var(--color-surface-elevated)] px-3 py-2 shadow-sm lg:hidden">
          <span className="text-xs font-semibold text-[var(--color-ink-muted)]">
            Question {question.index + 1}/{state.quiz.questionCount}
          </span>
          <span role="timer" className="text-xs font-semibold text-[var(--color-ink)]">
            {timerEndsAt
              ? timeUp
                ? "Time's up"
                : `${timerRemaining}s left`
              : 'No timer'}
          </span>
          <span className="text-xs text-[var(--color-ink-muted)]">
            {answeredCount}/{state.members.length} answered
          </span>
        </div>
      ) : null}

      {state.quiz.status === 'lobby' ? (
        <section className="rounded-2xl border border-[var(--color-border)] bg-[var(--color-surface-elevated)] p-6">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <h2 className="text-xl font-semibold text-[var(--color-ink)]">
                Lobby
              </h2>
              <p className="mt-2 text-sm text-[var(--color-ink-muted)]">
                {readyCount} of {state.members.length} member
                {state.members.length === 1 ? '' : 's'} ready. The host can start anytime.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-3">
              {state.quiz.isHost ? (
                <button
                  type="button"
                  onClick={handleStart}
                  disabled={startQuiz.isPending}
                  className="inline-flex min-h-[44px] items-center gap-2 rounded-lg bg-[var(--color-accent)] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[var(--color-accent-hover)] disabled:cursor-not-allowed disabled:opacity-60 cursor-pointer"
                >
                  {startQuiz.isPending ? (
                    <Loader2 className="h-4 w-4 animate-spin motion-reduce:animate-none" aria-hidden="true" />
                  ) : (
                    <Play className="h-4 w-4" aria-hidden="true" />
                  )}
                  {allMembersReady
                    ? 'Start quiz'
                    : `Start quiz (${readyCount}/${state.members.length} ready)`}
                </button>
              ) : (
                <span className="inline-flex items-center gap-2 rounded-lg border border-[var(--color-border)] px-4 py-2.5 text-sm text-[var(--color-ink-muted)]">
                  <Lock className="h-4 w-4" aria-hidden="true" />
                  Waiting for the host
                </span>
              )}
              <button
                type="button"
                onClick={handleToggleReady}
                disabled={setQuizReady.isPending}
                className={`inline-flex items-center gap-2 rounded-lg border px-4 py-2.5 text-sm font-semibold disabled:cursor-not-allowed disabled:opacity-60 cursor-pointer ${
                  me?.ready
                    ? 'border-emerald-300 bg-emerald-50 text-emerald-900 hover:bg-emerald-100'
                    : 'border-[var(--color-border)] text-[var(--color-ink)] hover:bg-[var(--color-surface)]'
                }`}
              >
                {me?.ready ? 'Cancel ready' : 'I’m ready'}
              </button>
            </div>
          </div>
          <div className="mt-5 flex flex-wrap gap-2">
            {state.members.map((member) => (
              <span
                key={member.userId}
                className={`rounded-full border px-3 py-1.5 text-sm ${
                  member.ready
                    ? 'border-emerald-300 bg-emerald-50 text-emerald-900'
                    : 'border-[var(--color-border)] text-[var(--color-ink)]'
                }`}
              >
                <span className="flex items-center gap-2">
                  <span>
                    {member.userName}
                    {state.quiz.createdBy === member.userId ? ' (host)' : ''}
                  </span>
                  {member.ready ? (
                    <Check className="h-3.5 w-3.5 text-emerald-700" aria-hidden="true" />
                  ) : (
                    <span className="h-2 w-2 rounded-full bg-[var(--color-border)]" />
                  )}
                </span>
                <span className="mt-0.5 block text-xs text-[var(--color-ink-muted)]">
                  {presenceLabel(member.lastSeenAt)}
                </span>
              </span>
            ))}
          </div>
        </section>
      ) : null}

      {state.quiz.status === 'active' && question ? (
        <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_320px] gap-6 items-start">
          <section
            aria-live="polite"
            className="rounded-2xl border border-[var(--color-border)] bg-[var(--color-surface-elevated)] p-6"
          >
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 className="text-xl font-semibold text-[var(--color-ink)]">
                {question.prompt}
              </h2>
              {state.timerEndsAt ? (
                <span
                  className={`rounded-full border px-3 py-1 text-xs font-semibold ${
                    timeUp
                      ? 'border-red-200 bg-red-50 text-red-800'
                      : 'border-[var(--color-border)] text-[var(--color-ink-muted)]'
                  }`}
                >
                  {timeUp ? "Time's up" : `${timerRemaining}s left`}
                </span>
              ) : state.allAnswered ? (
                <span className="rounded-full bg-emerald-50 px-3 py-1 text-xs font-semibold text-emerald-800">
                  {revealReady ? 'All answered' : `Revealing in ${revealRemaining}s`}
                </span>
              ) : (
                <span className="text-sm text-[var(--color-ink-muted)]">
                  {answeredCount} of {state.members.length} answered
                </span>
              )}
            </div>

            <div className="mt-5 grid gap-3">
              {question.options.map((option, optionIndex) => {
                const isSelected = myAnswer?.selectedOption === optionIndex;
                const isCorrectOption =
                  (showReveal && state.correctAnswer === option) ||
                  (isSelected && myAnswer?.isCorrect === true);
                const isWrongSelected =
                  isSelected &&
                  ((showReveal && state.correctAnswer !== option) || myAnswer?.isCorrect === false);
                let classes =
                  'flex w-full items-center gap-3 rounded-xl border p-4 text-left text-sm font-medium transition cursor-pointer disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-accent)] focus-visible:ring-offset-2';
                if (isCorrectOption) {
                  classes += ' border-emerald-400 bg-emerald-50 text-emerald-900';
                } else if (isWrongSelected) {
                  classes += ' border-red-300 bg-red-50 text-red-900';
                } else if (isSelected) {
                  classes +=
                    ' border-[var(--color-accent)] bg-[var(--color-accent-soft)] text-[var(--color-ink)]';
                } else {
                  classes +=
                    ' border-[var(--color-border)] bg-[var(--color-surface)] text-[var(--color-ink)] hover:border-[var(--color-accent)]';
                }
                if (myAnswer && !isCorrectOption && !isSelected) {
                  classes += ' opacity-60';
                }
                return (
                  <button
                    key={`${question.id}-${optionIndex}`}
                    type="button"
                    onClick={() => handleAnswer(optionIndex)}
                    disabled={Boolean(myAnswer) || pendingAnswer || timeUp}
                    aria-keyshortcuts={String(optionIndex + 1)}
                    className={classes}
                  >
                    <span className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-[var(--color-surface-elevated)] text-xs font-bold text-[var(--color-ink-muted)]">
                      {String.fromCharCode(65 + optionIndex)}
                    </span>
                    <span className="flex-1">{option}</span>
                    {isCorrectOption ? (
                      <Check className="h-4 w-4 shrink-0 text-emerald-700" aria-hidden="true" />
                    ) : null}
                    {isWrongSelected ? (
                      <X className="h-4 w-4 shrink-0 text-red-700" aria-hidden="true" />
                    ) : null}
                  </button>
                );
              })}
            </div>

            {myAnswer ? (
              <div
                aria-live="polite"
                className={`mt-4 rounded-xl border p-4 text-sm ${
                  myAnswer.isCorrect
                    ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
                    : 'border-red-200 bg-red-50 text-red-900'
                }`}
              >
                {myAnswer.isCorrect
                  ? `Correct! +${myAnswer.points} points`
                  : showReveal
                    ? `Not quite. The correct answer was “${state.correctAnswer}”.`
                    : `Answer recorded. Revealing in ${revealRemaining}s…`}
              </div>
            ) : (
              <p className="mt-4 text-sm text-[var(--color-ink-muted)]">
                {timeUp
                  ? "Time is up. Ask the host to continue."
                  : pendingAnswer
                    ? 'Submitting answer…'
                    : 'Choose an answer. Correct answers are worth up to 100 points; faster answers earn more.'}
              </p>
            )}

            {showReveal ? (
              <div className="mt-6 rounded-xl border border-[var(--color-border)] p-4">
                <h3 className="text-sm font-semibold text-[var(--color-ink)]">
                  This round
                </h3>
                <ul className="mt-3 divide-y divide-[var(--color-border)]">
                  {state.currentAnswers.map((answer) => (
                    <li
                      key={answer.userId}
                      className="flex flex-wrap items-center justify-between gap-2 py-2 text-sm"
                    >
                      <span className="text-[var(--color-ink)]">{answer.userName}</span>
                      <span className="text-[var(--color-ink-muted)]">
                        {question.options[answer.selectedOption] ?? '—'}
                      </span>
                      <span
                        className={`font-semibold ${
                          answer.isCorrect
                            ? 'text-emerald-700'
                            : 'text-[var(--color-ink-muted)]'
                        }`}
                      >
                        {answer.isCorrect ? `+${answer.points}` : '0'}
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
            ) : null}

            <div className="mt-6 flex flex-wrap items-center gap-3">
              {state.quiz.isHost ? (
                <>
                  <button
                    type="button"
                    onClick={handleNext}
                    disabled={nextQuiz.isPending}
                    className="inline-flex items-center gap-2 rounded-lg bg-[var(--color-accent)] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[var(--color-accent-hover)] disabled:cursor-not-allowed disabled:opacity-60 cursor-pointer"
                  >
                    {nextQuiz.isPending ? (
                      <Loader2 className="h-4 w-4 animate-spin motion-reduce:animate-none" aria-hidden="true" />
                    ) : (
                      <Play className="h-4 w-4" aria-hidden="true" />
                    )}
                    {isLastQuestion ? 'Finish quiz' : 'Next question'}
                  </button>
                  <button
                    type="button"
                    onClick={handleFinish}
                    disabled={finishQuiz.isPending}
                    className="rounded-lg border border-[var(--color-border)] px-4 py-2.5 text-sm font-semibold text-[var(--color-ink)] hover:bg-[var(--color-surface)] disabled:cursor-not-allowed disabled:opacity-60 cursor-pointer"
                  >
                    {finishQuiz.isPending ? 'Finishing…' : 'End quiz'}
                  </button>
                </>
              ) : (
                <span className="text-sm text-[var(--color-ink-muted)]">
                  {state.allAnswered
                    ? revealReady
                      ? 'Waiting for the host to continue…'
                      : `Revealing in ${revealRemaining}s…`
                    : `Waiting for ${waitingFor} more ${
                        waitingFor === 1 ? 'person' : 'people'
                      }…`}
                </span>
              )}
            </div>
          </section>

          <aside
            aria-label="Quiz leaderboard"
            className="rounded-2xl border border-[var(--color-border)] bg-[var(--color-surface-elevated)] p-5 lg:sticky lg:top-6"
          >
            {state.leaderboardVisible ? (
              <>
                <div className="flex items-center gap-2">
                  <Trophy className="h-4 w-4 text-[var(--color-accent)]" aria-hidden="true" />
                  <h2 className="text-sm font-semibold text-[var(--color-ink)]">
                    {teams.length > 0 ? 'Team leaderboard' : 'Leaderboard'}
                  </h2>
                </div>
                {teams.length > 0 ? (
                  <ol aria-label="Team leaderboard" className="mt-4 space-y-2">
                    {teams.map((team, index) => {
                      const isMyTeam = team.memberIds.includes(state.you);
                      return (
                        <li
                          key={team.id}
                          className={`rounded-lg px-3 py-2 ${
                            isMyTeam ? 'bg-[var(--color-accent-soft)]' : ''
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="flex min-w-0 items-center gap-2 text-sm">
                              <span className="w-4 shrink-0 text-xs text-[var(--color-ink-muted)]">
                                {index + 1}
                              </span>
                              <span className="truncate font-medium">
                                {team.name}
                                {isMyTeam ? ' (your team)' : ''}
                              </span>
                            </span>
                            <span className="text-sm font-semibold text-[var(--color-ink)]">
                              {team.score}
                            </span>
                          </div>
                          <div className="mt-1 pl-6 text-xs text-[var(--color-ink-muted)]">
                            {team.memberNames.join(' · ')} · {team.correctCount}{' '}
                            correct · {team.answeredCount} answered
                          </div>
                        </li>
                      );
                    })}
                  </ol>
                ) : (
                  <ol aria-label="Leaderboard" className="mt-4 space-y-2">
                    {state.leaderboard.map((entry, index) => (
                      <li
                        key={entry.userId}
                        className={`rounded-lg px-3 py-2 ${
                          entry.userId === state.you
                            ? 'bg-[var(--color-accent-soft)]'
                            : ''
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="flex min-w-0 items-center gap-2 text-sm">
                            <span className="w-4 shrink-0 text-xs text-[var(--color-ink-muted)]">
                              {index + 1}
                            </span>
                            <span className="truncate">
                              {entry.userName}
                              {entry.userId === state.you ? ' (you)' : ''}
                            </span>
                          </span>
                          <span className="text-sm font-semibold text-[var(--color-ink)]">
                            {entry.score}
                          </span>
                        </div>
                        <div className="mt-1 pl-6 text-xs text-[var(--color-ink-muted)]">
                          {entry.correctCount} correct · {entry.answeredCount} answered
                        </div>
                      </li>
                    ))}
                  </ol>
                )}
              </>
            ) : (
              <p className="mt-4 text-sm text-[var(--color-ink-muted)]">
                Leaderboard hidden until the quiz finishes.
              </p>
            )}
          </aside>
        </div>
      ) : null}

      {state.quiz.status === 'finished' ? (
        <section className="rounded-2xl border border-[var(--color-border)] bg-[var(--color-surface-elevated)] p-6">
          {state.review ? (
            <QuizReview
              review={state.review}
              addPending={addMissed.isPending}
              addError={addMissed.isError ? addMissed.error.message : null}
              addResult={addMissed.data ?? null}
              onAddMissed={() => addMissed.mutate()}
              onOpenReview={() => navigate('/review')}
            />
          ) : (
            <p className="mt-3 text-sm text-[var(--color-ink-muted)]">
              Review is not available for this quiz yet.
            </p>
          )}

          <div className="mt-6 flex flex-wrap items-center justify-between gap-3 border-t border-[var(--color-border)] pt-4">
            <p className="text-sm text-[var(--color-ink-muted)]">
              Save this quiz as a template to reuse its questions in a later
              quiz, or share a quick results summary.
            </p>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={handleShareResults}
                className="inline-flex items-center gap-2 rounded-lg border border-[var(--color-border)] px-3 py-2 text-sm font-semibold text-[var(--color-ink)] hover:bg-[var(--color-surface)] cursor-pointer"
              >
                <Share2 className="h-4 w-4" aria-hidden="true" />
                Share results
              </button>
              <button
                type="button"
                onClick={handleSaveTemplate}
                disabled={saveTemplate.isPending}
                className="inline-flex items-center gap-2 rounded-lg border border-[var(--color-border)] px-3 py-2 text-sm font-semibold text-[var(--color-ink)] hover:bg-[var(--color-surface)] disabled:cursor-not-allowed disabled:opacity-60 cursor-pointer"
              >
                {saveTemplate.isPending ? 'Saving…' : 'Save as template'}
              </button>
            </div>
          </div>
          {shareNotice ? (
            <p role="status" className="mt-2 text-sm text-[var(--color-ink-muted)]">
              {shareNotice}
            </p>
          ) : null}
          {templateNotice ? (
            <p role="status" className="mt-2 text-sm text-[var(--color-ink-muted)]">
              {templateNotice}
            </p>
          ) : null}

          <h2 className="mt-8 text-xl font-semibold text-[var(--color-ink)]">
          {teams.length > 0 ? 'Final team leaderboard' : 'Final leaderboard'}
        </h2>
        {teams.length > 0 ? (
          <ol className="mt-4 space-y-2">
            {teams.map((team, index) => {
              const isMyTeam = team.memberIds.includes(state.you);
              return (
                <li
                  key={team.id}
                  className={`flex items-center justify-between gap-3 rounded-lg px-3 py-2 ${
                    isMyTeam ? 'bg-[var(--color-accent-soft)]' : ''
                  }`}
                >
                  <span className="flex min-w-0 items-center gap-3 text-sm">
                    <span className="w-5 text-xs font-semibold text-[var(--color-ink-muted)]">
                      {index + 1}
                    </span>
                    <span className="truncate">
                      {team.name}
                      {isMyTeam ? ' (your team)' : ''}
                    </span>
                  </span>
                  <span className="shrink-0 text-sm font-semibold text-[var(--color-ink)]">
                    {team.score} pts · {team.correctCount} correct
                  </span>
                </li>
              );
            })}
          </ol>
        ) : (
          <ol className="mt-4 space-y-2">
            {state.leaderboard.map((entry, index) => (
              <li
                key={entry.userId}
                className={`flex items-center justify-between gap-3 rounded-lg px-3 py-2 ${
                  entry.userId === state.you
                    ? 'bg-[var(--color-accent-soft)]'
                    : ''
                }`}
              >
                <span className="flex min-w-0 items-center gap-3 text-sm">
                  <span className="w-5 text-xs font-semibold text-[var(--color-ink-muted)]">
                    {index + 1}
                  </span>
                  <span className="truncate">
                    {entry.userName}
                    {entry.userId === state.you ? ' (you)' : ''}
                  </span>
                </span>
                <span className="text-sm font-semibold text-[var(--color-ink)]">
                  {entry.score} pts · {entry.correctCount} correct
                </span>
              </li>
            ))}
          </ol>
        )}
          {state.quiz.isHost ? (
            resultsQuery.isLoading ? (
              <p className="mt-4 text-sm text-[var(--color-ink-muted)]">
                Loading results…
              </p>
            ) : resultsQuery.data ? (
              <QuizResultsDashboard results={resultsQuery.data} />
            ) : null
          ) : null}
          <div className="mt-6 flex flex-wrap gap-3">
            {state.quiz.deckId ? (
              <button
                type="button"
                onClick={handlePlayAgain}
                disabled={createQuiz.isPending}
                className="inline-flex items-center gap-2 rounded-lg bg-[var(--color-accent)] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[var(--color-accent-hover)] disabled:cursor-not-allowed disabled:opacity-60 cursor-pointer"
              >
                {createQuiz.isPending ? (
                  <Loader2 className="h-4 w-4 animate-spin motion-reduce:animate-none" aria-hidden="true" />
                ) : (
                  <Play className="h-4 w-4" aria-hidden="true" />
                )}
                Play again
              </button>
            ) : null}
            <button
              type="button"
              onClick={onExit}
              className="rounded-lg border border-[var(--color-border)] px-4 py-2.5 text-sm font-semibold text-[var(--color-ink)] hover:bg-[var(--color-surface)] cursor-pointer"
            >
              Back to group
            </button>
          </div>
        </section>
      ) : null}
    </div>
  );
}