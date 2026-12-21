import type { Card, DeckWithCounts } from '@study-planner/shared';
import {
  BookOpen,
  Download,
  Edit3,
  Loader2,
  Plus,
  RefreshCw,
  Search,
  Sparkles,
  Timer,
  Trash2,
  Upload,
} from 'lucide-react';
import { useMemo, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ConfirmDialog } from '@/components/ConfirmDialog';
import { useToast } from '@/components/ToastProvider';
import { usePomodoro } from '@/features/pomodoro/PomodoroProvider';
import { RichCardText } from '@/lib/cardText';
import { exportCardsToCsv } from '@/lib/csv';
import { gsap, MOTION_CONDITIONS, useGSAP } from '@/lib/gsap';
import { CardFormModal } from './CardFormModal';
import { CsvImportModal } from './CsvImportModal';
import { DeckFormModal } from './DeckFormModal';
import { STARTER_DECKS, type StarterDeckTemplate } from './starterDecks';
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

interface DeckExport {
  version: 1;
  exportedAt: string;
  deck: Pick<DeckWithCounts, 'name' | 'description' | 'color'>;
  cards: Pick<Card, 'front' | 'back' | 'tags'>[];
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

function isImportedCard(
  value: unknown,
): value is Pick<Card, 'front' | 'back' | 'tags'> {
  if (!isRecord(value)) return false;
  const card = value as Partial<Pick<Card, 'front' | 'back' | 'tags'>>;
  return (
    typeof card.front === 'string' &&
    typeof card.back === 'string' &&
    Array.isArray(card.tags) &&
    card.tags.every((tag) => typeof tag === 'string')
  );
}

function parseDeckExport(value: unknown): DeckExport | null {
  if (!isRecord(value)) return null;
  const candidate = value as Partial<DeckExport>;
  if (
    candidate.version !== 1 ||
    typeof candidate.exportedAt !== 'string' ||
    Number.isNaN(Date.parse(candidate.exportedAt)) ||
    !isRecord(candidate.deck) ||
    !Array.isArray(candidate.cards)
  ) {
    return null;
  }
  const deck = candidate.deck as Partial<DeckWithCounts>;
  if (
    typeof deck.name !== 'string' ||
    typeof deck.description !== 'string' ||
    typeof deck.color !== 'string' ||
    !candidate.cards.every(isImportedCard)
  ) {
    return null;
  }
  return {
    version: 1,
    exportedAt: candidate.exportedAt,
    deck: {
      name: deck.name,
      description: deck.description,
      color: deck.color,
    },
    cards: candidate.cards.map((card) => ({
      front: card.front,
      back: card.back,
      tags: card.tags,
    })),
  };
}

function formatCardSchedule(card: Card): { label: string; toneClass: string } {
  if (card.repetitions === 0 && card.interval === 0) {
    return {
      label: 'New',
      toneClass: 'bg-[var(--color-info-soft)] text-[var(--color-info)]',
    };
  }
  const dueMs = new Date(card.dueDate).getTime();
  const diffDays = Math.ceil((dueMs - Date.now()) / (1000 * 60 * 60 * 24));
  if (diffDays <= 0) {
    return {
      label: 'Due now',
      toneClass: 'bg-[var(--color-accent-soft)] text-[var(--color-accent)]',
    };
  }
  return {
    label: `In ${diffDays}d`,
    toneClass: 'bg-[var(--color-surface-subtle)] text-[var(--color-ink-muted)]',
  };
}

export function DecksPage() {
  const { toast } = useToast();
  const navigate = useNavigate();
  const timer = usePomodoro();
  const decksQuery = useDecks();
  const createDeck = useCreateDeck();
  const updateDeck = useUpdateDeck();
  const deleteDeck = useDeleteDeck();

  const [selectedDeckId, setSelectedDeckId] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedTag, setSelectedTag] = useState<string | null>(null);
  const [loadingStarterId, setLoadingStarterId] = useState<string | null>(null);

  const [deckModal, setDeckModal] = useState<{ open: boolean; deck: DeckWithCounts | null }>({
    open: false,
    deck: null,
  });
  const [deckToDelete, setDeckToDelete] = useState<DeckWithCounts | null>(null);
  const [cardModal, setCardModal] = useState<{ open: boolean; card: Card | null }>({
    open: false,
    card: null,
  });
  const [csvModalOpen, setCsvModalOpen] = useState(false);
  const deckFileRef = useRef<HTMLInputElement>(null);
  const pageRef = useRef<HTMLDivElement>(null);
  const hasAnimatedDecksRef = useRef(false);

