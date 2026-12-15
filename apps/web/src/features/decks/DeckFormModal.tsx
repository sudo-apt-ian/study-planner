import type { DeckWithCounts } from '@study-planner/shared';
import { X } from 'lucide-react';
import { useState, type FormEvent } from 'react';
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
      setError('Deck name is required');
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
      setError(err instanceof ApiClientError ? err.message : 'Failed to save deck');
    } finally {
      setSaving(false);
    }
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="deck-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4"
    >
      <div className="w-full max-w-md rounded-2xl border border-[var(--color-border)] bg-[var(--color-surface-elevated)] p-6 shadow-xl space-y-5">
        <div className="flex items-center justify-between">
          <h2 id="deck-modal-title" className="text-lg font-semibold text-[var(--color-ink)]">
            {initial ? 'Edit deck' : 'New deck'}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="rounded-lg p-1.5 text-[var(--color-ink-muted)] hover:bg-[var(--color-surface-subtle)] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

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
              placeholder="e.g., System Design, Algorithms, Spanish"
              className="w-full rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)] px-3.5 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-[var(--color-accent)]"
            />
          </div>

          <div className="space-y-1.5">
            <label htmlFor="deck-desc" className="block text-sm font-medium text-[var(--color-ink)]">
              Description <span className="text-[var(--color-ink-muted)] font-normal">(optional)</span>
            </label>
            <textarea
              id="deck-desc"
              rows={2}
              maxLength={500}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="What does this deck cover?"
              className="w-full rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)] px-3.5 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-[var(--color-accent)]"
            />
          </div>

          <div className="space-y-2">
            <span className="block text-sm font-medium text-[var(--color-ink)]">Color</span>
            <div className="flex items-center gap-2.5">
              {SWATCHES.map((hex) => (
                <button
                  key={hex}
                  type="button"
                  aria-label={`Select color ${hex}`}
                  aria-pressed={color === hex}
                  onClick={() => setColor(hex)}
                  className={`w-7 h-7 rounded-full transition-transform cursor-pointer ${
                    color === hex ? 'ring-2 ring-offset-2 ring-[var(--color-ink)] scale-110' : ''
                  }`}
                  style={{ backgroundColor: hex }}
                />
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
              className="rounded-lg border border-[var(--color-border)] px-4 py-2 text-sm font-medium text-[var(--color-ink-muted)] hover:bg-[var(--color-surface-subtle)] cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="rounded-lg bg-[var(--color-accent)] px-4 py-2 text-sm font-semibold text-white hover:bg-[var(--color-accent-hover)] disabled:opacity-60 cursor-pointer"
            >
              {saving ? 'Saving...' : initial ? 'Save changes' : 'Create deck'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
