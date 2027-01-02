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
import { createVoiceRouter } from './routes/voice.js';
import { ClipStore, rememberSpeech, type Speak } from './ai/aiVoice.js';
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
  /** Speaks the replies that have no recording. Left out or null: they are text only. */
  speak?: Speak | null;
  /** Folder of the built client. Left out or null: the server only answers /api. */
  clientDir?: string | null;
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
  // Behind a hosting proxy every visitor has the proxy's address. Trusting it
  // gives each visitor their own rate limit instead of one for everybody.
  app.set('trust proxy', env.TRUST_PROXY);
  // The museum may be shown over plain http (a laptop in a room), so don't force https.
  // Poseidon's favourite song plays in a YouTube frame (services/music.ts).
  app.use(
    helmet({
      contentSecurityPolicy: {
        directives: {
          upgradeInsecureRequests: null,
          frameSrc: ["'self'", 'https://www.youtube-nocookie.com'],
        },
      },
    }),
  );
  app.use(cors({ origin: env.CLIENT_ORIGIN }));
  app.use(express.json({ limit: '10kb' }));

  app.use('/api/health', healthRouter);
  const aiVoice = options.speak
    ? { speak: rememberSpeech(options.speak), clips: new ClipStore() }
    : null;
  app.use(
    '/api/chat',
    chatLimiter,
    createChatRouter(options.askClaude ?? null, undefined, undefined, aiVoice),
  );
  app.use('/api/voice', createVoiceRouter(aiVoice?.clips ?? null));

  const { clientDir } = options;
  if (clientDir) {
    app.use(express.static(clientDir));
    // Any other page address is the client's: send its index.html.
    app.use((req, res, next) => {
      if (req.method !== 'GET' || req.path.startsWith('/api') || !req.accepts('html')) next();
      else res.sendFile('index.html', { root: clientDir });
    });
  }

  app.use(notFound);
  app.use(errorHandler);

  return app;
}