  const decks = decksQuery.data ?? [];

  useGSAP(
    () => {
      if (decks.length === 0 || hasAnimatedDecksRef.current) return;
      hasAnimatedDecksRef.current = true;
      const mm = gsap.matchMedia();
      mm.add(MOTION_CONDITIONS, (ctx) => {
        if (ctx.conditions?.reduceMotion) return;
        gsap.from('.deck-card', {
          y: 14,
          opacity: 0,
          duration: 0.32,
          stagger: { each: 0.045, from: 'start' },
          ease: 'power2.out',
          clearProps: 'transform,opacity',
        });
      });
    },
    { scope: pageRef, dependencies: [decks.length] },
  );
  const activeDeck = useMemo(
    () => decks.find((d) => d.id === selectedDeckId) ?? decks[0] ?? null,
    [decks, selectedDeckId],
  );

  // Unfiltered deck cards keep all tag filter pills visible when a tag is active.
  const allDeckCardsQuery = useCards({ deckId: activeDeck?.id });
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
  const tagSourceCards = allDeckCardsQuery.data ?? cards;

  const availableTags = useMemo(() => {
    const set = new Set<string>();
    for (const c of tagSourceCards) {
      for (const t of c.tags) set.add(t);
    }
    if (selectedTag) set.add(selectedTag);
    return [...set].sort();
  }, [tagSourceCards, selectedTag]);

  async function handleLoadStarterDeck(template: StarterDeckTemplate) {
    if (loadingStarterId) return;
    setLoadingStarterId(template.id);
    try {
      const { deck: created } = await createDeck.mutateAsync({
        name: template.name,
        description: template.description,
        color: template.color,
      });
      await bulkImport.mutateAsync({
        deckId: created.id,
        cards: template.cards,
      });
      setSelectedDeckId(created.id);
      setSelectedTag(null);
      toast({
        message: `Loaded "${template.name}" with ${template.cards.length} flashcards.`,
      });
    } catch {
      toast({
        tone: 'error',
        message: 'Could not load starter deck. Please try again.',
      });
    } finally {
      setLoadingStarterId(null);
    }
  }

