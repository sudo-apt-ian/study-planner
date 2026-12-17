import type { ReactNode } from 'react';

export interface TypedAnswerResult {
  score: number; // 0..100
  isExact: boolean;
  tokens: Array<{ text: string; matched: boolean }>;
}

const CLOZE_REGEX = /\{\{(?:c\d+::)?([^}]+)\}\}/g;

export function stripClozeSyntax(text: string): string {
  return text.replace(CLOZE_REGEX, '$1');
}

export function hasClozeSyntax(text: string): boolean {
  return /\{\{(?:c\d+::)?[^}]+\}\}/.test(text);
}

function normalizeWord(word: string): string {
  return word.toLowerCase().replace(/^[^a-z0-9]+|[^a-z0-9]+$/gi, '');
}

export function compareTypedAnswer(typed: string, expectedRaw: string): TypedAnswerResult {
  const expectedClean = stripClozeSyntax(expectedRaw)
    .replace(/```[\s\S]*?```/g, (block) => block.replace(/```[a-z]*\n?|```/g, ''))
    .replace(/[*`#_-]+/g, ' ')
    .trim();

  const typedWords = typed
    .trim()
    .split(/\s+/)
    .map(normalizeWord)
    .filter(Boolean);
  const expectedWords = expectedClean.split(/\s+/).filter(Boolean);

  if (expectedWords.length === 0) {
    return { score: 100, isExact: true, tokens: [] };
  }

  const typedSet = new Set(typedWords);
  let matchedCount = 0;

  const tokens = expectedWords.map((word) => {
    const norm = normalizeWord(word);
    const matched = norm.length > 0 && typedSet.has(norm);
    if (matched) matchedCount += 1;
    return { text: word, matched };
  });

  const normalizedTyped = typedWords.join(' ');
  const normalizedExpected = expectedWords.map(normalizeWord).filter(Boolean).join(' ');
  const isExact = normalizedTyped.length > 0 && normalizedTyped === normalizedExpected;
  const score = isExact ? 100 : Math.round((matchedCount / expectedWords.length) * 100);

  return { score, isExact, tokens };
}

function renderInlineTokens(text: string, revealCloze: boolean, keyPrefix: string): ReactNode[] {
  const pattern = /(\{\{(?:c\d+::)?[^}]+\}\}|`[^`]+`|\*\*[^*]+\*\*|\*[^*]+\*)/g;
  const parts = text.split(pattern);

  return parts.filter(Boolean).map((part, idx) => {
    const key = `${keyPrefix}-${idx}`;

    if (part.startsWith('{{') && part.endsWith('}}')) {
      const inner = part.slice(2, -2).replace(/^c\d+::/, '');
      if (revealCloze) {
        return (
          <mark
            key={key}
            className="rounded-md bg-[var(--color-accent)] px-1.5 py-0.5 font-semibold text-white"
          >
            {inner}
          </mark>
        );
      }
      return (
        <span
          key={key}
          className="inline-block rounded-md border border-dashed border-[var(--color-accent)] bg-[var(--color-accent-soft)] px-2.5 py-0.5 font-mono text-sm font-semibold text-[var(--color-accent)]"
        >
          [ … ]
        </span>
      );
    }

    if (part.startsWith('`') && part.endsWith('`') && part.length > 2) {
      return (
        <code
          key={key}
          className="rounded bg-[var(--color-surface-subtle)] px-1.5 py-0.5 font-mono text-[0.85em] text-[var(--color-ink)]"
        >
          {part.slice(1, -1)}
        </code>
      );
    }

    if (part.startsWith('**') && part.endsWith('**') && part.length > 4) {
      return (
        <strong key={key} className="font-semibold">
          {part.slice(2, -2)}
        </strong>
      );
    }

    if (part.startsWith('*') && part.endsWith('*') && part.length > 2) {
      return (
        <em key={key} className="italic">
          {part.slice(1, -1)}
        </em>
      );
    }

    return <span key={key}>{part}</span>;
  });
}

export function RichCardText({
  text,
  revealCloze = false,
  className = '',
}: {
  text: string;
  revealCloze?: boolean;
  className?: string;
}) {
  // Split fenced code blocks ```...``` from regular prose
  const segments = text.split(/(```[\s\S]*?```)/g);

  return (
    <div className={`space-y-2.5 ${className}`}>
      {segments.filter(Boolean).map((segment, segIdx) => {
        if (segment.startsWith('```') && segment.endsWith('```')) {
          const code = segment.slice(3, -3).replace(/^[a-zA-Z0-9_-]+\r?\n/, '');
          return (
            <pre
              key={`code-${segIdx}`}
              className="mx-auto max-w-full overflow-x-auto rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)] p-3.5 text-left font-mono text-xs leading-relaxed text-[var(--color-ink)]"
            >
              <code>{code.trimEnd()}</code>
            </pre>
          );
        }

        const lines = segment.split(/\r?\n/);
        const listLines = lines.filter((l) => /^\s*[-*]\s+/.test(l));

        if (listLines.length > 0 && listLines.length === lines.filter((l) => l.trim()).length) {
          return (
            <ul
              key={`list-${segIdx}`}
              className="mx-auto inline-block list-disc pl-5 text-left space-y-1"
            >
              {lines
                .filter((l) => l.trim())
                .map((line, lineIdx) => (
                  <li key={`li-${lineIdx}`}>
                    {renderInlineTokens(
                      line.replace(/^\s*[-*]\s+/, ''),
                      revealCloze,
                      `${segIdx}-${lineIdx}`,
                    )}
                  </li>
                ))}
            </ul>
          );
        }

        return (
          <p key={`p-${segIdx}`} className="whitespace-pre-wrap break-words">
            {renderInlineTokens(segment.trim(), revealCloze, `${segIdx}`)}
          </p>
        );
      })}
    </div>
  );
}
