/**
 * @module app
 *
 * Builds the Express application without starting it, so tests can drive it
 * with Supertest and `index.ts` can start it for real.
 *
 * Middleware order matters: security headers → CORS → body parsing → rate
 * limiting → routes → 404 → error handler.
 */
import express, { type Express } from 'express';
import helmet from 'helmet';
import cors from 'cors';
import { rateLimit } from 'express-rate-limit';
import { env } from './config/env.js';
import { loadContent, type ChangingSeaContent } from './content/loader.js';
import { healthRouter } from './routes/health.js';
import { sessionsRouter } from './routes/sessions.js';
import { SessionStore } from './services/sessionStore.js';
import { TurnsService } from './services/turnsService.js';
import { notFound } from './middleware/notFound.js';
import { errorHandler } from './middleware/errorHandler.js';

/** What {@link createApp} can be given. Everything is optional. */
export interface AppOptions {
  /** The validated room content. Loaded from `server/content/changing-sea/` when omitted. */
  content?: ChangingSeaContent;
  /** Where sessions live. A fresh in-memory store when omitted. */
  store?: SessionStore;
}

/**
 * Creates a fully configured Express app.
 *
 * @param options - Content and session store to use (see {@link AppOptions}).
 * @returns The Express app, ready to `listen` or to pass to Supertest.
 */
export function createApp(options: AppOptions = {}): Express {
  const content = options.content ?? loadContent();
  const store = options.store ?? new SessionStore();

  const app = express();

  app.disable('x-powered-by');
  app.use(helmet());
  app.use(cors({ origin: env.CLIENT_ORIGIN }));
  app.use(express.json({ limit: '10kb' }));

  app.use(
    '/api',
    rateLimit({
      windowMs: 60_000,
      limit: 120,
      standardHeaders: 'draft-7',
      legacyHeaders: false,
      skip: () => env.NODE_ENV === 'test',
      message: { error: { code: 'RATE_LIMITED', message: 'Too many requests. Slow down.' } },
    }),
  );

  app.use('/api/health', healthRouter);
  app.use('/api/sessions', sessionsRouter(new TurnsService(content, store)));

  app.use(notFound);
  app.use(errorHandler);

  return app;
}
