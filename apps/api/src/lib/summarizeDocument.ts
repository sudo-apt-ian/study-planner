const DEFAULT_SUMMARY_TARGET_CHARS = 12_000;
const MIN_SUMMARY_CHARS = 1_200;
const MIN_BLOCK_CHARS = 80;
const MAX_SUMMARY_BLOCK_CHARS = 1_200;

const STOPWORDS = new Set([
  'about',
  'above',
  'after',
  'again',
  'against',
  'all',
  'also',
  'because',
  'before',
  'being',
  'between',
  'both',
  'can',
  'could',
  'did',
  'do',
  'doing',
  'down',
  'during',
  'each',
  'few',
  'for',
  'from',
  'further',
  'has',
  'have',
  'having',
  'he',
  'her',
  'here',
  'hers',
  'herself',
  'him',
  'himself',
  'his',
  'how',
  'i',
  'if',
  'in',
  'into',
  'is',
  'it',
  'its',
  'itself',
  'just',
  'me',
  'more',
  'most',
  'my',
  'myself',
  'no',
  'nor',
  'not',
  'now',
  'of',
  'on',
  'once',
  'only',
  'or',
  'other',
  'our',
  'ours',
  'ourselves',
  'out',
  'over',
  'own',
  'same',
  'she',
  'should',
  'so',
  'some',
  'such',
  'than',
  'that',
  'the',
  'their',
  'theirs',
  'them',
  'themselves',
  'then',
  'there',
  'these',
  'they',
  'this',
  'those',
  'through',
  'to',
  'too',
  'under',
  'until',
  'up',
  'very',
  'was',
  'we',
  'were',
  'what',
  'when',
  'where',
  'which',
  'while',
  'who',
  'whom',
  'why',
  'will',
  'with',
  'would',
  'you',
  'your',
  'yours',
  'yourself',
  'yourselves',
]);

function tokenize(text: string): string[] {
  return (text.toLowerCase().match(/[a-z][a-z0-9'-]{2,}/g) ?? []).filter(
    (word) => !STOPWORDS.has(word),
  );
}

function isHeadingBlock(block: string): boolean {
  const lines = block.split('\n').map((line) => line.trim()).filter(Boolean);
  if (lines.length === 0) return false;
  const firstLine = lines[0] ?? '';
  const singleLine =
    lines.length === 1 &&
    firstLine.length <= 100 &&
    !/[.!?]$/.test(firstLine) &&
    firstLine.split(/\s+/).length <= 12;
  if (singleLine) return true;
  if (lines.length < 2) return false;
  return (
    firstLine.length <= 100 &&
    !/[.!?]$/.test(firstLine) &&
    firstLine.split(/\s+/).length <= 12
  );
}

function looksLikeGlossary(block: string): boolean {
  const lines = block.split('\n').map((line) => line.trim()).filter(Boolean);
  if (lines.length === 0) return false;

  const compact = lines.join(' ');
  if (compact.length > 900) return false;

  const entry = /^(?:[-*•]|\d+[.)])?\s*[^:\n]{2,100}\s*(?::|–|—)\s*\S/;
  return lines.every((line) => entry.test(line));
}

function splitSentences(text: string): string[] {
  return (text.match(/[^.!?]+[.!?]+(?:\s|$)|[^.!?]+$/g) ?? [])
    .map((sentence) => sentence.trim())
    .filter(Boolean);
}

function splitLongTextByWords(text: string, target: number): string[] {
  const words = text.split(/\s+/).filter(Boolean);
  const chunks: string[] = [];
  let current = '';
  for (const word of words) {
    if (current && current.length + word.length + 1 > target) {
      chunks.push(current);
      current = word;
    } else {
      current = current ? `${current} ${word}` : word;
    }
  }
  if (current) chunks.push(current);
  return chunks;
}

function splitLongParagraph(paragraph: string, target = MAX_SUMMARY_BLOCK_CHARS): string[] {
  const trimmed = paragraph.trim();
  if (!trimmed) return [];
  if (trimmed.length <= target) return [trimmed];

  const chunks: string[] = [];
  let current = '';
  for (const sentence of splitSentences(trimmed)) {
    if (sentence.length > target) {
      if (current) {
        chunks.push(current);
        current = '';
      }
      chunks.push(...splitLongTextByWords(sentence, target));
      continue;
    }
    if (current && current.length + sentence.length + 1 > target) {
      chunks.push(current);
      current = sentence;
    } else {
      current = current ? `${current} ${sentence}` : sentence;
    }
  }
  if (current) chunks.push(current);
  return chunks;
}

function isGlossaryHeading(line: string): boolean {
  return /^(?:glossary|terms|terminology|index|appendix)\s*:?\s*$/i.test(line);
}

function isGlossaryEntry(line: string): boolean {
  if (/^(?:[-*•●]|\d+[.)])\s+/.test(line)) return false;
  const entry = /^(?:[-*•]|\d+[.)])?\s*[^:\n]{2,100}\s*(?::|–|—)\s*\S/;
  return (
    line.length <= 600 &&
    entry.test(line) &&
    !/[.!?]\s+[A-Z][^.!?]{20,}/.test(line)
  );
}

