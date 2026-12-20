/**
 * @module app
 *
 * Builds the Express application without starting it, so tests can drive it
 * with Supertest and `index.ts` can start it for real.
 *
 * Middleware order matters: security headers → CORS → body parsing → routes
 * → 404 → error handler. `/api/chat` also has a rate limit in front of it.
 */
import express, { type Express } from 'express';
import helmet from 'helmet';
import cors from 'cors';
import { rateLimit } from 'express-rate-limit';
import { env } from './config/env.js';
import { healthRouter } from './routes/health.js';
import { createChatRouter } from './routes/chat.js';
import type { AskClaude } from './ai/aiFallback.js';
import { notFound } from './middleware/notFound.js';
import { errorHandler } from './middleware/errorHandler.js';
import { HttpError } from './errors.js';

/** How many chat messages one visitor (one IP address) may send per minute. */
export const CHAT_LIMIT_PER_MINUTE = 30;

/** Settings tests can change. The app uses the defaults. */
export interface AppOptions {
  /** Chat messages allowed per IP address per minute. */
  chatLimitPerMinute?: number;
  /** Asks Claude when no entry answers. Left out or null: the AI fallback is off. */
  askClaude?: AskClaude | null;
}

/**
 * Creates a fully configured Express app.
 *
 * @param options - Optional settings. Tests use a small chat limit.
 * @returns The Express app, ready to `listen` or to pass to Supertest.
 */
export function createApp(options: AppOptions = {}): Express {
  const app = express();

  const chatLimiter = rateLimit({
    windowMs: 60_000,
    limit: options.chatLimitPerMinute ?? CHAT_LIMIT_PER_MINUTE,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    handler: (_req, _res, next) => {
      next(new HttpError(429, 'RATE_LIMITED', 'Too many messages. Wait a minute and try again.'));
    },
  });

  app.disable('x-powered-by');
  app.use(helmet());
  app.use(cors({ origin: env.CLIENT_ORIGIN }));
  app.use(express.json({ limit: '10kb' }));

  app.use('/api/health', healthRouter);
  app.use('/api/chat', chatLimiter, createChatRouter(options.askClaude ?? null));

  app.use(notFound);
  app.use(errorHandler);

  return app;
}
