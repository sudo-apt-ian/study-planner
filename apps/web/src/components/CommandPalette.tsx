import {
  BarChart3,
  BookOpen,
  Clock,
  CloudRain,
  GraduationCap,
  HelpCircle,
  Layers,
  Moon,
  Pause,
  Play,
  Search,
  Sun,
  Timer,
  Users,
  VolumeX,
} from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useTheme } from '@/components/ThemeProvider';
import { useDecks } from '@/features/decks/decksApi';
import { usePomodoro } from '@/features/pomodoro/PomodoroProvider';

interface CommandItem {
  id: string;
  label: string;
  hint?: string;
  section: 'Navigate' | 'Decks' | 'Actions';
  icon: typeof Layers;
  run: () => void;
}

interface CommandPaletteProps {
  open: boolean;
  onClose: () => void;
  onOpenShortcuts: () => void;
}

export function CommandPalette({ open, onClose, onOpenShortcuts }: CommandPaletteProps) {
  const navigate = useNavigate();
  const { theme, toggleTheme } = useTheme();
  const timer = usePomodoro();
  const decksQuery = useDecks();
  const [query, setQuery] = useState('');
  const [activeIndex, setActiveIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!open) return;
    setQuery('');
    setActiveIndex(0);
    window.setTimeout(() => inputRef.current?.focus(), 0);
  }, [open]);

  const items = useMemo<CommandItem[]>(() => {
    const base: CommandItem[] = [
      {
        id: 'nav-decks',
        label: 'Go to Decks & Flashcards',
        section: 'Navigate',
        icon: Layers,
        run: () => navigate('/decks'),
      },
      {
        id: 'nav-review',
        label: 'Start Spaced Repetition Review',
        section: 'Navigate',
        icon: BookOpen,
        run: () => navigate('/review'),
      },
      {
        id: 'nav-feynman',
        label: 'Open Feynman Technique Studio',
        section: 'Navigate',
        icon: GraduationCap,
        run: () => navigate('/feynman'),
      },
      {
        id: 'nav-cram',
        label: 'Open Cram Mode (exam prep)',
        section: 'Navigate',
        icon: Timer,
        run: () => navigate('/cram'),
      },
      {
        id: 'nav-pomodoro',
        label: 'Open Pomodoro Timer',
        section: 'Navigate',
        icon: Clock,
        run: () => navigate('/pomodoro'),
      },
      {
        id: 'nav-stats',
        label: 'View Progress & Stats',
        section: 'Navigate',
        icon: BarChart3,
        run: () => navigate('/stats'),
      },
      {
        id: 'nav-groups',
        label: 'Open Study Groups',
        section: 'Navigate',
        icon: Users,
        run: () => navigate('/groups'),
      },
      {
        id: 'act-timer',
        label: timer.isRunning ? 'Pause Pomodoro timer' : 'Start Pomodoro timer',
        section: 'Actions',
        icon: timer.isRunning ? Pause : Play,
        run: () => timer.toggleStartPause(),
      },
      {
        id: 'act-sound',
        label:
          timer.ambientSound === 'off'
            ? 'Play Rain ambient sound'
            : `Mute ambient sound (${timer.ambientSound})`,
        section: 'Actions',
        icon: timer.ambientSound === 'off' ? CloudRain : VolumeX,
        run: () => timer.setAmbientSound(timer.ambientSound === 'off' ? 'rain' : 'off'),
      },
      {
        id: 'act-theme',
        label: theme === 'dark' ? 'Switch to Light Paper Mode' : 'Switch to Dark Study Mode',
        section: 'Actions',
        icon: theme === 'dark' ? Sun : Moon,
        run: () => toggleTheme(),
      },
      {
        id: 'act-shortcuts',
        label: 'Keyboard shortcuts & SM-2 guide',
        hint: '?',
        section: 'Actions',
        icon: HelpCircle,
        run: () => onOpenShortcuts(),
      },
    ];

    const deckItems: CommandItem[] = (decksQuery.data ?? []).map((deck) => ({
      id: `deck-${deck.id}`,
      label: `Focus review: ${deck.name}`,
      hint: `${deck.dueCount} due`,
      section: 'Decks',
      icon: BookOpen,
      run: () => {
        timer.startFocusForDeck(deck.id);
        navigate(`/review?deckId=${deck.id}`);
      },
    }));

    return [...base, ...deckItems];
  }, [decksQuery.data, navigate, onOpenShortcuts, theme, timer, toggleTheme]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return items;
    return items.filter(
      (item) =>
        item.label.toLowerCase().includes(q) || item.section.toLowerCase().includes(q),
    );
  }, [items, query]);

  useEffect(() => {
    setActiveIndex(0);
  }, [query]);

  if (!open) return null;

  function execute(item: CommandItem) {
    onClose();
    item.run();
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center bg-black/50 px-4 pt-[12vh] backdrop-blur-[2px]"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Command palette"
        className="w-full max-w-lg overflow-hidden rounded-2xl border border-[var(--color-border)] bg-[var(--color-surface-elevated)] shadow-2xl"
      >
        <div className="flex items-center gap-3 border-b border-[var(--color-border)] px-4 py-3">
          <Search className="h-4 w-4 text-[var(--color-ink-muted)] shrink-0" aria-hidden="true" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Escape') {
                e.preventDefault();
                onClose();
              } else if (e.key === 'ArrowDown') {
                e.preventDefault();
                setActiveIndex((i) => Math.min(filtered.length - 1, i + 1));
              } else if (e.key === 'ArrowUp') {
                e.preventDefault();
                setActiveIndex((i) => Math.max(0, i - 1));
              } else if (e.key === 'Enter' && filtered[activeIndex]) {
                e.preventDefault();
                execute(filtered[activeIndex]!);
              }
            }}
            placeholder="Jump to a deck, start Pomodoro, toggle dark mode..."
            aria-label="Search commands"
            className="w-full bg-transparent text-sm text-[var(--color-ink)] placeholder:text-[var(--color-ink-muted)] focus:outline-none"
          />
          <kbd className="rounded bg-[var(--color-surface-subtle)] px-1.5 py-0.5 font-mono text-[11px] text-[var(--color-ink-muted)]">
            Esc
          </kbd>
        </div>

        <ul className="max-h-80 overflow-y-auto p-2">
          {filtered.length === 0 ? (
            <li className="px-3 py-6 text-center text-sm text-[var(--color-ink-muted)]">
              No matching commands or decks.
            </li>
          ) : (
            filtered.map((item, idx) => {
              const Icon = item.icon;
              const active = idx === activeIndex;
              return (
                <li key={item.id}>
                  <button
                    type="button"
                    onMouseEnter={() => setActiveIndex(idx)}
                    onClick={() => execute(item)}
                    className={`flex min-h-[42px] w-full items-center justify-between gap-3 rounded-xl px-3 py-2 text-left text-sm transition-colors cursor-pointer ${
                      active
                        ? 'bg-[var(--color-accent-soft)] text-[var(--color-accent)] font-medium'
                        : 'text-[var(--color-ink)] hover:bg-[var(--color-surface-subtle)]'
                    }`}
                  >
                    <span className="flex items-center gap-2.5 min-w-0">
                      <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                      <span className="truncate">{item.label}</span>
                    </span>
                    <span className="shrink-0 text-[11px] text-[var(--color-ink-muted)]">
                      {item.hint ?? item.section}
                    </span>
                  </button>
                </li>
              );
            })
          )}
        </ul>
      </div>
    </div>
  );
}
