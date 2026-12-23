import { describe, expect, it, vi } from 'vitest';
import {
  SlidingWindowRateLimiter,
  buildCardTutorPrompt,
  buildDocumentSummaryPrompt,
  generateCardTutorCompletion,
  generateFeynmanFeedback,
  summarizeDocumentText,
} from './aiClient.js';

const SAMPLE_CARD = {
  deckName: 'Full-Stack Web Fundamentals',
  front: 'What is the time complexity of binary search?',
  back: 'O(log n) — halves the search space each iteration.',
  mode: 'explain' as const,
  language: 'en' as const,
};

describe('aiClient', () => {
  it('builds English and Taglish prompts tailored to the requested tutor mode', () => {
    const enMnemonic = buildCardTutorPrompt({ ...SAMPLE_CARD, mode: 'mnemonic', language: 'en' });
    expect(enMnemonic.system).toContain('concise English');
    expect(enMnemonic.user).toContain('mnemonic');

    const tlExplain = buildCardTutorPrompt({ ...SAMPLE_CARD, mode: 'explain', language: 'tl' });
    expect(tlExplain.system).toContain('Taglish');
    expect(tlExplain.user).toContain(SAMPLE_CARD.front);
  });

  it('uses Gemini as primary provider when configured', async () => {
    const fetchMock = vi.fn<typeof fetch>().mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          candidates: [{ content: { parts: [{ text: 'Binary search cuts the sorted list in half each step.' }] } }],
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      ),
    );

    const result = await generateCardTutorCompletion(SAMPLE_CARD, {
      geminiApiKey: 'test-gemini-key',
      groqApiKey: 'test-groq-key',
      fetchImpl: fetchMock,
    });

    expect(result.provider).toBe('gemini');
    expect(result.content).toContain('Binary search');
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('automatically falls back to Groq when Gemini returns 429', async () => {
    const fetchMock = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(new Response('rate limited', { status: 429 }))
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            choices: [{ message: { content: 'Think of flipping a phone book in half every guess.' } }],
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        ),
      );

    const result = await generateCardTutorCompletion(SAMPLE_CARD, {
      geminiApiKey: 'test-gemini-key',
      groqApiKey: 'test-groq-key',
      fetchImpl: fetchMock,
    });

    expect(result.provider).toBe('groq');
    expect(result.content).toContain('phone book');
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it('uses Groq directly when only Groq is configured', async () => {
    const fetchMock = vi.fn<typeof fetch>().mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          choices: [{ message: { content: 'Halving n repeatedly takes log2(n) steps.' } }],
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      ),
    );

    const result = await generateCardTutorCompletion(SAMPLE_CARD, {
      groqApiKey: 'test-groq-key',
      fetchImpl: fetchMock,
    });

    expect(result.provider).toBe('groq');
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('throws a clear error when no provider keys are configured', async () => {
    await expect(generateCardTutorCompletion(SAMPLE_CARD, {})).rejects.toThrow(
      'No AI provider API key is configured',
    );
  });

  it('builds a summary prompt and uses Gemini for document summaries', async () => {
    const prompt = buildDocumentSummaryPrompt({
      text: 'A lesson about databases and indexes.',
      language: 'en',
      documentName: 'lesson.pdf',
    });
    expect(prompt.system).toContain('precise instructional summarizer');
    expect(prompt.user).toContain('lesson summary');

    const fetchMock = vi.fn<typeof fetch>().mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          candidates: [
            { content: { parts: [{ text: 'Databases organize data; indexes can speed lookups but add write cost.' }] } },
          ],
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      ),
    );

    const result = await summarizeDocumentText(
      {
        text: 'A lesson about databases and indexes.',
        language: 'en',
        documentName: 'lesson.pdf',
      },
      { geminiApiKey: 'test-gemini-key', fetchImpl: fetchMock },
    );

    expect(result.provider).toBe('gemini');
    expect(result.summary).toContain('indexes can speed lookups');
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('enforces sliding-window rate limits per user', () => {
    const limiter = new SlidingWindowRateLimiter(2, 60_000);
    expect(limiter.consume('u1', 1_000).allowed).toBe(true);
    expect(limiter.consume('u1', 2_000).allowed).toBe(true);

    const blocked = limiter.consume('u1', 3_000);
    expect(blocked.allowed).toBe(false);
    expect(blocked.retryAfterSeconds).toBe(58);

    // Separate user unaffected
    expect(limiter.consume('u2', 3_000).allowed).toBe(true);

    // Window expires after 60s
    expect(limiter.consume('u1', 62_000).allowed).toBe(true);
  });

  it('parses structured Feynman JSON from Gemini and falls back to Groq on failure', async () => {
    const feynmanPayload = {
      score: 84,
      verdict: 'Clear explanation with a strong analogy.',
      strengths: ['Simple dictionary analogy'],
      gaps: ['Mention the list must be sorted first'],
      jargonToSimplify: ['iteration'],
      simplifiedVersion: 'Binary search splits a sorted list in half each guess until you find the target.',
      suggestedCards: [
        {
          front: 'What precondition does binary search require?',
          back: 'The input collection must already be **sorted**.',
          tags: ['feynman', 'algorithms'],
        },
      ],
    };

    const fetchMock = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(new Response('server error', { status: 503 }))
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            choices: [{ message: { content: JSON.stringify(feynmanPayload) } }],
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        ),
      );

    const res = await generateFeynmanFeedback(
      {
        topic: 'Binary Search',
        explanation: 'It checks the middle like opening a dictionary and throws away half each iteration.',
        language: 'en',
      },
      {
        geminiApiKey: 'test-gemini',
        groqApiKey: 'test-groq',
        fetchImpl: fetchMock,
      },
    );

    expect(res.provider).toBe('groq');
    expect(res.score).toBe(84);
    expect(res.suggestedCards).toHaveLength(1);
    expect(res.gaps[0]).toContain('sorted');
  });
});
