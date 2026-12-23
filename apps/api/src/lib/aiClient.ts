import {
  feynmanAiPayloadSchema,
  generatedDocumentCardsSchema,
  type AiProvider,
  type AiTutorLanguage,
  type AiTutorMode,
  type FeynmanReviewResponse,
  type GeneratedDocumentCards,
} from '@study-planner/shared';

export interface CardTutorPromptInput {
  deckName: string;
  front: string;
  back: string;
  mode: AiTutorMode;
  language: AiTutorLanguage;
}

export interface AiClientConfig {
  geminiApiKey?: string;
  geminiModel?: string;
  groqApiKey?: string;
  groqModel?: string;
  timeoutMs?: number;
  fetchImpl?: typeof fetch;
}

export interface AiCompletionResult {
  content: string;
  provider: AiProvider;
}

const DEFAULT_GEMINI_MODEL = 'gemini-2.5-flash';
const DEFAULT_GROQ_MODEL = 'llama-3.3-70b-versatile';
const DEFAULT_TIMEOUT_MS = 12_000;

export function buildCardTutorPrompt(input: CardTutorPromptInput): {
  system: string;
  user: string;
} {
  const languageDirective =
    input.language === 'tl'
      ? 'Respond in clear, natural Taglish (conversational Filipino + English technical terms) suitable for a Filipino student.'
      : 'Respond in clear, concise English.';

  const modeDirective =
    input.mode === 'mnemonic'
      ? 'Create one memorable mnemonic, acronym, vivid mental image, or word association so the student will never forget the answer. Briefly explain how the hook maps back to the answer.'
      : input.mode === 'example'
        ? 'Give one concrete, memorable real-world example or short analogy that makes this concept click immediately.'
        : 'Explain the concept behind this flashcard simply and clearly in plain language, highlighting the core "why" or mental model.';

  const system = [
    'You are Lirip AI Tutor, a calm, accurate spaced-repetition study coach.',
    languageDirective,
    'Keep the response focused and scannable: maximum 120 words, short paragraphs or 2-3 bullet points using simple Markdown (**bold**, `code`, or `- ` bullets).',
    'Never invent facts. Do not add filler greetings like "Sure!" or "Great question!". Jump straight into the explanation.',
  ].join(' ');

  const user = [
    `Deck: ${input.deckName}`,
    `Card front: ${input.front}`,
    `Card back: ${input.back}`,
    `Task: ${modeDirective}`,
  ].join('\n');

  return { system, user };
}

async function callGemini(params: {
  apiKey: string;
  model: string;
  system: string;
  user: string;
  timeoutMs: number;
  fetchImpl: typeof fetch;
  jsonMode?: boolean;
  maxOutputTokens?: number;
}): Promise<string> {
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
    params.model,
  )}:generateContent?key=${encodeURIComponent(params.apiKey)}`;

  const generationConfig: Record<string, unknown> = {
    temperature: params.jsonMode ? 0.3 : 0.4,
    maxOutputTokens: params.maxOutputTokens ?? 320,
  };
  if (params.jsonMode) {
    generationConfig.responseMimeType = 'application/json';
  }

  const response = await params.fetchImpl(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    signal: AbortSignal.timeout(params.timeoutMs),
    body: JSON.stringify({
      systemInstruction: {
        parts: [{ text: params.system }],
      },
      contents: [
        {
          role: 'user',
          parts: [{ text: params.user }],
        },
      ],
      generationConfig,
    }),
  });

  if (!response.ok) {
    throw new Error(`Gemini API failed (${response.status})`);
  }

  const data = (await response.json()) as {
    candidates?: Array<{
      content?: {
        parts?: Array<{ text?: string }>;
      };
    }>;
  };

  const text = data.candidates?.[0]?.content?.parts
    ?.map((part) => part.text ?? '')
    .join('')
    .trim();

  if (!text) {
    throw new Error('Gemini API returned an empty response');
  }

  return text;
}

async function callGroq(params: {
  apiKey: string;
  model: string;
  system: string;
  user: string;
  timeoutMs: number;
  fetchImpl: typeof fetch;
  jsonMode?: boolean;
  maxTokens?: number;
}): Promise<string> {
  const body: Record<string, unknown> = {
    model: params.model,
    temperature: params.jsonMode ? 0.3 : 0.4,
    max_tokens: params.maxTokens ?? 320,
    messages: [
      { role: 'system', content: params.system },
      { role: 'user', content: params.user },
    ],
  };
  if (params.jsonMode) {
    body.response_format = { type: 'json_object' };
  }

  const response = await params.fetchImpl('https://api.groq.com/openai/v1/chat/completions', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${params.apiKey}`,
    },
    signal: AbortSignal.timeout(params.timeoutMs),
    body: JSON.stringify(body),
  });

  if (!response.ok) {
    throw new Error(`Groq API failed (${response.status})`);
  }

  const data = (await response.json()) as {
    choices?: Array<{
      message?: { content?: string | null };
    }>;
  };

  const text = data.choices?.[0]?.message?.content?.trim();
  if (!text) {
    throw new Error('Groq API returned an empty response');
  }

  return text;
}

