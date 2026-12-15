import type { Card, DeckWithCounts } from '@study-planner/shared';
import {
  BookOpen,
  Download,
  Edit3,
  Plus,
  Search,
  Trash2,
  Upload,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { exportCardsToCsv } from '@/lib/csv';
import { CardFormModal } from './CardFormModal';
import { CsvImportModal } from './CsvImportModal';
import { DeckFormModal } from './DeckFormModal';
import {
  useBulkImportCards,
  useCards,
  useCreateCard,
  useCreateDeck,
  useDecks,
  useDeleteCard,
  useDeleteDeck,
  useUpdateCard,
  useUpdateDeck,
} from './decksApi';

export function DecksPage() {
  const decksQuery = useDecks();
  const createDeck = useCreateDeck();
  const updateDeck = useUpdateDeck();
  const deleteDeck = useDeleteDeck();

  const [selectedDeckId, setSelectedDeckId] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedTag, setSelectedTag] = useState<string | null>(null);

  const [deckModal, setDeckModal] = useState<{ open: boolean; deck: DeckWithCounts | null }>({
    open: false,
    deck: null,
  });
  const [cardModal, setCardModal] = useState<{ open: boolean; card: Card | null }>({
    open: false,
    card: null,
  });
  const [csvModalOpen, setCsvModalOpen] = useState(false);

  const decks = decksQuery.data ?? [];
  const activeDeck = useMemo(
    () => decks.find((d) => d.id === selectedDeckId) ?? decks[0] ?? null,
    [decks, selectedDeckId],
  );

  const cardsQuery = useCards({
    deckId: activeDeck?.id,
    tag: selectedTag ?? undefined,
    q: searchQuery.trim() || undefined,
  });
  const createCard = useCreateCard();
  const updateCard = useUpdateCard();
  const deleteCard = useDeleteCard();
  const bulkImport = useBulkImportCards();

  const cards = cardsQuery.data ?? [];

  const availableTags = useMemo(() => {
    const set = new Set<string>();
    for (const c of cards) {
      for (const t of c.tags) set.add(t);
    }
    if (selectedTag) set.add(selectedTag);
    return [...set].sort();
  }, [cards, selectedTag]);

  function handleExportCsv() {
    if (!activeDeck || cards.length === 0) return;
    const csv = exportCardsToCsv(cards);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${activeDeck.name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-cards.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }

  return (
    <div className="space-y-8">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-[var(--color-accent)]">
            Library
          </p>
          <h1 className="text-3xl font-semibold tracking-tight text-[var(--color-ink)]">
            Decks & Flashcards
          </h1>
        </div>
        <button
          type="button"
          onClick={() => setDeckModal({ open: true, deck: null })}
          className="inline-flex items-center gap-2 rounded-lg bg-[var(--color-accent)] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[var(--color-accent-hover)] cursor-pointer"
        >
          <Plus className="w-4 h-4" aria-hidden="true" />
          New deck
        </button>
      </header>

      {decksQuery.isLoading ? (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {[1, 2, 3].map((n) => (
            <div
              key={n}
              className="h-36 rounded-xl border border-[var(--color-border)] bg-[var(--color-surface-elevated)] animate-pulse"
            />
          ))}
        </div>
      ) : decksQuery.isError ? (
        <div role="alert" className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-[var(--color-danger)]">
          Failed to load decks. Verify the API and PostgreSQL connection are running.
        </div>
      ) : decks.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-[var(--color-border)] bg-[var(--color-surface-elevated)] p-10 text-center space-y-3">
          <h2 className="text-lg font-semibold text-[var(--color-ink)]">No study decks yet</h2>
          <p className="text-sm text-[var(--color-ink-muted)] max-w-md mx-auto">
            Create your first deck to start organizing flashcards and scheduling SM-2 spaced repetition reviews.
          </p>
          <button
            type="button"
            onClick={() => setDeckModal({ open: true, deck: null })}
            className="inline-flex items-center gap-2 rounded-lg bg-[var(--color-accent)] px-4 py-2 text-sm font-semibold text-white hover:bg-[var(--color-accent-hover)] cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            Create your first deck
          </button>
        </div>
      ) : (
        <>
          <section aria-label="Study decks" className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {decks.map((deck) => {
              const isSelected = activeDeck?.id === deck.id;
              return (
                <article
                  key={deck.id}
                  onClick={() => {
                    setSelectedDeckId(deck.id);
                    setSelectedTag(null);
                  }}
                  className={`group rounded-xl border bg-[var(--color-surface-elevated)] p-5 transition-all cursor-pointer ${
                    isSelected
                      ? 'border-[var(--color-accent)] ring-1 ring-[var(--color-accent)] shadow-sm'
                      : 'border-[var(--color-border)] hover:border-[var(--color-ink-muted)]/40'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2 mb-3">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span
                        className="w-3 h-3 rounded-full shrink-0"
                        style={{ backgroundColor: deck.color }}
                        aria-hidden="true"
                      />
                      <h2 className="font-semibold text-[var(--color-ink)] truncate">{deck.name}</h2>
                    </div>

                    <div
                      className="flex items-center gap-1 opacity-100 md:opacity-0 md:group-hover:opacity-100 transition-opacity"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <button
                        type="button"
                        aria-label={`Edit ${deck.name}`}
                        onClick={() => setDeckModal({ open: true, deck })}
                        className="rounded-md p-1.5 text-[var(--color-ink-muted)] hover:bg-[var(--color-surface-subtle)] cursor-pointer"
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        aria-label={`Delete ${deck.name}`}
                        onClick={() => {
                          if (window.confirm(`Delete "${deck.name}" and all its cards?`)) {
                            deleteDeck.mutate(deck.id);
                          }
                        }}
                        className="rounded-md p-1.5 text-[var(--color-ink-muted)] hover:text-[var(--color-danger)] hover:bg-red-50 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>

                  {deck.description && (
                    <p className="text-xs text-[var(--color-ink-muted)] line-clamp-2 mb-4">
                      {deck.description}
                    </p>
                  )}

                  <div className="flex items-center justify-between gap-2 pt-3 border-t border-[var(--color-border)]">
                    <div className="flex items-center gap-2 text-xs font-mono-tabular">
                      <span className="rounded-md bg-blue-50 text-blue-700 px-2 py-0.5">
                        {deck.newCount} new
                      </span>
                      <span className="rounded-md bg-amber-50 text-amber-800 px-2 py-0.5">
                        {deck.learningCount} learning
                      </span>
                      <span className="rounded-md bg-[var(--color-accent-soft)] text-[var(--color-accent)] px-2 py-0.5 font-semibold">
                        {deck.dueCount} due
                      </span>
                    </div>

                    <Link
                      to={`/review?deckId=${deck.id}`}
                      onClick={(e) => e.stopPropagation()}
                      className="inline-flex items-center gap-1 text-xs font-semibold text-[var(--color-accent)] hover:underline"
                    >
                      <BookOpen className="w-3.5 h-3.5" />
                      Study
                    </Link>
                  </div>
                </article>
              );
            })}
          </section>

          {activeDeck && (
            <section
              aria-label={`Cards in ${activeDeck.name}`}
              className="rounded-2xl border border-[var(--color-border)] bg-[var(--color-surface-elevated)] p-6 space-y-5"
            >
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="text-xl font-semibold text-[var(--color-ink)]">
                    {activeDeck.name} — Cards ({cards.length})
                  </h2>
                  <p className="text-xs text-[var(--color-ink-muted)]">
                    Search, filter by tag, or bulk import/export flashcards via CSV.
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setCsvModalOpen(true)}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--color-border)] px-3 py-2 text-xs font-medium text-[var(--color-ink)] hover:bg-[var(--color-surface-subtle)] cursor-pointer"
                  >
                    <Upload className="w-3.5 h-3.5" />
                    Import CSV
                  </button>
                  <button
                    type="button"
                    disabled={cards.length === 0}
                    onClick={handleExportCsv}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--color-border)] px-3 py-2 text-xs font-medium text-[var(--color-ink)] hover:bg-[var(--color-surface-subtle)] disabled:opacity-50 cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5" />
                    Export CSV
                  </button>
                  <button
                    type="button"
                    onClick={() => setCardModal({ open: true, card: null })}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--color-accent)] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[var(--color-accent-hover)] cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    Add card
                  </button>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-3">
                <div className="relative flex-1 min-w-[220px]">
                  <Search
                    className="w-4 h-4 text-[var(--color-ink-muted)] absolute left-3 top-1/2 -translate-y-1/2"
                    aria-hidden="true"
                  />
                  <input
                    type="search"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Search front or back text..."
                    aria-label="Search cards"
                    className="w-full rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)] pl-9 pr-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-[var(--color-accent)]"
                  />
                </div>

                {availableTags.length > 0 && (
                  <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Filter by tag">
                    <button
                      type="button"
                      onClick={() => setSelectedTag(null)}
                      className={`rounded-full px-2.5 py-1 text-xs font-medium cursor-pointer ${
                        selectedTag === null
                          ? 'bg-[var(--color-ink)] text-white'
                          : 'bg-[var(--color-surface-subtle)] text-[var(--color-ink-muted)]'
                      }`}
                    >
                      All
                    </button>
                    {availableTags.map((tag) => (
                      <button
                        key={tag}
                        type="button"
                        onClick={() => setSelectedTag(selectedTag === tag ? null : tag)}
                        className={`rounded-full px-2.5 py-1 text-xs font-medium cursor-pointer ${
                          selectedTag === tag
                            ? 'bg-[var(--color-accent)] text-white'
                            : 'bg-[var(--color-surface-subtle)] text-[var(--color-ink-muted)] hover:text-[var(--color-ink)]'
                        }`}
                      >
                        #{tag}
                      </button>
                    ))}
                  </div>
                )}
              </div>

              {cardsQuery.isLoading ? (
                <p className="text-sm text-[var(--color-ink-muted)]">Loading cards...</p>
              ) : cards.length === 0 ? (
                <div className="rounded-xl border border-dashed border-[var(--color-border)] p-8 text-center text-sm text-[var(--color-ink-muted)]">
                  No cards match your filters. Add a card or import a CSV to get started.
                </div>
              ) : (
                <ul className="divide-y divide-[var(--color-border)]">
                  {cards.map((card) => (
                    <li key={card.id} className="py-4 flex items-start justify-between gap-4">
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-3 flex-1 min-w-0">
                        <div>
                          <p className="text-xs font-medium uppercase tracking-wider text-[var(--color-ink-muted)] mb-0.5">
                            Front
                          </p>
                          <p className="text-sm text-[var(--color-ink)] whitespace-pre-wrap break-words">
                            {card.front}
                          </p>
                        </div>
                        <div>
                          <p className="text-xs font-medium uppercase tracking-wider text-[var(--color-ink-muted)] mb-0.5">
                            Back
                          </p>
                          <p className="text-sm text-[var(--color-ink-muted)] whitespace-pre-wrap break-words">
                            {card.back}
                          </p>
                        </div>
                        {card.tags.length > 0 && (
                          <div className="md:col-span-2 flex flex-wrap gap-1.5">
                            {card.tags.map((tag) => (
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

                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          aria-label="Edit card"
                          onClick={() => setCardModal({ open: true, card })}
                          className="rounded-md p-1.5 text-[var(--color-ink-muted)] hover:bg-[var(--color-surface-subtle)] cursor-pointer"
                        >
                          <Edit3 className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          aria-label="Delete card"
                          onClick={() => deleteCard.mutate(card.id)}
                          className="rounded-md p-1.5 text-[var(--color-ink-muted)] hover:text-[var(--color-danger)] hover:bg-red-50 cursor-pointer"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          )}
        </>
      )}

      {deckModal.open && (
        <DeckFormModal
          initial={deckModal.deck}
          onClose={() => setDeckModal({ open: false, deck: null })}
          onSubmit={(data) =>
            deckModal.deck
              ? updateDeck.mutateAsync({ id: deckModal.deck.id, data })
              : createDeck.mutateAsync(data)
          }
        />
      )}

      {cardModal.open && activeDeck && (
        <CardFormModal
          deckId={activeDeck.id}
          initial={cardModal.card}
          onClose={() => setCardModal({ open: false, card: null })}
          onSubmit={(data) =>
            cardModal.card
              ? updateCard.mutateAsync({ id: cardModal.card.id, data })
              : createCard.mutateAsync(data)
          }
        />
      )}

      {csvModalOpen && activeDeck && (
        <CsvImportModal
          deckName={activeDeck.name}
          onClose={() => setCsvModalOpen(false)}
          onImport={(importedCards) =>
            bulkImport.mutateAsync({ deckId: activeDeck.id, cards: importedCards })
          }
        />
      )}
    </div>
  );
}
