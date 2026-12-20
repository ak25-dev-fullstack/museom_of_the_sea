/**
 * @module routes/chat
 *
 * `POST /api/chat`: the visitor sends a message and gets Poseidon's reply.
 * When no entry answers, the AI fallback may (see ai/aiFallback.ts).
 */
import { Router } from 'express';
import type { ChatMode, ChatRequest, ChatResponse } from '@museum/shared';
import { HttpError } from '../errors.js';
import { respond } from '../services/chatService.js';
import { withAiFallback, type AskClaude } from '../ai/aiFallback.js';

const MAX_TEXT_LENGTH = 500;

function isChatMode(value: unknown): value is ChatMode {
  return value === 'learning' || value === 'immersion';
}

/**
 * Checks the request body by hand (no Zod).
 * Extra fields (e.g. a future sessionId or a fake patience) are ignored.
 */
export function parseChatRequest(body: unknown): ChatRequest {
  if (typeof body !== 'object' || body === null || Array.isArray(body)) {
    throw new HttpError(400, 'VALIDATION_ERROR', 'Invalid chat request', [
      'Request body must be a JSON object',
    ]);
  }

  const raw = body as { text?: unknown; mode?: unknown };
  const details: string[] = [];

  let trimmedText = '';
  if (typeof raw.text !== 'string') {
    details.push('text must be a string');
  } else {
    trimmedText = raw.text.trim();
    if (trimmedText.length === 0) {
      details.push('text must not be empty');
    } else if (trimmedText.length > MAX_TEXT_LENGTH) {
      details.push(`text must be at most ${MAX_TEXT_LENGTH} characters`);
    }
  }

  if (!isChatMode(raw.mode)) {
    details.push('mode must be "learning" or "immersion"');
  }

  if (details.length > 0) {
    throw new HttpError(400, 'VALIDATION_ERROR', 'Invalid chat request', details);
  }

  return {
    text: trimmedText,
    mode: raw.mode as ChatMode,
  };
}

/**
 * Builds the chat router.
 *
 * @param askClaude - Asks Claude when no entry answers. Null turns the AI fallback off.
 */
export function createChatRouter(askClaude: AskClaude | null = null): Router {
  const router = Router();
  router.post('/', async (req, res) => {
    const { text, mode } = parseChatRequest(req.body);
    const body: ChatResponse = await withAiFallback(respond(text, mode), { text, mode }, askClaude);
    res.json(body);
  });
  return router;
}
