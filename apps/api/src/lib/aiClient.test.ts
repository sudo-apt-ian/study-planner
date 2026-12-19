import { describe, expect, it, vi } from 'vitest';
import {
  SlidingWindowRateLimiter,
  buildCardTutorPrompt,
  generateCardTutorCompletion,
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
});
