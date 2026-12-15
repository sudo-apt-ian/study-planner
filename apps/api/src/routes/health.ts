import { Router } from 'express';
import { query } from '../db/pool.js';

export const healthRouter = Router();

healthRouter.get('/health', (_req, res) => {
  res.json({
    status: 'ok',
    service: 'study-planner-api',
    timestamp: new Date().toISOString(),
  });
});

healthRouter.get('/health/db', async (_req, res) => {
  try {
    await query('SELECT 1');
    res.json({
      status: 'ok',
      database: 'connected',
      timestamp: new Date().toISOString(),
    });
  } catch (error) {
    res.status(503).json({
      status: 'error',
      database: 'unavailable',
      message: error instanceof Error ? error.message : 'Database connection failed',
      timestamp: new Date().toISOString(),
    });
  }
});
