import { Modal } from './Modal';

interface ShortcutsModalProps {
  onClose: () => void;
}

const SHORTCUTS = [
  { keys: 'Ctrl + K', action: 'Open Command Palette (jump to any deck or action)' },
  { keys: '?', action: 'Open this Shortcuts & SM-2 Guide' },
  { keys: 'Space', action: 'Flip flashcard during Review' },
  { keys: '1 · 2 · 3 · 4', action: 'Rate recall: Again / Hard / Good / Easy' },
  { keys: 'Z', action: 'Undo the last flashcard rating' },
  { keys: 'E', action: 'Quick-edit the current flashcard mid-review' },
  { keys: 'Ctrl + Enter', action: 'Save flashcard in the Add/Edit Card modal' },
];

export function ShortcutsModal({ onClose }: ShortcutsModalProps) {
  return (
    <Modal
      title="Shortcuts & How Kwaderno Works"
      subtitle="Master spaced repetition faster with keyboard controls and rich cards."
      titleId="shortcuts-modal-title"
      maxWidthClass="max-w-lg"
      onClose={onClose}
    >
      <div className="space-y-5">
        <section className="space-y-2">
          <h3 className="text-xs font-semibold uppercase tracking-wider text-[var(--color-ink-muted)]">
            Keyboard shortcuts
          </h3>
          <ul className="divide-y divide-[var(--color-border)] rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)] px-3.5">
            {SHORTCUTS.map((item) => (
              <li key={item.keys} className="flex items-center justify-between gap-3 py-2.5 text-xs">
                <span className="text-[var(--color-ink)]">{item.action}</span>
                <kbd className="shrink-0 rounded-md border border-[var(--color-border)] bg-[var(--color-surface-elevated)] px-2 py-0.5 font-mono text-[11px] font-semibold text-[var(--color-ink)]">
                  {item.keys}
                </kbd>
              </li>
            ))}
          </ul>
        </section>

        <section className="space-y-2">
          <h3 className="text-xs font-semibold uppercase tracking-wider text-[var(--color-ink-muted)]">
            How spaced repetition (SM-2) schedules cards
          </h3>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-xs">
            <div className="rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)] p-3 space-y-1">
              <p className="font-semibold text-[var(--color-danger)]">1. Again</p>
              <p className="text-[var(--color-ink-muted)]">
                Resets the interval to 1 day so you see tough cards again tomorrow.
              </p>
            </div>
            <div className="rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)] p-3 space-y-1">
              <p className="font-semibold text-[var(--color-accent)]">3. Good</p>
              <p className="text-[var(--color-ink-muted)]">
                Expands intervals steadily (1d → 6d → 15d…) right before you forget.
              </p>
            </div>
            <div className="rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)] p-3 space-y-1">
              <p className="font-semibold text-[var(--color-info)]">4. Easy</p>
              <p className="text-[var(--color-ink-muted)]">
                Adds a bonus multiplier so mastered facts stay out of your way.
              </p>
            </div>
          </div>
        </section>

        <section className="rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)] p-3 text-xs text-[var(--color-ink-muted)] space-y-1">
          <p className="font-semibold text-[var(--color-ink)]">Rich flashcard formatting</p>
          <p>
            Use <code>**bold**</code>, <code>*italic*</code>, <code>`inline code`</code>, fenced{' '}
            <code>```</code> code blocks, bullet lists, or{' '}
            <code>{'{{cloze blanks}}'}</code> for fill-in-the-blank recall.
          </p>
        </section>
      </div>
    </Modal>
  );
}
