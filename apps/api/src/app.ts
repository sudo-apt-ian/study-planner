import { CSRF_HEADER_NAME } from '@study-planner/shared';
import cors from 'cors';
import express from 'express';
import helmet from 'helmet';
import { env } from './config/env.js';
import { csrfProtection } from './middleware/csrf.js';
import { AppError, errorHandler } from './middleware/errorHandler.js';
import { aiRouter } from './routes/ai.js';
import { adminRouter } from './routes/admin.js';
import { authRouter } from './routes/auth.js';
import { cardsRouter } from './routes/cards.js';
import { decksRouter } from './routes/decks.js';
import { groupsRouter } from './routes/groups.js';
import { healthRouter } from './routes/health.js';
import { notificationsRouter } from './routes/notifications.js';
import { reviewsRouter } from './routes/reviews.js';
import { sessionsRouter } from './routes/sessions.js';
import { statsRouter } from './routes/stats.js';

export function createApp() {
  const app = express();

  app.use(helmet());
  app.use(
    cors({
      origin: (origin, callback) => {
        if (!origin || env.ALLOWED_ORIGINS.includes(origin)) {
          callback(null, true);
          return;
        }
        callback(null, false);
      },
      credentials: true,
      allowedHeaders: ['Content-Type', CSRF_HEADER_NAME],
    }),
  );
  app.use(express.json({ limit: '2mb' }));
  app.use('/api', csrfProtection);

  app.use('/api', healthRouter);
  app.use('/api/ai', aiRouter);
  app.use('/api/auth', authRouter);
  app.use('/api/admin', adminRouter);
  app.use('/api/decks', decksRouter);
app.use('/api/groups', groupsRouter);
  app.use('/api/cards', cardsRouter);
  app.use('/api/notifications', notificationsRouter);
  app.use('/api/reviews', reviewsRouter);
  app.use('/api/sessions', sessionsRouter);
  app.use('/api/stats', statsRouter);

  app.use((_req, _res, next) => {
    next(new AppError(404, 'NOT_FOUND', 'Route not found'));
  });

  app.use(errorHandler);

  return app;
}

export default createApp();
