import type { DeckWithCounts } from '@study-planner/shared';
import { useState, type FormEvent } from 'react';
import { Modal } from '@/components/Modal';
import { ApiClientError } from '@/lib/api';

const SWATCHES = ['#1B6B52', '#2563EB', '#C97A1A', '#B9382C', '#6D4C9F', '#0E7490'];

interface DeckFormModalProps {
  initial?: DeckWithCounts | null;
  onClose: () => void;
  onSubmit: (data: { name: string; description: string | null; color: string }) => Promise<unknown>;
}

export function DeckFormModal({ initial, onClose, onSubmit }: DeckFormModalProps) {
  const [name, setName] = useState(initial?.name ?? '');
  const [description, setDescription] = useState(initial?.description ?? '');
  const [color, setColor] = useState(initial?.color ?? SWATCHES[0]!);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (!name.trim()) {
      setError('Deck name is required.');
      return;
    }
    setSaving(true);
    setError(null);
    try {
      await onSubmit({
        name: name.trim(),
        description: description.trim() ? description.trim() : null,
        color,
      });
      onClose();
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Failed to save deck.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <Modal
      title={initial ? 'Edit deck' : 'New deck'}
      titleId="deck-modal-title"
      onClose={onClose}
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="space-y-1.5">
          <label htmlFor="deck-name" className="block text-sm font-medium text-[var(--color-ink)]">
            Name
          </label>
          <input
            id="deck-name"
            type="text"
            required
            maxLength={120}
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="e.g., System Design, Algorithms, History"
            className="min-h-[44px] w-full rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)] px-3.5 py-2 text-sm text-[var(--color-ink)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-accent)]"
          />
        </div>

        <div className="space-y-1.5">
          <label htmlFor="deck-desc" className="block text-sm font-medium text-[var(--color-ink)]">
            Description{' '}
            <span className="font-normal text-[var(--color-ink-muted)]">(optional)</span>
          </label>
          <textarea
            id="deck-desc"
            rows={2}
            maxLength={500}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="What does this deck cover?"
            className="w-full rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)] px-3.5 py-2.5 text-sm text-[var(--color-ink)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-accent)]"
          />
        </div>

        <div className="space-y-2">
          <span className="block text-sm font-medium text-[var(--color-ink)]">Color</span>
          <div className="flex flex-wrap items-center gap-2">
            {SWATCHES.map((hex) => (
              <button
                key={hex}
                type="button"
                aria-label={`Select color ${hex}`}
                aria-pressed={color === hex}
                onClick={() => setColor(hex)}
                className="flex h-10 w-10 items-center justify-center rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-accent)] cursor-pointer"
              >
                <span
                  className={`h-7 w-7 rounded-full transition-transform ${
                    color === hex ? 'ring-2 ring-offset-2 ring-[var(--color-ink)] scale-110' : ''
                  }`}
                  style={{ backgroundColor: hex }}
                />
              </button>
            ))}
          </div>
        </div>

        {error && (
          <p role="alert" className="text-sm text-[var(--color-danger)]">
            {error}
          </p>
        )}

        <div className="flex justify-end gap-2 pt-2">
          <button
            type="button"
            onClick={onClose}
            className="min-h-[44px] rounded-lg border border-[var(--color-border)] px-4 py-2 text-sm font-medium text-[var(--color-ink-muted)] hover:bg-[var(--color-surface-subtle)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-accent)] cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={saving}
            className="min-h-[44px] rounded-lg bg-[var(--color-accent)] px-4 py-2 text-sm font-semibold text-white hover:bg-[var(--color-accent-hover)] disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-accent)] cursor-pointer"
          >
            {saving ? 'Saving...' : initial ? 'Save changes' : 'Create deck'}
          </button>
        </div>
      </form>
    </Modal>
  );
}
