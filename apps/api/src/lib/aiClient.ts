import type { AiProvider, AiTutorLanguage, AiTutorMode } from '@study-planner/shared';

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
}): Promise<string> {
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
    params.model,
  )}:generateContent?key=${encodeURIComponent(params.apiKey)}`;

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
      generationConfig: {
        temperature: 0.4,
        maxOutputTokens: 320,
      },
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
}): Promise<string> {
  const response = await params.fetchImpl('https://api.groq.com/openai/v1/chat/completions', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${params.apiKey}`,
    },
    signal: AbortSignal.timeout(params.timeoutMs),
    body: JSON.stringify({
      model: params.model,
      temperature: 0.4,
      max_tokens: 320,
      messages: [
        { role: 'system', content: params.system },
        { role: 'user', content: params.user },
      ],
    }),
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
