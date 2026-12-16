import type { Card } from '@study-planner/shared';
import { useRef, useState, type FormEvent, type KeyboardEvent } from 'react';
import { Modal } from '@/components/Modal';
import { ApiClientError } from '@/lib/api';

interface CardFormModalProps {
  deckId: string;
  initial?: Card | null;
  onClose: () => void;
  onSubmit: (data: {
    deckId: string;
    front: string;
    back: string;
    tags: string[];
  }) => Promise<unknown>;
}

export function CardFormModal({ deckId, initial, onClose, onSubmit }: CardFormModalProps) {
  const [front, setFront] = useState(initial?.front ?? '');
  const [back, setBack] = useState(initial?.back ?? '');
  const [tagsText, setTagsText] = useState(initial?.tags.join(', ') ?? '');
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const frontInputRef = useRef<HTMLTextAreaElement>(null);

  const parsedTags = [
    ...new Set(
      tagsText
        .split(',')
        .map((t) => t.trim().toLowerCase())
        .filter(Boolean),
    ),
  ];

  async function saveCard(keepOpen: boolean) {
    if (!front.trim() || !back.trim()) {
      setError('Both front and back are required.');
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
      if (keepOpen && !initial) {
        setFront('');
        setBack('');
        frontInputRef.current?.focus();
      } else {
        onClose();
      }
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Failed to save card.');
    } finally {
      setSaving(false);
    }
  }

  function handleSubmit(e: FormEvent) {
    e.preventDefault();
    void saveCard(false);
  }

  function handleKeyDown(e: KeyboardEvent<HTMLFormElement>) {
    if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') {
      e.preventDefault();
      void saveCard(false);
    }
  }

  return (
    <Modal
      title={initial ? 'Edit flashcard' : 'New flashcard'}
      subtitle="Tip: Press Ctrl+Enter (Cmd+Enter) to save quickly."
      titleId="card-modal-title"
      maxWidthClass="max-w-lg"
      onClose={onClose}
    >
      <form onSubmit={handleSubmit} onKeyDown={handleKeyDown} className="space-y-4">
        <div className="space-y-1.5">
          <label htmlFor="card-front" className="block text-sm font-medium text-[var(--color-ink)]">
            Front (Prompt / Question)
          </label>
          <textarea
            ref={frontInputRef}
            id="card-front"
            required
            rows={3}
            value={front}
            onChange={(e) => setFront(e.target.value)}
            placeholder="What is the time complexity of binary search?"
            className="w-full rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)] px-3.5 py-2.5 text-sm text-[var(--color-ink)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-accent)]"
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
            className="w-full rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)] px-3.5 py-2.5 text-sm text-[var(--color-ink)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-accent)]"
          />
        </div>

        <div className="space-y-1.5">
          <label htmlFor="card-tags" className="block text-sm font-medium text-[var(--color-ink)]">
            Tags{' '}
            <span className="font-normal text-[var(--color-ink-muted)]">(comma-separated)</span>
          </label>
          <input
            id="card-tags"
            type="text"
            value={tagsText}
            onChange={(e) => setTagsText(e.target.value)}
            placeholder="algorithms, big-o, interview"
            className="min-h-[44px] w-full rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)] px-3.5 py-2 text-sm text-[var(--color-ink)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-accent)]"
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

        <div className="flex flex-wrap justify-end gap-2 pt-2">
          <button
            type="button"
            onClick={onClose}
            className="min-h-[44px] rounded-lg border border-[var(--color-border)] px-4 py-2 text-sm font-medium text-[var(--color-ink-muted)] hover:bg-[var(--color-surface-subtle)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-accent)] cursor-pointer"
          >
            Cancel
          </button>
          {!initial && (
            <button
              type="button"
              disabled={saving}
              onClick={() => void saveCard(true)}
              className="min-h-[44px] rounded-lg border border-[var(--color-accent)]/30 bg-[var(--color-accent-soft)] px-4 py-2 text-sm font-semibold text-[var(--color-accent)] hover:bg-[var(--color-accent)] hover:text-white disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-accent)] cursor-pointer"
            >
              Save &amp; add another
            </button>
          )}
          <button
            type="submit"
            disabled={saving}
            className="min-h-[44px] rounded-lg bg-[var(--color-accent)] px-4 py-2 text-sm font-semibold text-white hover:bg-[var(--color-accent-hover)] disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-accent)] cursor-pointer"
          >
            {saving ? 'Saving...' : initial ? 'Save changes' : 'Add card'}
          </button>
        </div>
      </form>
    </Modal>
  );
}
