/**
 * @module routes/chat
 *
 * `POST /api/chat`: the visitor sends a message and gets Poseidon's reply.
 * When no entry answers, the AI fallback may (see ai/aiFallback.ts).
 * `POST /api/chat/offering`: the visitor picks an offering, which ends a lockout.
 * Each visitor has a session (see services/sessions.ts) for follow-ups and
 * for Poseidon's patience (see services/patience.ts).
 */
import { Router } from 'express';
import type {
  ChatMode,
  ChatRequest,
  ChatResponse,
  OfferingRequest,
  OfferingResponse,
  OfferingTier,
} from '@museum/shared';
import { HttpError } from '../errors.js';
import { isApology, lastEntryFacts, respond } from '../services/chatService.js';
import { withAiFallback, type AskClaude } from '../ai/aiFallback.js';
import { addTurns, SESSION_ID_PATTERN, SessionStore } from '../services/sessions.js';
import { RECENT_LINES, varyLine } from '../services/lineVariants.js';
import { applyOffering, applyPatience, toState } from '../services/patience.js';

const MAX_TEXT_LENGTH = 500;

function isChatMode(value: unknown): value is ChatMode {
  return value === 'learning' || value === 'immersion';
}

function isOfferingTier(value: unknown): value is OfferingTier {
  return value === 'minor' || value === 'medium' || value === 'grand';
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

  const raw = body as { text?: unknown; mode?: unknown; sessionId?: unknown };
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

  if (
    raw.sessionId !== undefined &&
    (typeof raw.sessionId !== 'string' || !SESSION_ID_PATTERN.test(raw.sessionId))
  ) {
    details.push('sessionId must be 8-64 letters, digits or dashes');
  }

  if (details.length > 0) {
    throw new HttpError(400, 'VALIDATION_ERROR', 'Invalid chat request', details);
  }

  return {
    text: trimmedText,
    mode: raw.mode as ChatMode,
    ...(raw.sessionId === undefined ? {} : { sessionId: raw.sessionId as string }),
  };
}

/** Checks the body of `POST /api/chat/offering` by hand, like parseChatRequest. */
export function parseOfferingRequest(body: unknown): OfferingRequest {
  if (typeof body !== 'object' || body === null || Array.isArray(body)) {
    throw new HttpError(400, 'VALIDATION_ERROR', 'Invalid offering request', [
      'Request body must be a JSON object',
    ]);
  }

  const raw = body as { sessionId?: unknown; mode?: unknown; tier?: unknown };
  const details: string[] = [];
  if (typeof raw.sessionId !== 'string' || !SESSION_ID_PATTERN.test(raw.sessionId)) {
    details.push('sessionId must be 8-64 letters, digits or dashes');
  }
  if (!isChatMode(raw.mode)) {
    details.push('mode must be "learning" or "immersion"');
  }
  if (!isOfferingTier(raw.tier)) {
    details.push('tier must be "minor", "medium" or "grand"');
  }
  if (details.length > 0) {
    throw new HttpError(400, 'VALIDATION_ERROR', 'Invalid offering request', details);
  }

  return {
    sessionId: raw.sessionId as string,
    mode: raw.mode as ChatMode,
    tier: raw.tier as OfferingTier,
  };
}

/**
 * Builds the chat router.
 *
 * @param askClaude - Asks Claude when no entry answers. Null turns the AI fallback off.
 * @param sessions - Where conversations are remembered. Tests pass their own.
 * @param random - Picks between lines that mean the same. Tests pass their own.
 */
export function createChatRouter(
  askClaude: AskClaude | null = null,
  sessions: SessionStore = new SessionStore(),
  random: () => number = Math.random,
): Router {
  const router = Router();
  router.post('/', async (req, res) => {
    const { text, mode, sessionId } = parseChatRequest(req.body);
    const session = sessions.get(sessionId);
    const answer = respond(text, mode, undefined, session.lastEntryId, random);
    const result = applyPatience(session.patience, answer.reply, mode, Date.now(), isApology(text));
    const locked = result.reply.kind === 'locked';
    // Saved before Claude is asked, so a message sent meanwhile is not overwritten.
    sessions.save({
      ...session,
      lastEntryId: locked ? session.lastEntryId : (answer.entryId ?? session.lastEntryId),
      patience: result.patience,
    });
    // A locked reply is never "not found", so it never reaches Claude.
    const { reply, suggestions } = await withAiFallback(
      { reply: result.reply, suggestions: locked ? [] : answer.suggestions },
      { text, mode, history: session.history, lastEntry: lastEntryFacts(session.lastEntryId) },
      askClaude,
    );
    // Care messages are never kept: they are private and must not reach Claude.
    // Read the session again: another message may have changed it meanwhile.
    const varied = varyLine(reply.text, session.recentLines, random);
    if (reply.kind !== 'care') {
      const latest = sessions.get(session.id);
      sessions.save({
        ...latest,
        history: addTurns(latest.history, text, varied.text),
        recentLines: varied.line
          ? [...latest.recentLines, varied.line].slice(-RECENT_LINES)
          : latest.recentLines,
      });
    }
    const body: ChatResponse = {
      reply: { ...reply, text: varied.text },
      suggestions,
      sessionId: session.id,
      state: toState(result.patience),
    };
    res.json(body);
  });

  // An offering ends a lockout, every time. It is not part of the conversation,
  // so the history and the last answer stay as they were.
  router.post('/offering', (req, res) => {
    const { sessionId } = parseOfferingRequest(req.body);
    const session = sessions.get(sessionId);
    const patience = applyOffering(session.patience);
    if (patience !== session.patience) sessions.save({ ...session, patience });
    const body: OfferingResponse = { sessionId: session.id, state: toState(patience) };
    res.json(body);
  });
  return router;
}
