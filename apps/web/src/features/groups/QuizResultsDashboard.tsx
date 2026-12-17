import { FileJson, FileSpreadsheet } from 'lucide-react';
import { useState } from 'react';
import type { QuizResults } from '@study-planner/shared';
import { getQuizAchievements } from '@study-planner/shared';

interface QuizResultsDashboardProps {
  results: QuizResults;
}

function csvCell(value: string | number | null): string {
  const text = String(value ?? '');
  return /[",\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

function downloadFile(filename: string, content: string, mimeType: string): void {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  anchor.click();
  URL.revokeObjectURL(url);
}

export function QuizResultsDashboard({ results }: QuizResultsDashboardProps) {
  const [notice, setNotice] = useState<string | null>(null);
  const slug = results.title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'quiz-results';

  function exportQuestionsCsv(): void {
    const rows = [
      ['Question', 'Prompt', 'Correct option', 'Answers', 'Correct', 'Incorrect', '% correct', 'Avg response ms', 'Most missed'],
      ...results.questions.map((question) => [
        question.index + 1,
        question.prompt,
        question.options[question.correctOption] ?? '',
        question.answers,
        question.correct,
        question.incorrect,
        `${question.percentCorrect}%`,
        question.averageResponseMs,
        question.mostMissedOption ?? '',
      ]),
    ];
    downloadFile(
      `${slug}-questions.csv`,
      `${rows.map((row) => row.map(csvCell).join(',')).join('\n')}`,
      'text/csv;charset=utf-8',
    );
    setNotice('Questions CSV downloaded.');
  }

  function exportPlayersCsv(): void {
    const rows = [
      ['Player', 'Answers', 'Correct', 'Points', 'Avg response ms'],
      ...results.players.map((player) => [
        player.userName,
        player.answers,
        player.correct,
        player.points,
        player.averageResponseMs,
      ]),
    ];
    downloadFile(
      `${slug}-players.csv`,
      `${rows.map((row) => row.map(csvCell).join(',')).join('\n')}`,
      'text/csv;charset=utf-8',
    );
    setNotice('Players CSV downloaded.');
  }

  function exportJson(): void {
    downloadFile(
      `${slug}-results.json`,
      JSON.stringify(results, null, 2),
      'application/json',
    );
    setNotice('JSON downloaded.');
  }

  return (
    <section className="mt-8 rounded-2xl border border-[var(--color-border)] bg-[var(--color-surface-elevated)] p-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-xl font-semibold text-[var(--color-ink)]">
            Results dashboard
          </h2>
          <p className="mt-1 text-sm text-[var(--color-ink-muted)]">
            {results.summary.questionCount} questions ·{' '}
            {results.summary.participantCount} players · {results.summary.totalPoints}{' '}
            total points
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={exportQuestionsCsv}
            className="inline-flex items-center gap-2 rounded-lg border border-[var(--color-border)] px-3 py-2 text-sm font-semibold text-[var(--color-ink)] hover:bg-[var(--color-surface)] cursor-pointer"
          >
            <FileSpreadsheet className="h-4 w-4" aria-hidden="true" />
            Questions CSV
          </button>
          <button
            type="button"
            onClick={exportPlayersCsv}
            className="inline-flex items-center gap-2 rounded-lg border border-[var(--color-border)] px-3 py-2 text-sm font-semibold text-[var(--color-ink)] hover:bg-[var(--color-surface)] cursor-pointer"
          >
            <FileSpreadsheet className="h-4 w-4" aria-hidden="true" />
            Players CSV
          </button>
          <button
            type="button"
            onClick={exportJson}
            className="inline-flex items-center gap-2 rounded-lg border border-[var(--color-border)] px-3 py-2 text-sm font-semibold text-[var(--color-ink)] hover:bg-[var(--color-surface)] cursor-pointer"
          >
            <FileJson className="h-4 w-4" aria-hidden="true" />
            JSON
          </button>
        </div>
      </div>

      {notice ? (
        <p role="status" className="mt-3 text-sm text-[var(--color-ink-muted)]">
          {notice}
        </p>
      ) : null}

      <div className="mt-6 overflow-x-auto">
        <table className="w-full min-w-[760px] border-collapse text-sm">
          <caption>
            Per-question results, including option distribution and most-missed
            answer
          </caption>
          <thead>
            <tr className="border-b border-[var(--color-border)] text-left">
              <th className="py-2 pr-3">#</th>
              <th className="py-2 pr-3">Prompt</th>
              <th className="py-2 pr-3">Answers</th>
              <th className="py-2 pr-3">Correct</th>
              <th className="py-2 pr-3">% correct</th>
              <th className="py-2 pr-3">Avg ms</th>
              <th className="py-2 pr-3">Option counts</th>
              <th className="py-2">Most missed</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[var(--color-border)]">
            {results.questions.map((question) => (
              <tr key={question.id}>
                <td className="py-3 pr-3 text-[var(--color-ink-muted)]">
                  {question.index + 1}
                </td>
                <td className="max-w-[280px] py-3 pr-3 font-medium text-[var(--color-ink)]">
                  {question.prompt}
                </td>
                <td className="py-3 pr-3">{question.answers}</td>
                <td className="py-3 pr-3">{question.correct}</td>
                <td className="py-3 pr-3">{question.percentCorrect}%</td>
                <td className="py-3 pr-3">{question.averageResponseMs}</td>
                <td className="py-3 pr-3 text-xs text-[var(--color-ink-muted)]">
                  {question.options.map((_, index) => (
                    <span key={`${question.id}-${index}`} className="mr-2">
                      {String.fromCharCode(65 + index)} {question.optionCounts[index] ?? 0}
                    </span>
                  ))}
                </td>
                <td className="py-3">
                  {question.mostMissedOption ?? '—'}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {results.teams.length > 0 ? (
        <div className="mt-8 overflow-x-auto">
          <table className="w-full min-w-[640px] border-collapse text-sm">
            <caption>Team results</caption>
            <thead>
              <tr className="border-b border-[var(--color-border)] text-left">
                <th className="py-2 pr-3">Team</th>
                <th className="py-2 pr-3">Members</th>
                <th className="py-2 pr-3">Score</th>
                <th className="py-2 pr-3">Correct</th>
                <th className="py-2">Answered</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--color-border)]">
              {results.teams.map((team) => (
                <tr key={team.id}>
                  <td className="py-3 pr-3 font-medium text-[var(--color-ink)]">
                    {team.name}
                  </td>
                  <td className="py-3 pr-3 text-[var(--color-ink-muted)]">
                    {team.memberNames.join(' · ')}
                  </td>
                  <td className="py-3 pr-3">{team.score}</td>
                  <td className="py-3 pr-3">{team.correctCount}</td>
                  <td className="py-3">{team.answeredCount}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : null}

      <div className="mt-8 overflow-x-auto">
        <table className="w-full min-w-[560px] border-collapse text-sm">
          <caption>Per-player results</caption>
          <thead>
            <tr className="border-b border-[var(--color-border)] text-left">
              <th className="py-2 pr-3">Player</th>
              <th className="py-2 pr-3">Answers</th>
              <th className="py-2 pr-3">Correct</th>
              <th className="py-2 pr-3">Points</th>
              <th className="py-2">Avg ms</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[var(--color-border)]">
            {results.players.map((player, index) => {
              const achievements = getQuizAchievements({
                correctCount: player.correct,
                totalQuestions: results.summary.questionCount,
                answeredCount: player.answers,
                rank: index + 1,
                participantCount: results.summary.participantCount,
              });
              return (
                <tr key={player.userId}>
                  <td className="py-3 pr-3 font-medium text-[var(--color-ink)]">
                    {player.userName}
                    {achievements.length > 0 ? (
                      <span className="mt-1 flex flex-wrap gap-1">
                        {achievements.map((achievement) => (
                          <span
                            key={achievement.id}
                            className="rounded-full bg-[var(--color-accent-soft)] px-2 py-0.5 text-[10px] font-semibold text-[var(--color-accent)]"
                            title={achievement.description}
                          >
                            {achievement.label}
                          </span>
                        ))}
                      </span>
                    ) : null}
                  </td>
                <td className="py-3 pr-3">{player.answers}</td>
                <td className="py-3 pr-3">{player.correct}</td>
                <td className="py-3 pr-3">{player.points}</td>
                <td className="py-3">{player.averageResponseMs}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </section>
  );
}