  function handleStartFocusReview(deck: DeckWithCounts) {
    timer.startFocusForDeck(deck.id);
    toast({ message: `Started 25m focus session for "${deck.name}".` });
    navigate(`/review?deckId=${deck.id}`);
  }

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
    toast({ message: `Exported ${cards.length} card${cards.length === 1 ? '' : 's'} to CSV.` });
  }

  const handleExportDeck = () => {
    if (!activeDeck || allDeckCardsQuery.isLoading) return;
    const exportData: DeckExport = {
      version: 1,
      exportedAt: new Date().toISOString(),
      deck: {
        name: activeDeck.name,
        description: activeDeck.description,
        color: activeDeck.color,
      },
      cards: allDeckCardsQuery.data ?? [],
    };
    const blob = new Blob([JSON.stringify(exportData, null, 2)], {
      type: 'application/json',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${activeDeck.name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-deck.json`;
    a.click();
    URL.revokeObjectURL(url);
    toast({
      message: `Exported ${exportData.cards.length} card${exportData.cards.length === 1 ? '' : 's'} as JSON.`,
    });
  };

  const handleImportDeckFile = async (file: File) => {
    try {
      const parsed = parseDeckExport(JSON.parse(await file.text()) as unknown);
      if (!parsed) {
        toast({ tone: 'error', message: 'Invalid deck JSON file.' });
        return;
      }
      const { deck: created } = await createDeck.mutateAsync({
        name: parsed.deck.name || 'Imported deck',
        description: parsed.deck.description,
        color: parsed.deck.color,
      });
      if (parsed.cards.length > 0) {
        await bulkImport.mutateAsync({
          deckId: created.id,
          cards: parsed.cards.map((card) => ({
            front: card.front,
            back: card.back,
            tags: card.tags,
          })),
        });
      }
      setSelectedDeckId(created.id);
      setSelectedTag(null);
      toast({
        message: `Imported "${created.name}" with ${parsed.cards.length} card${parsed.cards.length === 1 ? '' : 's'}.`,
      });
    } catch {
      toast({ tone: 'error', message: 'Could not import deck file.' });
    } finally {
      if (deckFileRef.current) deckFileRef.current.value = '';
    }
  };

  function handleDeleteCard(card: Card) {
    deleteCard.mutate(card.id, {
      onSuccess: () => {
        toast({
          message: 'Flashcard deleted.',
          action: {
            label: 'Undo',
            onClick: () => {
              createCard.mutate(
                {
                  deckId: card.deckId,
                  front: card.front,
                  back: card.back,
                  tags: card.tags,
                },
                {
                  onSuccess: () => toast({ message: 'Flashcard restored.' }),
                },
              );
            },
          },
        });
      },
      onError: () => {
        toast({ tone: 'error', message: 'Could not delete card. Please try again.' });
      },
    });
  }

  return (
    <div ref={pageRef} className="space-y-8">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-serif-display text-4xl text-[var(--color-ink)]">
            Decks &amp; Flashcards
          </h1>
          <p className="mt-1 text-sm text-[var(--color-ink-muted)]">
            Organize subjects, add cards, and launch spaced-repetition sessions.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setDeckModal({ open: true, deck: null })}
          className="inline-flex min-h-[44px] items-center gap-2 rounded-lg bg-[var(--color-accent)] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[var(--color-accent-hover)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-accent)] cursor-pointer"
        >
          <Plus className="h-4 w-4" aria-hidden="true" />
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
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[var(--color-danger-border)] bg-[var(--color-danger-soft)] p-4 text-sm text-[var(--color-danger)]"
        >
          <span>Could not load your decks right now. Please check your connection.</span>
          <button
            type="button"
            onClick={() => void decksQuery.refetch()}
            className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg bg-[var(--color-danger)] px-3 py-1.5 text-xs font-semibold text-white cursor-pointer"
          >
            <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
            Retry
          </button>
        </div>
      ) : decks.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-[var(--color-border)] bg-[var(--color-surface-elevated)] p-6 sm:p-10 space-y-8">
          <div className="text-center space-y-3">
            <h2 className="font-serif-display text-2xl sm:text-3xl text-[var(--color-ink)]">
              No study decks yet
            </h2>
            <p className="text-sm text-[var(--color-ink-muted)] max-w-md mx-auto">
              Create your own deck from scratch, or load a ready-made starter pack with Markdown
              and fill-in-the-blank cloze flashcards.
            </p>
            <button
              type="button"
              onClick={() => setDeckModal({ open: true, deck: null })}
              className="inline-flex min-h-[44px] items-center gap-2 rounded-lg bg-[var(--color-accent)] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[var(--color-accent-hover)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-accent)] cursor-pointer"
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
              Create your first deck
            </button>
          </div>

          <div className="border-t border-[var(--color-border)] pt-6 space-y-3">
            <p className="flex items-center justify-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-[var(--color-ink-muted)]">
              <Sparkles className="h-3.5 w-3.5 text-[var(--color-accent)]" aria-hidden="true" />
              Or try a starter deck in one click
            </p>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 max-w-3xl mx-auto text-left">
              {STARTER_DECKS.map((template) => {
                const isLoadingThis = loadingStarterId === template.id;
                return (
                  <div
                    key={template.id}
                    className="flex flex-col justify-between gap-4 rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)] p-4"
                  >
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between gap-2">
                        <span className="flex items-center gap-2 font-semibold text-sm text-[var(--color-ink)]">
                          <span
                            className="h-3 w-3 rounded-full shrink-0"
                            style={{ backgroundColor: template.color }}
                            aria-hidden="true"
                          />
                          {template.name}
                        </span>
                        <span className="shrink-0 rounded-md bg-[var(--color-surface-subtle)] px-2 py-0.5 font-mono-tabular text-[11px] text-[var(--color-ink-muted)]">
                          {template.cards.length} cards
                        </span>
                      </div>
                      <p className="text-xs text-[var(--color-ink-muted)]">{template.description}</p>
                    </div>
                    <button
                      type="button"
                      disabled={loadingStarterId !== null}
                      onClick={() => void handleLoadStarterDeck(template)}
                      className="inline-flex min-h-[40px] w-full items-center justify-center gap-2 rounded-lg border border-[var(--color-border)] bg-[var(--color-surface-elevated)] px-3 py-2 text-xs font-semibold text-[var(--color-ink)] hover:border-[var(--color-accent)] hover:text-[var(--color-accent)] disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-accent)] cursor-pointer"
                    >
                      {isLoadingThis ? (
                        <>
                          <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                          Loading deck...
                        </>
                      ) : (
                        <>
                          <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                          Load sample deck
                        </>
                      )}
                    </button>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      ) : (
        <>
          <section
            aria-label="Study decks"
            className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4"
          >
            {decks.map((deck) => {
              const isSelected = activeDeck?.id === deck.id;
              return (
                <article
                  key={deck.id}
                  className={`deck-card group flex flex-col justify-between rounded-xl border bg-[var(--color-surface-elevated)] p-5 transition-all ${
                    isSelected
                      ? 'border-[var(--color-accent)] ring-1 ring-[var(--color-accent)] shadow-sm'
                      : 'border-[var(--color-border)] hover:border-[var(--color-ink-muted)]/40'
                  }`}
                >
                  <div>
                    <div className="flex items-start justify-between gap-2 mb-2">
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedDeckId(deck.id);
                          setSelectedTag(null);
                        }}
                        className="flex min-h-[40px] flex-1 items-center gap-2.5 min-w-0 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-accent)] rounded-md cursor-pointer"
                      >
                        <span
                          className="h-3 w-3 rounded-full shrink-0"
                          style={{ backgroundColor: deck.color }}
                          aria-hidden="true"
                        />
                        <span className="font-semibold text-[var(--color-ink)] truncate">
                          {deck.name}
                        </span>
                      </button>

                      <div className="flex items-center gap-1 opacity-100 md:opacity-70 md:group-hover:opacity-100 md:group-focus-within:opacity-100 transition-opacity shrink-0">
                        <button
                          type="button"
                          aria-label={`Edit ${deck.name}`}
                          onClick={() => setDeckModal({ open: true, deck })}
                          className="flex h-10 w-10 items-center justify-center rounded-lg text-[var(--color-ink-muted)] hover:bg-[var(--color-surface-subtle)] hover:text-[var(--color-ink)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-accent)] cursor-pointer"
                        >
                          <Edit3 className="h-4 w-4" aria-hidden="true" />
                        </button>
                        <button
                          type="button"
                          aria-label={`Delete ${deck.name}`}
                          onClick={() => setDeckToDelete(deck)}
                          className="flex h-10 w-10 items-center justify-center rounded-lg text-[var(--color-ink-muted)] hover:text-[var(--color-danger)] hover:bg-[var(--color-danger-soft)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-danger)] cursor-pointer"
                        >
                          <Trash2 className="h-4 w-4" aria-hidden="true" />
                        </button>
                      </div>
                    </div>

                    {deck.description && (
                      <p className="text-xs text-[var(--color-ink-muted)] line-clamp-2 mb-4">
                        {deck.description}
                      </p>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-[var(--color-border)]">
                    <div className="flex flex-wrap items-center gap-1.5 text-xs font-mono-tabular">
                      <span className="whitespace-nowrap rounded-md bg-[var(--color-info-soft)] text-[var(--color-info)] px-2 py-0.5">
                        {deck.newCount} new
                      </span>
                      <span className="whitespace-nowrap rounded-md bg-[var(--color-focus-amber-soft)] text-[var(--color-focus-amber)] px-2 py-0.5">
                        {deck.learningCount} learning
                      </span>
                      <span className="whitespace-nowrap rounded-md bg-[var(--color-accent-soft)] text-[var(--color-accent)] px-2 py-0.5 font-semibold">
                        {deck.dueCount} due
                      </span>
                    </div>

                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => handleStartFocusReview(deck)}
                        title="Start a linked Pomodoro timer and review this deck"
                        className="inline-flex min-h-[36px] shrink-0 items-center gap-1 rounded-lg px-2 text-xs font-semibold text-[var(--color-focus-amber)] hover:bg-[var(--color-focus-amber-soft)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-focus-amber)] cursor-pointer"
                      >
                        <Timer className="h-3.5 w-3.5" aria-hidden="true" />
                        Focus
                      </button>
                      <Link
                        to={`/review?deckId=${deck.id}`}
                        className="inline-flex min-h-[36px] shrink-0 items-center gap-1 rounded-lg px-2 text-xs font-semibold text-[var(--color-accent)] hover:bg-[var(--color-accent-soft)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-accent)]"
                      >
                        <BookOpen className="h-3.5 w-3.5" aria-hidden="true" />
                        Study
                      </Link>
                    </div>
                  </div>
                </article>
              );
            })}
          </section>

          {activeDeck && (
            <section
              aria-label={`Cards in ${activeDeck.name}`}
              className="rounded-2xl border border-[var(--color-border)] bg-[var(--color-surface-elevated)] p-5 sm:p-6 space-y-5"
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
                    className="inline-flex min-h-[44px] items-center gap-1.5 rounded-lg border border-[var(--color-border)] px-3.5 py-2 text-xs font-medium text-[var(--color-ink)] hover:bg-[var(--color-surface-subtle)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-accent)] cursor-pointer"
                  >
                    <Upload className="h-3.5 w-3.5" aria-hidden="true" />
                    Import CSV
                  </button>
                  <button
                    type="button"
                    disabled={cards.length === 0}
                    onClick={handleExportCsv}
                    className="inline-flex min-h-[44px] items-center gap-1.5 rounded-lg border border-[var(--color-border)] px-3.5 py-2 text-xs font-medium text-[var(--color-ink)] hover:bg-[var(--color-surface-subtle)] disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-accent)] cursor-pointer"
                  >
                    <Download className="h-3.5 w-3.5" aria-hidden="true" />
                    Export CSV
                  </button>
                  <button
                    type="button"
                    disabled={!activeDeck || allDeckCardsQuery.isLoading}
                    onClick={handleExportDeck}
                    className="inline-flex min-h-[44px] items-center gap-1.5 rounded-lg border border-[var(--color-border)] px-3.5 py-2 text-xs font-medium text-[var(--color-ink)] hover:bg-[var(--color-surface-subtle)] disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-accent)] cursor-pointer"
                  >
                    <Download className="h-3.5 w-3.5" aria-hidden="true" />
                    Export deck
                  </button>
                  <button
                    type="button"
                    onClick={() => deckFileRef.current?.click()}
                    className="inline-flex min-h-[44px] items-center gap-1.5 rounded-lg border border-[var(--color-border)] px-3.5 py-2 text-xs font-medium text-[var(--color-ink)] hover:bg-[var(--color-surface-subtle)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-accent)] cursor-pointer"
                  >
                    <Upload className="h-3.5 w-3.5" aria-hidden="true" />
                    Import deck
                  </button>
                  <button
                    type="button"
                    onClick={() => setCardModal({ open: true, card: null })}
                    className="inline-flex min-h-[44px] items-center gap-1.5 rounded-lg bg-[var(--color-accent)] px-4 py-2 text-xs font-semibold text-white hover:bg-[var(--color-accent-hover)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-accent)] cursor-pointer"
                  >
                    <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                    Add card
                  </button>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-3">
                <div className="relative flex-1 min-w-[220px]">
                  <Search
                    className="h-4 w-4 text-[var(--color-ink-muted)] absolute left-3 top-1/2 -translate-y-1/2"
                    aria-hidden="true"
                  />
                  <input
                    type="search"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Search front or back text..."
                    aria-label="Search cards"
                    className="min-h-[44px] w-full rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)] pl-9 pr-3 py-2 text-sm text-[var(--color-ink)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-accent)]"
                  />
                </div>

                {availableTags.length > 0 && (
                  <div
                    className="flex flex-wrap items-center gap-1.5"
                    role="group"
                    aria-label="Filter by tag"
                  >
                    <button
                      type="button"
                      onClick={() => setSelectedTag(null)}
                      className={`min-h-[36px] rounded-full px-3 py-1 text-xs font-medium cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-accent)] ${
                        selectedTag === null
                          ? 'bg-[var(--color-ink)] text-[var(--color-surface)]'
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
                        className={`min-h-[36px] rounded-full px-3 py-1 text-xs font-medium cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-accent)] ${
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
              ) : cardsQuery.isError ? (
                <div
                  role="alert"
                  className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[var(--color-danger-border)] bg-[var(--color-danger-soft)] p-4 text-sm text-[var(--color-danger)]"
                >
                  <span>Could not load cards for this deck.</span>
                  <button
                    type="button"
                    onClick={() => void cardsQuery.refetch()}
                    className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg bg-[var(--color-danger)] px-3 py-1.5 text-xs font-semibold text-white cursor-pointer"
                  >
                    <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                    Retry
                  </button>
                </div>
              ) : cards.length === 0 ? (
                <div className="rounded-xl border border-dashed border-[var(--color-border)] p-8 text-center text-sm text-[var(--color-ink-muted)]">
                  No cards match your filters. Add a card or import a CSV to get started.
                </div>
              ) : (
                <ul className="divide-y divide-[var(--color-border)]">
                  {cards.map((card) => {
                    const schedule = formatCardSchedule(card);
                    return (
                      <li key={card.id} className="py-4 flex items-start justify-between gap-3">
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-3 flex-1 min-w-0">
                          <div>
                            <p className="text-xs font-medium uppercase tracking-wider text-[var(--color-ink-muted)] mb-0.5">
                              Front
                            </p>
                            <RichCardText
                              text={card.front}
                              revealCloze
                              className="text-sm text-[var(--color-ink)]"
                            />
                          </div>
                          <div>
                            <p className="text-xs font-medium uppercase tracking-wider text-[var(--color-ink-muted)] mb-0.5">
                              Back
                            </p>
                            <RichCardText
                              text={card.back}
                              revealCloze
                              className="text-sm text-[var(--color-ink-muted)]"
                            />
                          </div>
                          <div className="md:col-span-2 flex flex-wrap items-center gap-1.5">
                            <span
                              className={`rounded-md px-2 py-0.5 font-mono-tabular text-[11px] font-medium ${schedule.toneClass}`}
                            >
                              {schedule.label}
                            </span>
                            {card.tags.map((tag) => (
                              <span
                                key={tag}
                                className="rounded-md bg-[var(--color-surface-subtle)] px-2 py-0.5 text-xs text-[var(--color-ink-muted)]"
                              >
                                #{tag}
                              </span>
                            ))}
                          </div>
                        </div>

                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            aria-label="Edit card"
                            onClick={() => setCardModal({ open: true, card })}
                            className="flex h-10 w-10 items-center justify-center rounded-lg text-[var(--color-ink-muted)] hover:bg-[var(--color-surface-subtle)] hover:text-[var(--color-ink)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-accent)] cursor-pointer"
                          >
                            <Edit3 className="h-4 w-4" aria-hidden="true" />
                          </button>
                          <button
                            type="button"
                            aria-label="Delete card"
                            onClick={() => handleDeleteCard(card)}
                            className="flex h-10 w-10 items-center justify-center rounded-lg text-[var(--color-ink-muted)] hover:text-[var(--color-danger)] hover:bg-[var(--color-danger-soft)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-danger)] cursor-pointer"
                          >
                            <Trash2 className="h-4 w-4" aria-hidden="true" />
                          </button>
                        </div>
                      </li>
                    );
                  })}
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
          onSubmit={async (data) => {
            if (deckModal.deck) {
              await updateDeck.mutateAsync({ id: deckModal.deck.id, data });
              toast({ message: `Updated "${data.name}".` });
            } else {
              await createDeck.mutateAsync(data);
              toast({ message: `Created deck "${data.name}".` });
            }
          }}
        />
      )}

      {deckToDelete && (
        <ConfirmDialog
          title={`Delete "${deckToDelete.name}"?`}
          description="This permanently deletes the deck and all of its flashcards. Your past Pomodoro focus time will be preserved."
          confirmLabel="Delete deck"
          pending={deleteDeck.isPending}
          onCancel={() => setDeckToDelete(null)}
          onConfirm={() => {
            const name = deckToDelete.name;
            deleteDeck.mutate(deckToDelete.id, {
              onSuccess: () => {
                setDeckToDelete(null);
                toast({ message: `Deleted "${name}".` });
              },
              onError: () => {
                setDeckToDelete(null);
                toast({ tone: 'error', message: 'Could not delete deck. Please try again.' });
              },
            });
          }}
        />
      )}

      {cardModal.open && activeDeck && (
        <CardFormModal
          deckId={activeDeck.id}
          initial={cardModal.card}
          onClose={() => setCardModal({ open: false, card: null })}
          onSubmit={async (data) => {
            if (cardModal.card) {
              await updateCard.mutateAsync({ id: cardModal.card.id, data });
              toast({ message: 'Flashcard updated.' });
            } else {
              await createCard.mutateAsync(data);
              toast({ message: 'Flashcard added.' });
            }
          }}
        />
      )}

      {csvModalOpen && activeDeck && (
        <CsvImportModal
          deckName={activeDeck.name}
          onClose={() => setCsvModalOpen(false)}
          onImport={async (importedCards) => {
            const res = await bulkImport.mutateAsync({
              deckId: activeDeck.id,
              cards: importedCards,
            });
            toast({
              message: `Imported ${res.importedCount} card${res.importedCount === 1 ? '' : 's'}.`,
            });
          }}
        />
      )}

      <input
        ref={deckFileRef}
        type="file"
        accept="application/json,.json"
        className="hidden"
        onChange={(event) => {
          const file = event.target.files?.[0];
          if (file) void handleImportDeckFile(file);
        }}
      />
    </div>
  );
}
