import {
  analyzeFeynmanLocally,
  explainCardSchema,
  feynmanReviewSchema,
  type AiExplainCardResponse,
  type AiStatusResponse,
  type ExplainCardInput,
  type FeynmanReviewInput,
} from '@study-planner/shared';
import { Router } from 'express';
import { env } from '../config/env.js';
import { query } from '../db/pool.js';
import {
  SlidingWindowRateLimiter,
  generateCardTutorCompletion,
  generateFeynmanFeedback,
} from '../lib/aiClient.js';
import { requireAuth } from '../middleware/auth.js';
import { AppError } from '../middleware/errorHandler.js';
import { validateBody } from '../middleware/validate.js';

interface OwnedCardRow {
  id: string;
  front: string;
  back: string;
  deck_name: string;
}

const tutorRateLimiter = new SlidingWindowRateLimiter(20, 10 * 60_000);

export const aiRouter = Router();

aiRouter.use(requireAuth);

aiRouter.get('/status', (_req, res) => {
  const payload: AiStatusResponse = {
    enabled: env.AI_ENABLED,
    providers: env.AI_PROVIDERS,
  };
  res.json(payload);
});

aiRouter.post('/explain-card', validateBody(explainCardSchema), async (req, res) => {
  if (!env.AI_ENABLED) {
    throw new AppError(
      503,
      'AI_NOT_CONFIGURED',
      'AI Tutor is not configured on this server yet. Add GEMINI_API_KEY or GROQ_API_KEY.',
    );
  }

  const limit = tutorRateLimiter.consume(req.user!.id);
  if (!limit.allowed) {
    res.setHeader('Retry-After', String(limit.retryAfterSeconds));
    throw new AppError(
      429,
      'RATE_LIMITED',
      `AI Tutor rate limit reached. Try again in ${limit.retryAfterSeconds}s.`,
    );
  }

  const { cardId, mode, language } = req.body as ExplainCardInput;

  const { rows } = await query<OwnedCardRow>(
    `SELECT c.id, c.front, c.back, d.name AS deck_name
     FROM cards c
     JOIN decks d ON d.id = c.deck_id
     WHERE c.id = $1 AND d.user_id = $2`,
    [cardId, req.user!.id],
  );

  const card = rows[0];
  if (!card) {
    throw new AppError(404, 'CARD_NOT_FOUND', 'Card not found');
  }

  try {
    const result = await generateCardTutorCompletion(
      {
        deckName: card.deck_name,
        front: card.front,
        back: card.back,
        mode,
        language,
      },
      {
        geminiApiKey: env.GEMINI_API_KEY,
        geminiModel: env.GEMINI_MODEL,
        groqApiKey: env.GROQ_API_KEY,
        groqModel: env.GROQ_MODEL,
      },
    );

    const payload: AiExplainCardResponse = {
      cardId: card.id,
      mode,
      language,
      content: result.content,
      provider: result.provider,
    };

    res.json(payload);
  } catch (err) {
    console.error('AI Tutor completion error:', err);
    throw new AppError(
      502,
      'AI_PROVIDER_ERROR',
      'AI Tutor is temporarily busy. Please try again in a moment.',
    );
  }
});

aiRouter.post('/feynman-review', validateBody(feynmanReviewSchema), async (req, res) => {
  const { topic, explanation, cardId, referenceAnswer, language } = req.body as FeynmanReviewInput;

  let resolvedTopic = topic;
  let resolvedReference = referenceAnswer;

  if (cardId) {
    const { rows } = await query<OwnedCardRow>(
      `SELECT c.id, c.front, c.back, d.name AS deck_name
       FROM cards c
       JOIN decks d ON d.id = c.deck_id
       WHERE c.id = $1 AND d.user_id = $2`,
      [cardId, req.user!.id],
    );
    const card = rows[0];
    if (!card) {
      throw new AppError(404, 'CARD_NOT_FOUND', 'Card not found');
    }
    if (!resolvedReference) {
      resolvedReference = card.back;
    }
    if (!resolvedTopic.trim()) {
      resolvedTopic = card.front;
    }
  }

  if (env.AI_ENABLED) {
    const limit = tutorRateLimiter.consume(req.user!.id);
    if (!limit.allowed) {
      res.setHeader('Retry-After', String(limit.retryAfterSeconds));
      throw new AppError(
        429,
        'RATE_LIMITED',
        `AI Feynman Coach rate limit reached. Try again in ${limit.retryAfterSeconds}s.`,
      );
    }

    try {
      const result = await generateFeynmanFeedback(
        {
          topic: resolvedTopic,
          explanation,
          referenceAnswer: resolvedReference,
          language,
        },
        {
          geminiApiKey: env.GEMINI_API_KEY,
          geminiModel: env.GEMINI_MODEL,
          groqApiKey: env.GROQ_API_KEY,
          groqModel: env.GROQ_MODEL,
        },
      );
      res.json(result);
      return;
    } catch (err) {
      console.error('AI Feynman Coach error (falling back to local analyzer):', err);
    }
  }

  const localResult = analyzeFeynmanLocally({
    topic: resolvedTopic,
    explanation,
    referenceAnswer: resolvedReference,
    language,
  });
  res.json(localResult);
});
