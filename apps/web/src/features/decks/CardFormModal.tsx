import type { Card } from '@study-planner/shared';
import { X } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { ApiClientError } from '@/lib/api';

interface CardFormModalProps {
  deckId: string;
  initial?: Card | null;
  onClose: () => void;
  onSubmit: (data: { deckId: string; front: string; back: string; tags: string[] }) => Promise<unknown>;
}

export function CardFormModal({ deckId, initial, onClose, onSubmit }: CardFormModalProps) {
  const [front, setFront] = useState(initial?.front ?? '');
  const [back, setBack] = useState(initial?.back ?? '');
  const [tagsText, setTagsText] = useState(initial?.tags.join(', ') ?? '');
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const parsedTags = [
    ...new Set(
      tagsText
        .split(',')
        .map((t) => t.trim().toLowerCase())
        .filter(Boolean),
    ),
  ];

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (!front.trim() || !back.trim()) {
      setError('Both front and back are required');
      return;
    }
    setSaving(true);
    setError(null);
    try {
      await onSubmit({
        deckId,
        front: front.trim(),
        back: back.trim(),
        tags: parsedTags,
      });
      onClose();
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Failed to save card');
    } finally {
      setSaving(false);
    }
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="card-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4"
    >
      <div className="w-full max-w-lg rounded-2xl border border-[var(--color-border)] bg-[var(--color-surface-elevated)] p-6 shadow-xl space-y-5">
        <div className="flex items-center justify-between">
          <h2 id="card-modal-title" className="text-lg font-semibold text-[var(--color-ink)]">
            {initial ? 'Edit flashcard' : 'New flashcard'}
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
            <label htmlFor="card-front" className="block text-sm font-medium text-[var(--color-ink)]">
              Front (Prompt / Question)
            </label>
            <textarea
              id="card-front"
              required
              rows={3}
              value={front}
              onChange={(e) => setFront(e.target.value)}
              placeholder="What is the time complexity of binary search?"
              className="w-full rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)] px-3.5 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-[var(--color-accent)]"
            />
          </div>

          <div className="space-y-1.5">
            <label htmlFor="card-back" className="block text-sm font-medium text-[var(--color-ink)]">
              Back (Answer)
            </label>
            <textarea
              id="card-back"
              required
              rows={3}
              value={back}
              onChange={(e) => setBack(e.target.value)}
              placeholder="O(log n) — halves the search space each iteration."
              className="w-full rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)] px-3.5 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-[var(--color-accent)]"
            />
          </div>

          <div className="space-y-1.5">
            <label htmlFor="card-tags" className="block text-sm font-medium text-[var(--color-ink)]">
              Tags <span className="text-[var(--color-ink-muted)] font-normal">(comma-separated)</span>
            </label>
            <input
              id="card-tags"
              type="text"
              value={tagsText}
              onChange={(e) => setTagsText(e.target.value)}
              placeholder="algorithms, big-o, interview"
              className="w-full rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)] px-3.5 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-[var(--color-accent)]"
            />
            {parsedTags.length > 0 && (
              <div className="flex flex-wrap gap-1.5 pt-1">
                {parsedTags.map((tag) => (
                  <span
                    key={tag}
                    className="rounded-md bg-[var(--color-surface-subtle)] px-2 py-0.5 text-xs text-[var(--color-ink-muted)]"
                  >
                    #{tag}
                  </span>
                ))}
              </div>
            )}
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
              {saving ? 'Saving...' : initial ? 'Save changes' : 'Add card'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
