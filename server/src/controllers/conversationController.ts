/**
 * @module controllers/conversationController
 *
 * Handlers for `POST /api/chat`, `/api/tribute` and `/api/reset`. Bodies arrive already checked
 * by `validateBody`, so a handler only sees the fields its schema lists.
 *
 * Session rules:
 * - no `sessionId` on `/chat` or `/reset`: the server creates a session and returns its id;
 * - a `sessionId` the server does not hold (never created, or expired): 404 `SESSION_NOT_FOUND`.
 *
 * Replies are fixed lines for now. The BM25 search, insult check and patience rules are later
 * steps and plug in here.
 */
import { randomUUID } from 'node:crypto';
import type { RequestHandler } from 'express';
import type {
  ChatMessage,
  ChatMode,
  ChatRequest,
  ConversationResponse,
  MoodLevel,
  PatienceLevel,
  ResetRequest,
  SessionStateView,
  TributeRequest,
} from '@museum/shared';
import { newSessionState, type SessionState, type SessionStore } from '../models/storage.js';
import { notLocked, sessionNotFound, HttpError } from '../errors.js';

/** Poseidon's opening line for a new audience. */
export const GREETING = 'Speak, mortal. The ocean listens.';

/**
 * Reply used until the BM25 step answers questions. It is the same kind of line BM25 will give
 * when no lore entry matches, so it stays in character and invents nothing.
 */
export const FALLBACK_REPLY =
  'The tide carries your words to me, but the deep holds no answer to them yet.';

const MOOD_BY_PATIENCE: Record<PatienceLevel, MoodLevel> = {
  3: 'calm',
  2: 'agitated',
  1: 'furious',
  0: 'refusal',
};

/** The part of the session the client may see. */
export function toStateView(state: SessionState): SessionStateView {
  return {
    patience: state.patience,
    mood: MOOD_BY_PATIENCE[state.patience],
    isLocked: state.isLocked,
    lockoutCount: state.lockoutCount,
    wrathMode: state.wrathMode,
    offerings: state.offerings,
    hasUsedAnchovy: state.hasUsedAnchovy,
    wrathBlackoutActive: false,
  };
}

function reply(text: string, mode: ChatMode): ChatMessage {
  return { id: `msg_${randomUUID()}`, sender: 'poseidon', text, timestamp: Date.now(), mode };
}

/** Builds the three handlers around a session store. */
export function createConversationController(sessions: SessionStore) {
  /** Loads a session, or creates one when no id is given. */
  function openSession(sessionId: string | undefined): { id: string; state: SessionState } {
    if (sessionId === undefined) return sessions.create();
    const state = sessions.get(sessionId);
    if (!state) throw sessionNotFound();
    return { id: sessionId, state };
  }

  const chat: RequestHandler = (req, res) => {
    const body = req.body as ChatRequest;
    const session = openSession(body.sessionId);
    session.state.mode = body.mode;
    sessions.save(session.id, session.state);

    const response: ConversationResponse = {
      sessionId: session.id,
      message: reply(FALLBACK_REPLY, body.mode),
      state: toStateView(session.state),
    };
    res.json(response);
  };

  const tribute: RequestHandler = (req) => {
    const body = req.body as TributeRequest;
    const state = sessions.get(body.sessionId);
    if (!state) throw sessionNotFound();
    if (!state.isLocked) throw notLocked();
    // Nothing can lock a session until the patience step, which replaces this line.
    throw new HttpError(501, 'NOT_IMPLEMENTED', 'Tributes are not available yet.');
  };

  const reset: RequestHandler = (req, res) => {
    const body = req.body as ResetRequest;
    const session = openSession(body.sessionId);
    // A fresh audience, but the visitor keeps the mode they chose.
    const state = newSessionState(session.state.mode);
    sessions.save(session.id, state);

    const response: ConversationResponse = {
      sessionId: session.id,
      message: reply(GREETING, state.mode),
      state: toStateView(state),
    };
    res.json(response);
  };

  return { chat, tribute, reset };
}
