/**
 * @module app
 *
 * Builds the Express application without starting it, so tests can drive it
 * with Supertest and `index.ts` can start it for real.
 *
 * Middleware order matters: security headers → CORS → body parsing → routes
 * → 404 → error handler.
 */
import express, { type Express } from 'express';
import helmet from 'helmet';
import cors from 'cors';
import { env } from './config/env.js';
import { healthRouter } from './routes/health.js';
import { createConversationRouter } from './routes/conversation.js';
import { MemorySessionStore, type SessionStore } from './models/storage.js';
import { notFound } from './middleware/notFound.js';
import { errorHandler } from './middleware/errorHandler.js';

/** What the app is built around. Tests pass their own store (e.g. with a fake clock). */
export interface AppOptions {
  /** Where sessions are kept. Default: a new in-memory store. */
  sessions?: SessionStore;
}

/**
 * Creates a fully configured Express app.
 *
 * @param options - See {@link AppOptions}.
 * @returns The Express app, ready to `listen` or to pass to Supertest.
 */
export function createApp(options: AppOptions = {}): Express {
  const sessions = options.sessions ?? new MemorySessionStore();
  const app = express();

  app.disable('x-powered-by');
  app.use(helmet());
  app.use(cors({ origin: env.CLIENT_ORIGIN }));
  app.use(express.json({ limit: '10kb' }));

  app.use('/api/health', healthRouter);
  app.use('/api', createConversationRouter(sessions));

  app.use(notFound);
  app.use(errorHandler);

  return app;
}
