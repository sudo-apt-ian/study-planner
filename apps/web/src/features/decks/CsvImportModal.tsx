import { Upload, X } from 'lucide-react';
import { useState, type ChangeEvent } from 'react';
import { ApiClientError } from '@/lib/api';
import { parseCardsCsv, type ParsedCsvCard } from '@/lib/csv';

interface CsvImportModalProps {
  deckName: string;
  onClose: () => void;
  onImport: (cards: ParsedCsvCard[]) => Promise<unknown>;
}

export function CsvImportModal({ deckName, onClose, onImport }: CsvImportModalProps) {
  const [csvText, setCsvText] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [importing, setImporting] = useState(false);

  const parsed = csvText.trim() ? parseCardsCsv(csvText) : { cards: [], errors: [] };

  async function handleFileChange(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    const text = await file.text();
    setCsvText(text);
    setError(null);
  }

  async function handleImport() {
    if (parsed.cards.length === 0) {
      setError('No valid cards found to import');
      return;
    }
    setImporting(true);
    setError(null);
    try {
      await onImport(parsed.cards);
      onClose();
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Import failed');
    } finally {
      setImporting(false);
    }
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="csv-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4"
    >
      <div className="w-full max-w-xl rounded-2xl border border-[var(--color-border)] bg-[var(--color-surface-elevated)] p-6 shadow-xl space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <h2 id="csv-modal-title" className="text-lg font-semibold text-[var(--color-ink)]">
              Import CSV into {deckName}
            </h2>
            <p className="text-xs text-[var(--color-ink-muted)]">
              Format: <code>front,back,tags</code> (separate multiple tags with <code>;</code>)
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="rounded-lg p-1.5 text-[var(--color-ink-muted)] hover:bg-[var(--color-surface-subtle)] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <label className="flex items-center justify-center gap-2 rounded-xl border border-dashed border-[var(--color-border)] bg-[var(--color-surface)] p-4 text-sm text-[var(--color-ink-muted)] hover:border-[var(--color-accent)] cursor-pointer">
          <Upload className="w-4 h-4" aria-hidden="true" />
          <span>Choose a .csv file or paste below</span>
          <input type="file" accept=".csv,text/csv" onChange={handleFileChange} className="sr-only" />
        </label>

        <textarea
          rows={5}
          value={csvText}
          onChange={(e) => setCsvText(e.target.value)}
          placeholder={'front,back,tags\n"What is ACID?","Atomicity, Consistency, Isolation, Durability",databases;sql'}
          className="w-full rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)] p-3 font-mono text-xs focus:outline-none focus:ring-2 focus:ring-[var(--color-accent)]"
        />

        {parsed.cards.length > 0 && (
          <div className="rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)] p-3 text-xs space-y-1">
            <p className="font-semibold text-[var(--color-accent)]">
              Ready to import {parsed.cards.length} card{parsed.cards.length === 1 ? '' : 's'}
            </p>
            <ul className="max-h-28 overflow-y-auto space-y-1 text-[var(--color-ink-muted)]">
              {parsed.cards.slice(0, 5).map((c, idx) => (
                <li key={idx} className="truncate">
                  <strong>{c.front}</strong> → {c.back}
                </li>
              ))}
              {parsed.cards.length > 5 && <li>...and {parsed.cards.length - 5} more</li>}
            </ul>
          </div>
        )}

        {parsed.errors.length > 0 && (
          <div className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">
            Skipped {parsed.errors.length} invalid row(s): {parsed.errors[0]}
          </div>
        )}

        {error && (
          <p role="alert" className="text-sm text-[var(--color-danger)]">
            {error}
          </p>
        )}

        <div className="flex justify-end gap-2 pt-1">
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-[var(--color-border)] px-4 py-2 text-sm font-medium text-[var(--color-ink-muted)] hover:bg-[var(--color-surface-subtle)] cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={importing || parsed.cards.length === 0}
            onClick={handleImport}
            className="rounded-lg bg-[var(--color-accent)] px-4 py-2 text-sm font-semibold text-white hover:bg-[var(--color-accent-hover)] disabled:opacity-60 cursor-pointer"
          >
            {importing ? 'Importing...' : `Import ${parsed.cards.length} cards`}
          </button>
        </div>
      </div>
    </div>
  );
}
