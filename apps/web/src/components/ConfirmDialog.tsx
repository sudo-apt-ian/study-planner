import { Modal } from './Modal';

interface ConfirmDialogProps {
  title: string;
  description: string;
  confirmLabel?: string;
  cancelLabel?: string;
  tone?: 'danger' | 'primary';
  pending?: boolean;
  onCancel: () => void;
  onConfirm: () => void;
}

export function ConfirmDialog({
  title,
  description,
  confirmLabel = 'Confirm',
  cancelLabel = 'Cancel',
  tone = 'danger',
  pending = false,
  onCancel,
  onConfirm,
}: ConfirmDialogProps) {
  return (
    <Modal title={title} titleId="confirm-dialog-title" maxWidthClass="max-w-sm" onClose={onCancel}>
      <p className="text-sm leading-relaxed text-[var(--color-ink-muted)]">{description}</p>
      <div className="flex justify-end gap-2 pt-1">
        <button
          type="button"
          onClick={onCancel}
          className="min-h-[44px] rounded-lg border border-[var(--color-border)] px-4 py-2 text-sm font-medium text-[var(--color-ink)] hover:bg-[var(--color-surface-subtle)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-accent)] cursor-pointer"
        >
          {cancelLabel}
        </button>
        <button
          type="button"
          disabled={pending}
          onClick={onConfirm}
          className={`min-h-[44px] rounded-lg px-4 py-2 text-sm font-semibold text-white disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 cursor-pointer ${
            tone === 'danger'
              ? 'bg-[var(--color-danger)] hover:opacity-90 focus-visible:ring-[var(--color-danger)]'
              : 'bg-[var(--color-accent)] hover:bg-[var(--color-accent-hover)] focus-visible:ring-[var(--color-accent)]'
          }`}
        >
          {pending ? 'Working...' : confirmLabel}
        </button>
      </div>
    </Modal>
  );
}
