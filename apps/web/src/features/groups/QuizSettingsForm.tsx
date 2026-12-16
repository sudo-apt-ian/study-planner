import type { QuizSettings } from '@study-planner/shared';

interface QuizSettingsFormProps {
  settings: QuizSettings;
  onChange: (settings: QuizSettings) => void;
}

const TIMER_OPTIONS = [
  { value: '', label: 'No timer' },
  { value: '30', label: '30 seconds' },
  { value: '60', label: '60 seconds' },
  { value: '90', label: '90 seconds' },
  { value: '120', label: '2 minutes' },
  { value: '180', label: '3 minutes' },
  { value: '300', label: '5 minutes' },
];

export function QuizSettingsForm({
  settings,
  onChange,
}: QuizSettingsFormProps) {
  return (
    <fieldset className="mt-4 rounded-xl border border-[var(--color-border)] p-4">
      <legend className="px-1 text-sm font-semibold text-[var(--color-ink)]">
        Quiz settings
      </legend>

      <label className="mt-3 block">
        <span className="mb-1 block text-sm font-medium text-[var(--color-ink)]">
          Per-question timer
        </span>
        <select
          value={settings.timerSeconds ?? ''}
          onChange={(event) =>
            onChange({
              ...settings,
              timerSeconds: event.target.value
                ? Number(event.target.value)
                : null,
            })
          }
          className="w-full rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)] px-3 py-2.5 text-sm text-[var(--color-ink)] outline-none focus:border-[var(--color-accent)]"
        >
          {TIMER_OPTIONS.map((option) => (
            <option key={option.value || 'off'} value={option.value}>
              {option.label}
            </option>
          ))}
        </select>
      </label>

      <label className="mt-3 block">
        <span className="mb-1 block text-sm font-medium text-[var(--color-ink)]">
          Reveal delay
        </span>
        <select
          value={settings.revealDelaySeconds ?? ''}
          onChange={(event) =>
            onChange({
              ...settings,
              revealDelaySeconds: event.target.value
                ? Number(event.target.value)
                : null,
            })
          }
          className="w-full rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)] px-3 py-2.5 text-sm text-[var(--color-ink)] outline-none focus:border-[var(--color-accent)]"
        >
          <option value="">No delay</option>
          <option value="3">3 seconds</option>
          <option value="5">5 seconds</option>
          <option value="10">10 seconds</option>
          <option value="20">20 seconds</option>
          <option value="30">30 seconds</option>
        </select>
      </label>

      <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-3">
        <label className="flex items-center gap-2 text-sm text-[var(--color-ink)]">
          <input
            type="checkbox"
            checked={settings.shuffleQuestions}
            onChange={(event) =>
              onChange({ ...settings, shuffleQuestions: event.target.checked })
            }
            className="h-4 w-4 accent-[var(--color-accent)]"
          />
          Shuffle questions
        </label>
        <label className="flex items-center gap-2 text-sm text-[var(--color-ink)]">
          <input
            type="checkbox"
            checked={settings.shuffleOptions}
            onChange={(event) =>
              onChange({ ...settings, shuffleOptions: event.target.checked })
            }
            className="h-4 w-4 accent-[var(--color-accent)]"
          />
          Shuffle options
        </label>
        <label className="flex items-center gap-2 text-sm text-[var(--color-ink)]">
          <input
            type="checkbox"
            checked={settings.hideLeaderboard}
            onChange={(event) =>
              onChange({ ...settings, hideLeaderboard: event.target.checked })
            }
            className="h-4 w-4 accent-[var(--color-accent)]"
          />
          Hide leaderboard until end
        </label>
        <label className="flex items-center gap-2 text-sm text-[var(--color-ink)]">
          <input
            type="checkbox"
            checked={settings.teamsEnabled}
            onChange={(event) =>
              onChange({ ...settings, teamsEnabled: event.target.checked })
            }
            className="h-4 w-4 accent-[var(--color-accent)]"
          />
          Team mode
        </label>
        <label className="block text-sm font-medium text-[var(--color-ink)]">
          Team size
          <select
            value={settings.teamSize}
            disabled={!settings.teamsEnabled}
            onChange={(event) =>
              onChange({ ...settings, teamSize: Number(event.target.value) })
            }
            className="mt-1 w-full rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)] px-2.5 py-2 text-sm text-[var(--color-ink)] outline-none focus:border-[var(--color-accent)] disabled:cursor-not-allowed disabled:opacity-60"
          >
            {[2, 3, 4].map((size) => (
              <option key={size} value={size}>
                {size} per team
              </option>
            ))}
          </select>
        </label>
      </div>
    </fieldset>
  );
}