export async function generateCardTutorCompletion(
  input: CardTutorPromptInput,
  config: AiClientConfig,
): Promise<AiCompletionResult> {
  const fetchImpl = config.fetchImpl ?? fetch;
  const timeoutMs = config.timeoutMs ?? DEFAULT_TIMEOUT_MS;
  const { system, user } = buildCardTutorPrompt(input);
  const errors: string[] = [];

  if (config.geminiApiKey) {
    try {
      const content = await callGemini({
        apiKey: config.geminiApiKey,
        model: config.geminiModel ?? DEFAULT_GEMINI_MODEL,
        system,
        user,
        timeoutMs,
        fetchImpl,
      });
      return { content, provider: 'gemini' };
    } catch (err) {
      errors.push(err instanceof Error ? err.message : 'Gemini request failed');
    }
  }

  if (config.groqApiKey) {
    try {
      const content = await callGroq({
        apiKey: config.groqApiKey,
        model: config.groqModel ?? DEFAULT_GROQ_MODEL,
        system,
        user,
        timeoutMs,
        fetchImpl,
      });
      return { content, provider: 'groq' };
    } catch (err) {
      errors.push(err instanceof Error ? err.message : 'Groq request failed');
    }
  }

  if (errors.length === 0) {
    throw new Error('No AI provider API key is configured');
  }

  throw new Error(`All configured AI providers failed: ${errors.join('; ')}`);
}

export interface DocumentCardGenerationInput {
  text: string;
  cardCount: number;
  language: AiTutorLanguage;
  documentName: string;
}

export interface GeneratedDocumentCard {
  front: string;
  back: string;
  tags: string[];
}

export interface DocumentCardGenerationResult {
  cards: GeneratedDocumentCard[];
  provider: AiProvider;
}

const MAX_AI_DOCUMENT_CHARS = 40_000;
const DEFAULT_DOCUMENT_TIMEOUT_MS = 30_000;

export function buildDocumentCardPrompt(input: DocumentCardGenerationInput): {
  system: string;
  user: string;
} {
  const languageDirective =
    input.language === 'tl'
      ? 'Write the front and back in clear, natural Taglish (conversational Filipino + English technical terms) suitable for a Filipino student.'
      : 'Write the front and back in clear, concise English.';

  const system = [
    'You are an expert flashcard author for a spaced-repetition study app.',
    'Create precise, self-contained cards from the supplied document text.',
    'Each front must be a concise question or prompt. Each back must answer it in 1-3 short sentences or a short bullet list.',
    'Do not invent information that is not in the document. Do not include citations, file names, or meta commentary.',
    'Return ONLY valid JSON matching the requested shape. No Markdown fences, no commentary.',
  ].join(' ');

  const text = input.text.slice(0, MAX_AI_DOCUMENT_CHARS);
  const user = [
    `Document: ${input.documentName}`,
    `Language: ${input.language === 'tl' ? 'Taglish' : 'English'}`,
    `Create up to ${input.cardCount} cards.`,
    languageDirective,
    'Return JSON shaped exactly like {"cards":[{"front":"...","back":"...","tags":["tag1"]}]}. Use 1-4 short lowercase tags per card.',
    '',
    text,
  ].join('\n');

  return { system, user };
}

