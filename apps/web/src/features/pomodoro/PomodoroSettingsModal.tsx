import { X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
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
    <label className="block">
      <span className="text-xs font-medium text-[var(--color-ink-muted)]">{label}</span>
      <input
        type="number"
        min={min}
        max={max}
        value={Number.isFinite(value) ? value : ''}
        onChange={(event) => onChange(event.target.valueAsNumber)}
        className="mt-1 w-full rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)] px-3 py-2 text-sm text-[var(--color-ink)] focus:outline-none focus:ring-2 focus:ring-[var(--color-accent)]"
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
  const dialogRef = useRef<HTMLDivElement>(null);
  const closeButtonRef = useRef<HTMLButtonElement>(null);
  const onCloseRef = useRef(onClose);

  useEffect(() => {
    onCloseRef.current = onClose;
  }, [onClose]);

  useEffect(() => {
    closeButtonRef.current?.focus();

    function onKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        onCloseRef.current();
        return;
      }

      if (event.key !== 'Tab' || !dialogRef.current) return;

      const focusable = Array.from(
        dialogRef.current.querySelectorAll<HTMLElement>(
          'button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])',
        ),
      ).filter((element) => element.offsetParent !== null);

      if (focusable.length === 0) return;

      const first = focusable[0]!;
      const last = focusable[focusable.length - 1]!;

      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    }

    document.addEventListener('keydown', onKeyDown);

    return () => {
      document.removeEventListener('keydown', onKeyDown);
      document.getElementById('pomodoro-settings-open')?.focus();
    };
  }, []);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="pomodoro-settings-title"
        ref={dialogRef}
        className="w-full max-w-md space-y-4 rounded-2xl border border-[var(--color-border)] bg-[var(--color-surface-elevated)] p-6 shadow-xl"
      >
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2 id="pomodoro-settings-title" className="text-xl font-semibold tracking-tight text-[var(--color-ink)]">
              Timer settings
            </h2>
            <p className="mt-1 text-sm text-[var(--color-ink-muted)]">
              Changes apply to the next timer session.
            </p>
          </div>
          <button
            type="button"
            ref={closeButtonRef}
            onClick={onClose}
            aria-label="Close settings"
            className="rounded-lg p-1.5 text-[var(--color-ink-muted)] hover:bg-[var(--color-surface-subtle)] cursor-pointer"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        <div className="grid grid-cols-2 gap-3">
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
          A long break follows every {draft.rounds} completed focus sessions. Settings are saved
          in this browser.
        </p>

        <div className="flex justify-end gap-2 pt-2">
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-[var(--color-border)] px-3.5 py-2 text-sm font-medium text-[var(--color-ink)] hover:bg-[var(--color-surface-subtle)] cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={() => {
              if (isValid(draft)) onSave(normalizeDraft(draft));
            }}
            disabled={!isValid(draft)}
            className="rounded-lg bg-[var(--color-accent)] px-4 py-2 text-sm font-semibold text-white hover:bg-[var(--color-accent-hover)] cursor-pointer disabled:cursor-not-allowed disabled:opacity-50"
          >
            Save settings
          </button>
        </div>
      </div>
    </div>
  );
}