function insertGlossaryBreaks(text: string): string {
  const lines = text.split('\n');
  const output: string[] = [];
  for (const line of lines) {
    const trimmed = line.trim();
    if (isGlossaryHeading(trimmed) || (trimmed && isGlossaryEntry(trimmed))) {
      output.push('', trimmed, '');
    } else {
      output.push(line);
    }
  }
  return output.join('\n');
}

function buildSummaryBlocks(text: string): string[] {
  const paragraphs = insertGlossaryBreaks(text)
    .split(/\n{2,}/)
    .map((paragraph) => paragraph.trim())
    .filter(Boolean);
  return paragraphs
      .flatMap((paragraph) => splitLongParagraph(paragraph))
      .filter(
        (block) =>
          block.replace(/\s+/g, ' ').trim().length >= MIN_BLOCK_CHARS ||
          isHeadingBlock(block),
      );
}

/**
 * Build a readable extractive summary from a PDF's text. It prefers longer,
 * term-dense lesson paragraphs and discounts short glossary-style entries, so
 * card generation does not turn a single multi-definition word into a card.
 */
export function createExtractiveSummary(
  text: string,
  maxChars = DEFAULT_SUMMARY_TARGET_CHARS,
): string {
  const cleaned = text.replace(/\r\n?/g, '\n').trim();
  if (cleaned.length <= maxChars) return cleaned;

  const blocks = buildSummaryBlocks(cleaned);
  if (blocks.length === 0) return cleaned;

  const documentFrequency = new Map<string, number>();
  for (const block of blocks) {
    for (const word of new Set(tokenize(block))) {
      documentFrequency.set(word, (documentFrequency.get(word) ?? 0) + 1);
    }
  }

  const totalBlocks = blocks.length;
  const scored = blocks.map((block, index) => {
    const normalized = block.replace(/\s+/g, ' ').trim();
    let score = 0;

    if (index === 0) score += 30;
    if (isHeadingBlock(block)) score += 40;
    if (looksLikeGlossary(block)) score -= 300;
    if (!isHeadingBlock(block) && normalized.length < 220) score -= 150;
    if (normalized.length > 2_500) score += 20;

    const uniqueTerms = new Set(tokenize(block));
    let termScore = 0;
    for (const term of uniqueTerms) {
      const frequency = documentFrequency.get(term) ?? 1;
      termScore += Math.log(totalBlocks / frequency);
    }
    score += Math.min(100, termScore * 0.8);

    if (/^[A-Z][^.!?]{20,160}[.!?]/.test(normalized)) score += 8;

    return { block, index, score };
  });

  const ranked = [...scored].sort(
    (a, b) => b.score - a.score || a.index - b.index,
  );
  const selected = new Set<number>([0]);
  let selectedChars = blocks[0]?.length ?? 0;

  for (const item of ranked) {
    if (selectedChars >= maxChars) break;
    if (selected.has(item.index)) continue;
    selected.add(item.index);
    selectedChars += item.block.length;
  }

  if (selectedChars < MIN_SUMMARY_CHARS) {
    for (const item of ranked) {
      if (selectedChars >= MIN_SUMMARY_CHARS) break;
      if (selected.has(item.index)) continue;
      selected.add(item.index);
      selectedChars += item.block.length;
    }
  }

  const summary = scored
    .filter((item) => selected.has(item.index))
    .sort((a, b) => a.index - b.index)
    .map((item) => item.block)
    .join('\n\n')
    .trim();

  if (summary.length < MIN_SUMMARY_CHARS && blocks.length > 1) {
    return blocks.slice(0, Math.min(3, blocks.length)).join('\n\n').trim();
  }

  return summary;
}