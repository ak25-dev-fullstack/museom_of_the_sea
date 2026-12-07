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
 * `/chat` answers with the best BM25 match from the lore: its spoken line, its myth/history
 * `kind` in both modes, and its citations in learning mode only. When nothing scores high enough,
 * it gives {@link OUT_OF_SCOPE_REPLY}. The insult check and patience rules are later steps and
 * plug in here, before the search.
 */
import { randomUUID } from 'node:crypto';
import type { RequestHandler } from 'express';
import type {
  ChatCitation,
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
import type { LoreEntry } from '../models/loreSchema.js';
import { newSessionState, type SessionState, type SessionStore } from '../models/storage.js';
import { search, type Bm25Index } from '../services/bm25Service.js';
import { notLocked, sessionNotFound, HttpError } from '../errors.js';

/** Poseidon's opening line for a new audience. */
export const GREETING = 'Speak, mortal. The ocean listens.';

/**
 * Reply when no lore entry scores above the BM25 threshold. It stays in character and invents
 * nothing.
 */
export const OUT_OF_SCOPE_REPLY =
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

/** An entry's sources in the shape the client shows. */
export function toCitations(entry: LoreEntry): ChatCitation[] {
  return entry.citations.map((citation, i) => ({
    id: `${entry.id}-${i + 1}`,
    title: citation.title,
    source: citation.publisher,
    snippet: entry.historicalContext,
    ...(citation.url === undefined ? {} : { url: citation.url }),
  }));
}

/**
 * Poseidon's reply telling an entry: its spoken line and its myth/history `kind`, with citations
 * in learning mode only.
 */
export function loreReply(entry: LoreEntry, mode: ChatMode): ChatMessage {
  return {
    ...reply(entry.poseidonDialogue, mode),
    kind: entry.kind,
    ...(mode === 'learning' ? { citations: toCitations(entry) } : {}),
  };
}

/** What the handlers need: where sessions live and the lore to search. */
export interface ConversationDeps {
  sessions: SessionStore;
  lore: Bm25Index;
}

/** Builds the three handlers around a session store and a lore index. */
export function createConversationController({ sessions, lore }: ConversationDeps) {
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

    const [best] = search(lore, body.text);
    const response: ConversationResponse = {
      sessionId: session.id,
      message: best ? loreReply(best.entry, body.mode) : reply(OUT_OF_SCOPE_REPLY, body.mode),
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