function parseGeneratedCards(text: string, cardCount: number): GeneratedDocumentCard[] {
  const cleaned = text
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/```\s*$/i, '')
    .trim();
  const candidates = [cleaned];

  const objectStart = cleaned.indexOf('{');
  const objectEnd = cleaned.lastIndexOf('}');
  if (objectStart >= 0 && objectEnd > objectStart) {
    candidates.push(cleaned.slice(objectStart, objectEnd + 1));
  }

  const arrayStart = cleaned.indexOf('[');
  const arrayEnd = cleaned.lastIndexOf(']');
  if (arrayStart >= 0 && arrayEnd > arrayStart) {
    candidates.push(cleaned.slice(arrayStart, arrayEnd + 1));
  }

  for (const candidate of candidates) {
    try {
      const parsed: unknown = JSON.parse(candidate);
      const normalized: unknown = Array.isArray(parsed) ? { cards: parsed } : parsed;
      const result = generatedDocumentCardsSchema.safeParse(normalized);
      if (result.success) {
        return result.data.cards.slice(0, cardCount).map((card) => ({
          front: card.front,
          back: card.back,
          tags: card.tags,
        }));
      }
    } catch {
      // Try the next candidate.
    }
  }

  throw new Error('AI returned card data that could not be parsed');
}

export async function generateDocumentCards(
  input: DocumentCardGenerationInput,
  config: AiClientConfig,
): Promise<DocumentCardGenerationResult> {
  const fetchImpl = config.fetchImpl ?? fetch;
  const timeoutMs = config.timeoutMs ?? DEFAULT_DOCUMENT_TIMEOUT_MS;
  const { system, user } = buildDocumentCardPrompt(input);
  const errors: string[] = [];

  if (config.geminiApiKey) {
    try {
      const content = await callGemini({
        apiKey: config.geminiApiKey ?? '',
        model: config.geminiModel ?? DEFAULT_GEMINI_MODEL,
        system,
        user,
        timeoutMs,
        fetchImpl,
        jsonMode: true,
        maxOutputTokens: 12000,
      });
      return { cards: parseGeneratedCards(content, input.cardCount), provider: 'gemini' };
    } catch (err) {
      errors.push(err instanceof Error ? err.message : 'Gemini request failed');
    }
  }

  if (config.groqApiKey) {
    try {
      const content = await callGroq({
        apiKey: config.groqApiKey ?? '',
        model: config.groqModel ?? DEFAULT_GROQ_MODEL,
        system,
        user,
        timeoutMs,
        fetchImpl,
        jsonMode: true,
        maxTokens: 12000,
      });
      return { cards: parseGeneratedCards(content, input.cardCount), provider: 'groq' };
    } catch (err) {
      errors.push(err instanceof Error ? err.message : 'Groq request failed');
    }
  }

  if (errors.length === 0) {
    throw new Error('No AI provider API key is configured');
  }

  throw new Error(`All configured AI providers failed: ${errors.join('; ')}`);
}

export interface DocumentSummaryInput {
  text: string;
  language: AiTutorLanguage;
  documentName: string;
}

export interface DocumentSummaryResult {
  summary: string;
  provider: AiProvider;
}

const MAX_AI_SUMMARY_CHARS = 16_000;
const DEFAULT_SUMMARY_TIMEOUT_MS = 45_000;

export function buildDocumentSummaryPrompt(input: DocumentSummaryInput): {
  system: string;
  user: string;
} {
  const languageDirective =
    input.language === 'tl'
      ? 'Write the summary in clear, natural Taglish (conversational Filipino + English technical terms) suitable for a Filipino student.'
      : 'Write the summary in clear, concise English.';

  const system = [
    'You are a precise instructional summarizer for a flashcard study app.',
    'Summarize the supplied lesson or document. Preserve key concepts, definitions, examples, and important facts.',
    'Skip standalone glossary entries unless they are central to the lesson. Do not invent information, citations, file names, or meta commentary.',
    'Return only the summary, no headings like "Summary" and no commentary.',
  ].join(' ');

  const text = input.text.slice(0, MAX_AI_SUMMARY_CHARS);
  const user = [
    `Document: ${input.documentName}`,
    `Language: ${input.language === 'tl' ? 'Taglish' : 'English'}`,
    languageDirective,
    'Create a concise lesson summary that can be used to generate flashcards. Aim for roughly 800-1,500 words or up to 12,000 characters, depending on the source. Use clear paragraphs; do not use bullet-only output.',
    '',
    text,
  ].join('\n');

  return { system, user };
}

export async function summarizeDocumentText(
  input: DocumentSummaryInput,
  config: AiClientConfig,
): Promise<DocumentSummaryResult> {
  const fetchImpl = config.fetchImpl ?? fetch;
  const timeoutMs = config.timeoutMs ?? DEFAULT_SUMMARY_TIMEOUT_MS;
  const { system, user } = buildDocumentSummaryPrompt(input);
  const errors: string[] = [];

  if (config.geminiApiKey) {
    try {
      const content = await callGemini({
        apiKey: config.geminiApiKey,
        model: config.geminiModel ?? DEFAULT_GEMINI_MODEL,
        system,
        user,
        timeoutMs,
        fetchImpl,
        maxOutputTokens: 8000,
      });
      return { summary: content.trim(), provider: 'gemini' };
    } catch (err) {
      errors.push(err instanceof Error ? err.message : 'Gemini request failed');
    }
  }

  if (config.groqApiKey) {
    try {
      const content = await callGroq({
        apiKey: config.groqApiKey,
        model: config.groqModel ?? DEFAULT_GROQ_MODEL,
        system,
        user,
        timeoutMs,
        fetchImpl,
        maxTokens: 8000,
      });
      return { summary: content.trim(), provider: 'groq' };
    } catch (err) {
      errors.push(err instanceof Error ? err.message : 'Groq request failed');
    }
  }

  if (errors.length === 0) {
    throw new Error('No AI provider API key is configured');
  }

  throw new Error(`All configured AI providers failed: ${errors.join('; ')}`);
}

export interface FeynmanPromptInput {
  topic: string;
  explanation: string;
  referenceAnswer?: string;
  language: AiTutorLanguage;
}

export function buildFeynmanPrompt(input: FeynmanPromptInput): {
  system: string;
  user: string;
} {
  const languageDirective =
    input.language === 'tl'
      ? 'Write all feedback fields (verdict, strengths, gaps, simplifiedVersion, and suggestedCards) in clear, natural Taglish (conversational Filipino + English technical terms).'
      : 'Write all feedback fields in clear, concise English.';

  const system = [
    'You are Lirip Feynman Coach — an encouraging, rigorous study coach evaluating a student explanation using the Feynman Technique (explain simply as if teaching a 12-year-old).',
    languageDirective,
    'Return ONLY valid JSON matching this exact shape:',
    '{"score":0-100,"verdict":"short 1-sentence verdict","strengths":["1-3 short items"],"gaps":["1-3 missing concepts or accuracy flaws"],"jargonToSimplify":["up to 5 complex words used by student"],"simplifiedVersion":"clear 2-4 sentence ELI12 explanation using simple Markdown","suggestedCards":[{"front":"question targeting a gap","back":"concise answer","tags":["feynman"]}]}',
    'Be honest with the score: 85-100 only if accurate, simple, and free of unexplained jargon.',
  ].join(' ');

  const userLines = [
    `Concept / Topic: ${input.topic}`,
    `Student explanation: ${input.explanation}`,
  ];
  if (input.referenceAnswer) {
    userLines.push(`Reference answer / ground truth: ${input.referenceAnswer}`);
  }

  return { system, user: userLines.join('\n') };
}

function parseFeynmanJson(raw: string) {
  const cleaned = raw
    .trim()
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim();
  const parsed = JSON.parse(cleaned) as unknown;
  return feynmanAiPayloadSchema.parse(parsed);
}

export async function generateFeynmanFeedback(
  input: FeynmanPromptInput,
  config: AiClientConfig,
): Promise<FeynmanReviewResponse> {
  const fetchImpl = config.fetchImpl ?? fetch;
  const timeoutMs = config.timeoutMs ?? DEFAULT_TIMEOUT_MS;
  const { system, user } = buildFeynmanPrompt(input);
  const errors: string[] = [];

  if (config.geminiApiKey) {
    try {
      const raw = await callGemini({
        apiKey: config.geminiApiKey,
        model: config.geminiModel ?? DEFAULT_GEMINI_MODEL,
        system,
        user,
        timeoutMs,
        fetchImpl,
        jsonMode: true,
        maxOutputTokens: 700,
      });
      const payload = parseFeynmanJson(raw);
      return { ...payload, provider: 'gemini' };
    } catch (err) {
      errors.push(err instanceof Error ? err.message : 'Gemini Feynman request failed');
    }
  }

  if (config.groqApiKey) {
    try {
      const raw = await callGroq({
        apiKey: config.groqApiKey,
        model: config.groqModel ?? DEFAULT_GROQ_MODEL,
        system,
        user,
        timeoutMs,
        fetchImpl,
        jsonMode: true,
        maxTokens: 700,
      });
      const payload = parseFeynmanJson(raw);
      return { ...payload, provider: 'groq' };
    } catch (err) {
      errors.push(err instanceof Error ? err.message : 'Groq Feynman request failed');
    }
  }

  if (errors.length === 0) {
    throw new Error('No AI provider API key is configured');
  }

  throw new Error(`All configured AI providers failed: ${errors.join('; ')}`);
}

export class SlidingWindowRateLimiter {
  private readonly hits = new Map<string, number[]>();

  constructor(
    private readonly maxRequests: number,
    private readonly windowMs: number,
  ) {}

  consume(key: string, now = Date.now()): { allowed: boolean; retryAfterSeconds: number } {
    const cutoff = now - this.windowMs;
    const recent = (this.hits.get(key) ?? []).filter((ts) => ts > cutoff);

    if (recent.length >= this.maxRequests) {
      this.hits.set(key, recent);
      const oldest = recent[0] ?? now;
      const retryAfterSeconds = Math.max(1, Math.ceil((oldest + this.windowMs - now) / 1000));
      return { allowed: false, retryAfterSeconds };
    }

    recent.push(now);
    this.hits.set(key, recent);
    return { allowed: true, retryAfterSeconds: 0 };
  }
}
