import type { GeneratedDocumentCard } from './aiClient.js';

const MAX_BACK_CHARS = 3500;
const MIN_BLOCK_CHARS = 60;

function truncate(text: string, max: number): string {
  if (text.length <= max) return text;
  const slice = text.slice(0, max);
  const lastBreak = slice.lastIndexOf('\n\n');
  const lastSentence = Math.max(slice.lastIndexOf('. '), slice.lastIndexOf('! '), slice.lastIndexOf('? '));
  const cut = Math.max(lastBreak, lastSentence);
  return `${slice.slice(0, cut > 200 ? cut : max)}`.trim();
}

function isTopicLine(line: string): boolean {
  const trimmed = line.trim();
  if (
    !trimmed ||
    trimmed.startsWith('//') ||
    /^[-*•●]\s+/.test(trimmed) ||
    /^[)\]}'"`;,.]/.test(trimmed) ||
    /^[<>?$]/.test(trimmed)
  ) {
    return false;
  }
  if (/^[a-z]/.test(trimmed) && !/^(?:php|CodeIgniter|MySQL|SQL|JavaScript|HTML|CSS)/.test(trimmed)) {
    return false;
  }
  if (trimmed.length > 80 || /[.!?]$/.test(trimmed)) return false;
  if (/[(\[$]/.test(trimmed)) return false;
  if (trimmed.length < 40 && /[)\]]$/.test(trimmed)) return false;
  return trimmed.split(/\s+/).length <= 10;
}

function isHeadingLine(line: string): boolean {
  const trimmed = line.trim();
  if (trimmed.length === 0 || trimmed.length > 80) return false;
  if (/[.!?]$/.test(trimmed)) return false;
  return trimmed.split(/\s+/).length <= 10;
}

function splitHeadingBody(paragraph: string): string[] {
  const lines = paragraph.split('\n').map((line) => line.trim()).filter(Boolean);
  if (lines.length < 2 || !isHeadingLine(lines[0]!)) return [paragraph];
  return [`${lines[0]}\n${lines.slice(1).join('\n')}`];
}

const LIST_ITEM_PATTERN = /^(?:[-*•●]|\d+[.)])\s+/;

function groupListLines(lines: string[]): string[] {
  // Keep a bullet/numbered list together as one section. Splitting each bullet
  // produces unusable cards when PDF extraction breaks a bullet across lines.
  return [lines.join('\n')];
}

const MAX_MERGE_CHARS = 3_000;
const MERGE_TARGET_CHARS = 600;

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

function topicScore(line: string): number {
  let score = 0;
  if (/^\d+[.)]\s+/.test(line)) score += 2;
  if (/^(?:Because|Since|When|If|It|This|That|These|Those|They|We|You|I)\b/.test(line)) {
    score -= 5;
  }
  if (/^[A-Z]/.test(line)) score += 3;
  if (line.length >= 20) score += 2;
  if (line.includes(':')) score += 2;
  if (line.split(/\s+/).length <= 8) score += 1;
  return score;
}

function pickTopic(block: string): string {
  const lines = block.split('\n').map((line) => line.trim()).filter(Boolean);
  const numberedHeadings = lines.flatMap((line) =>
    line.match(/(\d+[.)]\s+[A-Z][^\n]{3,120}?:[^\n]{3,120})/g) ?? [],
  );
  const primary = [...lines, ...numberedHeadings]
    .map((line, index) => ({ line: line.trim(), index, score: topicScore(line.trim()) }))
    .filter((candidate) => isTopicLine(candidate.line));
  const pool = primary.length
    ? primary
    : lines.flatMap((line) =>
        line
          .split(/(?<=[.!?])\s+(?=[A-Z][^ ]*)/)
          .map((part) => part.trim())
          .filter(Boolean),
      ).map((line, index) => ({ line, index, score: topicScore(line) }));
  const best = pool.sort(
    (a, b) => b.score - a.score || a.index - b.index,
  )[0];
  return (best?.line ?? lines[0] ?? 'this topic')
    .replace(/^\d+[.)]\s+/, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 160) || 'this topic';
}

