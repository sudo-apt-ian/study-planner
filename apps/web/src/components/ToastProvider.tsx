import { CheckCircle2, Info, X, XCircle } from 'lucide-react';
import { createContext, useCallback, useContext, useState, type ReactNode } from 'react';

export type ToastTone = 'success' | 'error' | 'info';

export interface ToastInput {
  message: string;
  tone?: ToastTone;
  action?: {
    label: string;
    onClick: () => void;
  };
  durationMs?: number;
}

interface ToastItem extends ToastInput {
  id: number;
  tone: ToastTone;
}

interface ToastContextValue {
  toast: (input: ToastInput) => void;
  dismiss: (id: number) => void;
}

const ToastContext = createContext<ToastContextValue | null>(null);
let nextToastId = 1;

export function ToastProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<ToastItem[]>([]);

  const dismiss = useCallback((id: number) => {
    setItems((current) => current.filter((item) => item.id !== id));
  }, []);

  const toast = useCallback(
    (input: ToastInput) => {
      const id = nextToastId++;
      const tone: ToastTone = input.tone ?? 'success';
      const durationMs = input.durationMs ?? (input.action ? 5500 : 3500);

      setItems((current) => [...current.slice(-3), { ...input, id, tone }]);

      window.setTimeout(() => {
        setItems((current) => current.filter((item) => item.id !== id));
      }, durationMs);
    },
    [],
  );

  return (
    <ToastContext.Provider value={{ toast, dismiss }}>
      {children}
      <div
        aria-live="polite"
        aria-atomic="false"
        className="pointer-events-none fixed bottom-20 right-4 left-4 z-50 flex flex-col items-end gap-2 md:bottom-6 md:left-auto md:max-w-sm"
      >
        {items.map((item) => {
          const Icon =
            item.tone === 'error'
              ? XCircle
              : item.tone === 'info'
                ? Info
                : CheckCircle2;
          const toneClasses =
            item.tone === 'error'
              ? 'border-[var(--color-danger-border)] bg-[var(--color-danger-soft)] text-[var(--color-danger)]'
              : item.tone === 'info'
                ? 'border-[var(--color-border)] bg-[var(--color-surface-elevated)] text-[var(--color-ink)]'
                : 'border-[var(--color-accent)]/30 bg-[var(--color-surface-elevated)] text-[var(--color-ink)]';

          return (
            <div
              key={item.id}
              role={item.tone === 'error' ? 'alert' : 'status'}
              className={`pointer-events-auto flex w-full items-center gap-3 rounded-xl border px-4 py-3 text-sm shadow-lg ${toneClasses}`}
            >
              <Icon
                className={`h-4 w-4 shrink-0 ${
                  item.tone === 'success'
                    ? 'text-[var(--color-accent)]'
                    : item.tone === 'error'
                      ? 'text-[var(--color-danger)]'
                      : 'text-[var(--color-ink-muted)]'
                }`}
                aria-hidden="true"
              />
              <span className="flex-1 text-sm font-medium">{item.message}</span>
              {item.action && (
                <button
                  type="button"
                  onClick={() => {
                    item.action?.onClick();
                    dismiss(item.id);
                  }}
                  className="shrink-0 rounded-md px-2 py-1 text-xs font-semibold text-[var(--color-accent)] hover:bg-[var(--color-accent-soft)] cursor-pointer"
                >
                  {item.action.label}
                </button>
              )}
              <button
                type="button"
                onClick={() => dismiss(item.id)}
                aria-label="Dismiss notification"
                className="shrink-0 rounded-md p-1 text-[var(--color-ink-muted)] hover:bg-[var(--color-surface-subtle)] cursor-pointer"
              >
                <X className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            </div>
          );
        })}
      </div>
    </ToastContext.Provider>
  );
}

export function useToast(): ToastContextValue {
  const ctx = useContext(ToastContext);
  if (!ctx) {
    throw new Error('useToast must be used inside <ToastProvider>');
  }
  return ctx;
}
