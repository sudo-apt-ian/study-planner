import type {
  AiExplainCardResponse,
  AiTutorLanguage,
  AiTutorMode,
} from '@study-planner/shared';
import { AlertTriangle, Brain, Lightbulb, Loader2, Sparkles, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { RichCardText } from '@/lib/cardText';
import { gsap, MOTION_CONDITIONS, useGSAP } from '@/lib/gsap';
import { useAiStatus, useExplainCard } from './aiApi';

interface CardTutorPanelProps {
  cardId: string;
}

const MODES: Array<{
  id: AiTutorMode;
  label: string;
  icon: typeof Sparkles;
}> = [
  { id: 'explain', label: 'Explain simply', icon: Sparkles },
  { id: 'mnemonic', label: 'Mnemonic', icon: Brain },
  { id: 'example', label: 'Example', icon: Lightbulb },
];

export function CardTutorPanel({ cardId }: CardTutorPanelProps) {
  const aiStatus = useAiStatus();
  const explainMutation = useExplainCard();

  const [language, setLanguage] = useState<AiTutorLanguage>('en');
  const [activeMode, setActiveMode] = useState<AiTutorMode | null>(null);
  const [cache, setCache] = useState<Record<string, AiExplainCardResponse>>({});
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const panelRef = useRef<HTMLDivElement>(null);

  // Reset active pane when moving to a new card
  useEffect(() => {
    setActiveMode(null);
    setErrorMsg(null);
  }, [cardId]);

  const activeKey = activeMode ? `${cardId}:${activeMode}:${language}` : null;
  const activeResult = activeKey ? cache[activeKey] ?? null : null;

  useGSAP(
    () => {
      if (!activeResult) return;
      const mm = gsap.matchMedia();
      mm.add(MOTION_CONDITIONS, (ctx) => {
        if (ctx.conditions?.reduceMotion) return;
        gsap.fromTo(
          '.ai-tutor-answer',
          { y: 8, opacity: 0 },
          { y: 0, opacity: 1, duration: 0.26, ease: 'power2.out', clearProps: 'transform,opacity' },
        );
      });
    },
    { scope: panelRef, dependencies: [activeKey, Boolean(activeResult)] },
  );

  if (aiStatus.isLoading) return null;

    if (!aiStatus.data?.enabled) {
      return (
        <div
          role="status"
          className="flex items-start gap-2.5 rounded-2xl border border-[var(--color-border)] bg-[var(--color-surface-elevated)] p-3.5 text-xs text-[var(--color-ink-muted)]"
        >
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-[var(--color-warning)]" aria-hidden="true" />
          <div>
            <p className="font-semibold text-[var(--color-ink)]">AI Tutor is not configured</p>
            <p className="mt-1">
              This server has no AI key set. Add <code className="font-mono">GEMINI_API_KEY</code> or{' '}
              <code className="font-mono">GROQ_API_KEY</code> to the API environment and restart/redeploy to enable explanations, mnemonics, and examples.
            </p>
          </div>
        </div>
      );
    }

  async function requestTutor(mode: AiTutorMode, nextLanguage: AiTutorLanguage) {
    setActiveMode(mode);
    setErrorMsg(null);

    const key = `${cardId}:${mode}:${nextLanguage}`;
    if (cache[key]) return;

    try {
      const response = await explainMutation.mutateAsync({
        cardId,
        mode,
        language: nextLanguage,
      });
      setCache((prev) => ({ ...prev, [key]: response }));
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'AI Tutor could not respond right now. Try again.',
      );
    }
  }

  function handleLanguageToggle(nextLang: AiTutorLanguage) {
    if (nextLang === language) return;
    setLanguage(nextLang);
    if (activeMode) {
      void requestTutor(activeMode, nextLang);
    }
  }

  return (
    <div
      ref={panelRef}
      className="rounded-2xl border border-[var(--color-border)] bg-[var(--color-surface-elevated)] p-3.5 sm:p-4 space-y-3"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="inline-flex items-center gap-1.5 pr-1 text-xs font-semibold text-[var(--color-ink-muted)]">
            <Sparkles className="h-3.5 w-3.5 text-[var(--color-accent)]" aria-hidden="true" />
            AI Tutor
          </span>
          {MODES.map(({ id, label, icon: Icon }) => {
            const selected = activeMode === id;
            return (
              <button
                key={id}
                type="button"
                disabled={explainMutation.isPending}
                aria-pressed={selected}
                onClick={() => void requestTutor(id, language)}
                className={`inline-flex min-h-[44px] items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-colors cursor-pointer disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-accent)] ${
                  selected
                    ? 'border-[var(--color-accent)] bg-[var(--color-accent-soft)] text-[var(--color-accent)] font-semibold'
                    : 'border-[var(--color-border)] bg-[var(--color-surface)] text-[var(--color-ink)] hover:border-[var(--color-accent)]/50'
                }`}
              >
                <Icon className="h-3.5 w-3.5" aria-hidden="true" />
                {label}
              </button>
            );
          })}
        </div>

        <div
          role="group"
          aria-label="AI Tutor language"
          className="inline-flex rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)] p-0.5 text-[11px] font-semibold"
        >
          <button
            type="button"
            onClick={() => handleLanguageToggle('en')}
            className={`min-h-[44px] rounded-md px-2 py-1 transition-colors cursor-pointer ${
              language === 'en'
                ? 'bg-[var(--color-surface-elevated)] text-[var(--color-ink)] shadow-xs'
                : 'text-[var(--color-ink-muted)] hover:text-[var(--color-ink)]'
            }`}
          >
            EN
          </button>
          <button
            type="button"
            onClick={() => handleLanguageToggle('tl')}
            className={`min-h-[44px] rounded-md px-2 py-1 transition-colors cursor-pointer ${
              language === 'tl'
                ? 'bg-[var(--color-surface-elevated)] text-[var(--color-ink)] shadow-xs'
                : 'text-[var(--color-ink-muted)] hover:text-[var(--color-ink)]'
            }`}
          >
            Taglish
          </button>
        </div>
      </div>

      {explainMutation.isPending && !activeResult && (
        <div className="flex items-center gap-2 rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)] px-3.5 py-3 text-xs text-[var(--color-ink-muted)]">
          <Loader2 className="h-4 w-4 animate-spin text-[var(--color-accent)]" aria-hidden="true" />
          Generating {activeMode === 'mnemonic' ? 'a memory hook' : activeMode === 'example' ? 'an example' : 'an explanation'}...
        </div>
      )}

      {errorMsg && (
        <div
          role="alert"
          className="rounded-xl border border-[var(--color-danger-border)] bg-[var(--color-danger-soft)] px-3.5 py-2.5 text-xs text-[var(--color-danger)]"
        >
          {errorMsg}
        </div>
      )}

      {activeResult && (
        <div className="ai-tutor-answer rounded-xl border border-[var(--color-accent)]/25 bg-[var(--color-surface)] p-3.5 sm:p-4 space-y-2">
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-[var(--color-accent)]">
              {activeResult.mode === 'mnemonic'
                ? 'Memory hook'
                : activeResult.mode === 'example'
                  ? 'Real-world example'
                  : 'Simple explanation'}
              <span className="rounded-full bg-[var(--color-accent-soft)] px-2 py-0.5 font-mono text-[10px] font-medium normal-case">
                {activeResult.provider === 'gemini' ? 'Gemini' : 'Groq'}
              </span>
            </span>
            <button
              type="button"
              onClick={() => setActiveMode(null)}
              aria-label="Hide AI explanation"
              className="flex h-7 w-7 items-center justify-center rounded-md text-[var(--color-ink-muted)] hover:bg-[var(--color-surface-subtle)] hover:text-[var(--color-ink)] cursor-pointer"
            >
              <X className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </div>
          <RichCardText
            text={activeResult.content}
            revealCloze
            className="text-sm leading-relaxed text-[var(--color-ink)]"
          />
        </div>
      )}
    </div>
  );
}