function mergeBlocks(blocks: string[]): string[] {
  const merged: string[] = [];
  let current = '';

  for (const block of blocks) {
    if (!current) {
      current = block;
      continue;
    }

    const blockIsHeading = isHeadingBlock(block);
    if (
      current.length < MERGE_TARGET_CHARS &&
      !(blockIsHeading && current.length >= 200) &&
      current.length + block.length <= MAX_MERGE_CHARS
    ) {
      current = `${current}\n\n${block}`;
    } else {
      merged.push(current.trim());
      current = block;
    }
  }

  if (current.trim()) merged.push(current.trim());
  return merged;
}

function absorbShortBlocks(blocks: string[]): string[] {
  const result: string[] = [];

  for (const block of blocks) {
    const previous = result[result.length - 1];
    if (block.length < 80 && previous && previous.length > 250) {
      result[result.length - 1] = `${previous}\n\n${block}`;
    } else {
      result.push(block);
    }
  }

  return result;
}

export function blocksFromText(text: string): string[] {
  const blocks: string[] = [];
  const rawParagraphs = text.split(/\n{2,}/);
  const paragraphs: string[] = [];

  let index = 0;
  while (index < rawParagraphs.length) {
    const current = rawParagraphs[index] ?? '';
    const next = rawParagraphs[index + 1];
    if (
      next &&
      isHeadingLine(current) &&
      !isHeadingLine(next) &&
      next.trim().length > 0
    ) {
      paragraphs.push(`${current}\n${next}`);
      index += 2;
      continue;
    }
    paragraphs.push(current);
    index += 1;
  }

  for (const rawParagraph of paragraphs) {
    const paragraph = splitHeadingBody(rawParagraph)[0]!;
    const lines = paragraph.split('\n').map((line) => line.trim()).filter(Boolean);
    if (lines.length === 0) continue;

    const listItems = lines.filter((line) => LIST_ITEM_PATTERN.test(line));
    if (listItems.length > 1) {
      for (const group of groupListLines(lines)) {
        const clean = group.replace(LIST_ITEM_PATTERN, '').trim();
        if (clean.length >= MIN_BLOCK_CHARS) blocks.push(clean);
      }
      continue;
    }

    if (paragraph.length >= MIN_BLOCK_CHARS) blocks.push(paragraph);
  }

  return blocks;
}

function fallbackBlocks(text: string): string[] {
  const sentences = text.match(/[^.!?]+[.!?]()?\s*/g)?.map((s) => s.trim()).filter(Boolean) ?? [];
  const blocks: string[] = [];
  let current = '';

  for (const sentence of sentences) {
    if ((current + ' ' + sentence).length > 900 && current) {
      blocks.push(current.trim());
      current = sentence;
    } else {
      current = current ? `${current} ${sentence}` : sentence;
    }
  }
  if (current.trim()) blocks.push(current.trim());

  return blocks.filter((block) => block.length >= MIN_BLOCK_CHARS);
}

export function generateLocalCards(
  text: string,
  cardCount: number,
): GeneratedDocumentCard[] {
  const rawBlocks = blocksFromText(text).length > 0 ? blocksFromText(text) : fallbackBlocks(text);
  const merged = rawBlocks.length >= 10 ? mergeBlocks(rawBlocks) : rawBlocks;
  const blocks = absorbShortBlocks(merged);
  const cards: GeneratedDocumentCard[] = [];
  const seen = new Set<string>();

  for (const block of blocks) {
    if (cards.length >= cardCount) break;
    const normalized = block.replace(/\s+/g, ' ').trim();
    if (normalized.length < MIN_BLOCK_CHARS) continue;

    const topic = pickTopic(block);
    const front = `What does the document say about ${topic}?`;
    const back = truncate(normalized, MAX_BACK_CHARS);
    const key = `${front}\u0000${back}`.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);

    const tag = topic
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 40);

    cards.push({
      front,
      back,
      tags: tag ? ['document', tag] : ['document'],
    });
  }

  return cards;
}