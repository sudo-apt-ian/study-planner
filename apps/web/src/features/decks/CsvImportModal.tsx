import { Download, Upload } from 'lucide-react';
import { useState, type ChangeEvent, type DragEvent } from 'react';
import { Modal } from '@/components/Modal';
import { ApiClientError } from '@/lib/api';
import { parseCardsCsv, type ParsedCsvCard } from '@/lib/csv';

interface CsvImportModalProps {
  deckName: string;
  onClose: () => void;
  onImport: (cards: ParsedCsvCard[]) => Promise<unknown>;
}

const SAMPLE_CSV =
  'front,back,tags\r\n"What is ACID?","Atomicity, Consistency, Isolation, Durability",databases;sql\r\n"What is Big-O of binary search?","O(log n)",algorithms;cs\r\n';

export function CsvImportModal({ deckName, onClose, onImport }: CsvImportModalProps) {
  const [csvText, setCsvText] = useState('');
  const [dragging, setDragging] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [importing, setImporting] = useState(false);

  const parsed = csvText.trim() ? parseCardsCsv(csvText) : { cards: [], errors: [] };

  async function readCsvFile(file: File | undefined) {
    if (!file) return;
    const text = await file.text();
    setCsvText(text);
    setError(null);
  }

  async function handleFileChange(e: ChangeEvent<HTMLInputElement>) {
    await readCsvFile(e.target.files?.[0]);
  }

  async function handleDrop(e: DragEvent<HTMLLabelElement>) {
    e.preventDefault();
    setDragging(false);
    await readCsvFile(e.dataTransfer.files?.[0]);
  }

  function handleDownloadTemplate() {
    const blob = new Blob([SAMPLE_CSV], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'kwaderno-sample-cards.csv';
    a.click();
    URL.revokeObjectURL(url);
  }

  async function handleImport() {
    if (parsed.cards.length === 0) {
      setError('No valid cards found to import.');
      return;
    }
    setImporting(true);
    setError(null);
    try {
      await onImport(parsed.cards);
      onClose();
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Import failed.');
    } finally {
      setImporting(false);
    }
  }

  return (
    <Modal
      title={`Import CSV into ${deckName}`}
      subtitle="Format: front,back,tags (separate multiple tags with ;)"
      titleId="csv-modal-title"
      maxWidthClass="max-w-xl"
      onClose={onClose}
    >
      <div className="space-y-4">
        <div className="flex justify-end">
          <button
            type="button"
            onClick={handleDownloadTemplate}
            className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg px-2.5 text-xs font-semibold text-[var(--color-accent)] hover:bg-[var(--color-accent-soft)] cursor-pointer"
          >
            <Download className="h-3.5 w-3.5" aria-hidden="true" />
            Download sample CSV
          </button>
        </div>

        <label
          onDragOver={(e) => {
            e.preventDefault();
            setDragging(true);
          }}
          onDragLeave={() => setDragging(false)}
          onDrop={(e) => void handleDrop(e)}
          className={`flex min-h-[72px] items-center justify-center gap-2 rounded-xl border border-dashed p-4 text-sm transition-colors cursor-pointer ${
            dragging
              ? 'border-[var(--color-accent)] bg-[var(--color-accent-soft)] text-[var(--color-accent)]'
              : 'border-[var(--color-border)] bg-[var(--color-surface)] text-[var(--color-ink-muted)] hover:border-[var(--color-accent)]'
          }`}
        >
          <Upload className="h-4 w-4" aria-hidden="true" />
          <span>Drop a .csv file here, click to browse, or paste below</span>
          <input type="file" accept=".csv,text/csv" onChange={handleFileChange} className="sr-only" />
        </label>

        <textarea
          rows={5}
          value={csvText}
          onChange={(e) => setCsvText(e.target.value)}
          placeholder={
            'front,back,tags\n"What is ACID?","Atomicity, Consistency, Isolation, Durability",databases;sql'
          }
          className="w-full rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)] p-3 font-mono text-xs text-[var(--color-ink)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-accent)]"
        />

        {parsed.cards.length > 0 && (
          <div className="rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)] p-3 text-xs space-y-1">
            <p className="font-semibold text-[var(--color-accent)]">
              Ready to import {parsed.cards.length} card{parsed.cards.length === 1 ? '' : 's'}
            </p>
            <ul className="max-h-28 overflow-y-auto space-y-1 text-[var(--color-ink-muted)]">
              {parsed.cards.slice(0, 5).map((c, idx) => (
                <li key={idx} className="truncate">
                  <strong className="text-[var(--color-ink)]">{c.front}</strong> → {c.back}
                </li>
              ))}
              {parsed.cards.length > 5 && <li>...and {parsed.cards.length - 5} more</li>}
            </ul>
          </div>
        )}

        {parsed.errors.length > 0 && (
          <div className="rounded-lg border border-[var(--color-focus-amber-border)] bg-[var(--color-focus-amber-soft)] p-3 text-xs text-[var(--color-focus-amber)] space-y-1">
            <p className="font-semibold">Skipped {parsed.errors.length} invalid row(s):</p>
            <ul className="list-disc pl-4 space-y-0.5">
              {parsed.errors.slice(0, 5).map((msg, idx) => (
                <li key={idx}>{msg}</li>
              ))}
              {parsed.errors.length > 5 && <li>...and {parsed.errors.length - 5} more</li>}
            </ul>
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
            className="min-h-[44px] rounded-lg border border-[var(--color-border)] px-4 py-2 text-sm font-medium text-[var(--color-ink-muted)] hover:bg-[var(--color-surface-subtle)] cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={importing || parsed.cards.length === 0}
            onClick={handleImport}
            className="min-h-[44px] rounded-lg bg-[var(--color-accent)] px-4 py-2 text-sm font-semibold text-white hover:bg-[var(--color-accent-hover)] disabled:opacity-60 cursor-pointer"
          >
            {importing
              ? 'Importing...'
              : parsed.cards.length > 0
                ? `Import ${parsed.cards.length} card${parsed.cards.length === 1 ? '' : 's'}`
                : 'Import cards'}
          </button>
        </div>
      </div>
    </Modal>
  );
}
