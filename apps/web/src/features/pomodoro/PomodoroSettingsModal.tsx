import { useState } from 'react';
import { Modal } from '@/components/Modal';
import type { PomodoroSettings } from './pomodoroSettings';

interface PomodoroSettingsModalProps {
  settings: PomodoroSettings;
  onClose: () => void;
  onSave: (settings: PomodoroSettings) => void;
}

const LIMITS = {
  focusMinutes: [1, 180] as const,
  shortBreakMinutes: [1, 60] as const,
  longBreakMinutes: [1, 60] as const,
  rounds: [1, 8] as const,
};

function isValid(settings: PomodoroSettings): boolean {
  return (
    settings.focusMinutes >= LIMITS.focusMinutes[0] &&
    settings.focusMinutes <= LIMITS.focusMinutes[1] &&
    settings.shortBreakMinutes >= LIMITS.shortBreakMinutes[0] &&
    settings.shortBreakMinutes <= LIMITS.shortBreakMinutes[1] &&
    settings.longBreakMinutes >= LIMITS.longBreakMinutes[0] &&
    settings.longBreakMinutes <= LIMITS.longBreakMinutes[1] &&
    settings.rounds >= LIMITS.rounds[0] &&
    settings.rounds <= LIMITS.rounds[1] &&
    Number.isFinite(settings.focusMinutes) &&
    Number.isFinite(settings.shortBreakMinutes) &&
    Number.isFinite(settings.longBreakMinutes) &&
    Number.isFinite(settings.rounds)
  );
}

function normalizeDraft(settings: PomodoroSettings): PomodoroSettings {
  const clamp = (value: number, min: number, max: number) =>
    Math.min(max, Math.max(min, Math.round(value)));

  return {
    focusMinutes: clamp(settings.focusMinutes, ...LIMITS.focusMinutes),
    shortBreakMinutes: clamp(settings.shortBreakMinutes, ...LIMITS.shortBreakMinutes),
    longBreakMinutes: clamp(settings.longBreakMinutes, ...LIMITS.longBreakMinutes),
    rounds: clamp(settings.rounds, ...LIMITS.rounds),
  };
}

function NumberField({
  label,
  value,
  min,
  max,
  onChange,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  onChange: (value: number) => void;
}) {
  return (
    <label className="flex flex-col justify-between gap-1.5">
      <span className="text-xs font-medium leading-snug text-[var(--color-ink-muted)]">
        {label}
      </span>
      <input
        type="number"
        min={min}
        max={max}
        value={Number.isFinite(value) ? value : ''}
        onChange={(event) => onChange(event.target.valueAsNumber)}
        className="min-h-[44px] w-full rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)] px-3 py-2 text-sm text-[var(--color-ink)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-accent)]"
      />
    </label>
  );
}

export function PomodoroSettingsModal({
  settings,
  onClose,
  onSave,
}: PomodoroSettingsModalProps) {
  const [draft, setDraft] = useState(settings);

  return (
    <Modal
      title="Timer settings"
      subtitle="Changes apply immediately when idle, or on your next session if a timer is active."
      titleId="pomodoro-settings-title"
      onClose={onClose}
    >
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <NumberField
          label="Focus (minutes)"
          value={draft.focusMinutes}
          min={LIMITS.focusMinutes[0]}
          max={LIMITS.focusMinutes[1]}
          onChange={(value) => setDraft((current) => ({ ...current, focusMinutes: value }))}
        />
        <NumberField
          label="Short break (minutes)"
          value={draft.shortBreakMinutes}
          min={LIMITS.shortBreakMinutes[0]}
          max={LIMITS.shortBreakMinutes[1]}
          onChange={(value) =>
            setDraft((current) => ({ ...current, shortBreakMinutes: value }))
          }
        />
        <NumberField
          label="Long break (minutes)"
          value={draft.longBreakMinutes}
          min={LIMITS.longBreakMinutes[0]}
          max={LIMITS.longBreakMinutes[1]}
          onChange={(value) => setDraft((current) => ({ ...current, longBreakMinutes: value }))}
        />
        <NumberField
          label="Rounds before long break"
          value={draft.rounds}
          min={LIMITS.rounds[0]}
          max={LIMITS.rounds[1]}
          onChange={(value) => setDraft((current) => ({ ...current, rounds: value }))}
        />
      </div>

      <p className="text-xs text-[var(--color-ink-muted)]">
        A long break follows every {draft.rounds} completed focus sessions. Settings are saved in
        this browser.
      </p>

      <div className="flex justify-end gap-2 pt-1">
        <button
          type="button"
          onClick={onClose}
          className="min-h-[44px] rounded-lg border border-[var(--color-border)] px-4 py-2 text-sm font-medium text-[var(--color-ink)] hover:bg-[var(--color-surface-subtle)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-accent)] cursor-pointer"
        >
          Cancel
        </button>
        <button
          type="button"
          onClick={() => {
            if (isValid(draft)) onSave(normalizeDraft(draft));
          }}
          disabled={!isValid(draft)}
          className="min-h-[44px] rounded-lg bg-[var(--color-accent)] px-4 py-2 text-sm font-semibold text-white hover:bg-[var(--color-accent-hover)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-accent)] cursor-pointer disabled:cursor-not-allowed disabled:opacity-50"
        >
          Save settings
        </button>
      </div>
    </Modal>
  );
}
