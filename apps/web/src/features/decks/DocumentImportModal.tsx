import { AlertTriangle, FileText, Loader2, Upload, X } from 'lucide-react';
import { useState, type ChangeEvent, type DragEvent } from 'react';
import { Modal } from '@/components/Modal';
import { useToast } from '@/components/ToastProvider';
import { ApiClientError } from '@/lib/api';
import { useAiStatus } from '@/features/reviews/aiApi';
import { useImportDocument, type ImportDocumentInput } from './decksApi';
import type { DocumentImportResult } from '@study-planner/shared';

interface DocumentImportModalProps {
  deckId: string;
  deckName: string;
  onClose: () => void;
}

const MAX_FILE_SIZE = 10 * 1024 * 1024;
const ACCEPTED = '.pdf,.doc,.docx,.ppt,.pptx';

function formatSize(bytes: number): string {
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function DocumentImportModal({
  deckId,
  deckName,
  onClose,
}: DocumentImportModalProps) {
  const { toast } = useToast();
  const aiStatus = useAiStatus();
  const importMutation = useImportDocument();
  const [file, setFile] = useState<File | null>(null);
  const [cardCount, setCardCount] = useState(20);
  const [language, setLanguage] = useState<'en' | 'tl'>('en');
  const [dragging, setDragging] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const aiEnabled = aiStatus.data?.enabled ?? false;

  function validate(nextFile: File | undefined): File | null {
    if (!nextFile) return null;
    if (nextFile.size > MAX_FILE_SIZE) {
      setError('That file is too large. Maximum upload size is 10 MB.');
      return null;
    }
    setError(null);
    return nextFile;
  }

  async function handleFileChange(event: ChangeEvent<HTMLInputElement>) {
    setFile(validate(event.target.files?.[0]));
  }

  async function handleDrop(event: DragEvent<HTMLLabelElement>) {
    event.preventDefault();
    setDragging(false);
    setFile(validate(event.dataTransfer.files?.[0]));
  }

  async function handleImport() {
    if (!file) {
      setError('Choose a PDF, DOC, DOCX, PPT, or PPTX file first.');
      return;
    }

    const input: ImportDocumentInput = {
      deckId,
      file,
      cardCount,
      language,
    };

    try {
      const result: DocumentImportResult = await importMutation.mutateAsync(input);
      const base =
        result.provider === 'ai'
          ? `Imported ${result.importedCount} AI cards from ${file.name}.`
          : `Imported ${result.importedCount} basic cards from ${file.name}.`;
      const extras = [
        result.summarized ? 'Summarized first.' : '',
        result.note ?? '',
        result.provider === 'local' && !result.note && !result.summarized
          ? 'AI is not configured on this server.'
          : '',
      ]
        .filter(Boolean)
        .join(' ');
      toast({
        message: extras ? `${base} ${extras}` : base,
      });
      onClose();
    } catch (error) {
      setError(
        error instanceof ApiClientError
          ? error.message
          : 'Could not import that document. Please try again.',
      );
    }
  }

  return (
    <Modal
      title={`Import ${deckName} from a document`}
      subtitle="Upload a PDF, DOC, DOCX, PPT, or PPTX. We extract the text and create flashcards."
      titleId="document-import-title"
      maxWidthClass="max-w-xl"
      onClose={onClose}
    >
      <div className="space-y-4">
        {aiStatus.data && !aiEnabled ? (
          <div className="flex items-start gap-2 rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)] p-3 text-xs text-[var(--color-ink-muted)]">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-[var(--color-warning)]" aria-hidden="true" />
            AI is not configured on this server. You can still create basic cards from the text; add a Gemini or Groq key for AI-generated cards. Long PDFs are summarized automatically before card creation.
          </div>
        ) : aiEnabled ? (
          <div className="rounded-xl border border-[var(--color-accent)]/25 bg-[var(--color-accent-soft)]/40 p-3 text-xs text-[var(--color-ink)]">
            <span className="font-semibold">AI cards ready.</span> We will create up to {cardCount} cards with your configured AI provider. PDFs are summarized before cards are generated.
          </div>
        ) : null}

        <label
          onDragOver={(event) => {
            event.preventDefault();
            setDragging(true);
          }}
          onDragLeave={() => setDragging(false)}
          onDrop={(event) => void handleDrop(event)}
          className={`flex min-h-[120px] cursor-pointer flex-col items-center justify-center gap-2 rounded-xl border border-dashed p-5 text-center text-sm transition-colors ${
            dragging
              ? 'border-[var(--color-accent)] bg-[var(--color-accent-soft)] text-[var(--color-accent)]'
              : 'border-[var(--color-border)] bg-[var(--color-surface)] text-[var(--color-ink-muted)] hover:border-[var(--color-accent)]'
          }`}
        >
          <FileText className="h-6 w-6" aria-hidden="true" />
          <span>
            {file ? file.name : 'Drop a document here, or click to browse'}
          </span>
          <span className="text-xs">
            {file
              ? `${file.name} · ${formatSize(file.size)}`
              : 'PDF, DOC, DOCX, PPT, or PPTX · up to 10 MB'}
          </span>
          <input
            type="file"
            accept={ACCEPTED}
            onChange={handleFileChange}
            className="sr-only"
          />
        </label>

        {file && (
          <div className="flex items-center justify-between gap-3 rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)] px-3 py-2 text-xs">
            <span className="min-w-0 truncate text-[var(--color-ink)]">{file.name}</span>
            <button
              type="button"
              onClick={() => setFile(null)}
              aria-label="Remove selected document"
              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md text-[var(--color-ink-muted)] hover:bg-[var(--color-surface-subtle)] cursor-pointer"
            >
              <X className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </div>
        )}

        <div className="grid gap-3 sm:grid-cols-2">
          <label className="block text-xs font-medium text-[var(--color-ink)]">
            Cards to create
            <input
              type="number"
              min={5}
              max={200}
              value={cardCount}
              onChange={(event) =>
                setCardCount(Math.min(200, Math.max(5, Number(event.target.value) || 20)))
              }
              className="mt-1 min-h-[44px] w-full rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)] px-3 py-2 text-sm text-[var(--color-ink)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-accent)]"
            />
          </label>
          <div role="group" aria-label="Card language" className="flex items-center gap-2">
            <span className="text-xs font-medium text-[var(--color-ink)]">Language</span>
            <button
              type="button"
              onClick={() => setLanguage('en')}
              aria-pressed={language === 'en'}
              className={`min-h-[44px] flex-1 rounded-lg border px-3 text-xs font-semibold cursor-pointer ${
                language === 'en'
                  ? 'border-[var(--color-accent)] bg-[var(--color-accent-soft)] text-[var(--color-accent)]'
                  : 'border-[var(--color-border)] text-[var(--color-ink-muted)]'
              }`}
            >
              English
            </button>
            <button
              type="button"
              onClick={() => setLanguage('tl')}
              aria-pressed={language === 'tl'}
              className={`min-h-[44px] flex-1 rounded-lg border px-3 text-xs font-semibold cursor-pointer ${
                language === 'tl'
                  ? 'border-[var(--color-accent)] bg-[var(--color-accent-soft)] text-[var(--color-accent)]'
                  : 'border-[var(--color-border)] text-[var(--color-ink-muted)]'
              }`}
            >
              Taglish
            </button>
          </div>
        </div>

        {error && (
          <div
            role="alert"
            className="rounded-xl border border-[var(--color-danger-border)] bg-[var(--color-danger-soft)] p-3 text-xs text-[var(--color-danger)]"
          >
            {error}
          </div>
        )}

        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <button
            type="button"
            onClick={onClose}
            className="inline-flex min-h-[44px] items-center justify-center rounded-lg border border-[var(--color-border)] px-4 py-2 text-xs font-medium text-[var(--color-ink)] hover:bg-[var(--color-surface-subtle)] cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={() => void handleImport()}
            disabled={!file || importMutation.isPending}
            className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-lg bg-[var(--color-accent)] px-4 py-2 text-xs font-semibold text-white hover:bg-[var(--color-accent-hover)] disabled:cursor-not-allowed disabled:opacity-60 cursor-pointer"
          >
            {importMutation.isPending ? (
              <>
                <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                Reading document...
              </>
            ) : (
              <>
                <Upload className="h-3.5 w-3.5" aria-hidden="true" />
                Generate cards
              </>
            )}
          </button>
        </div>
      </div>
    </Modal>
  );
}