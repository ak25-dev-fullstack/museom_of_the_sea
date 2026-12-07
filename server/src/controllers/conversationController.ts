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
 * `/chat` asks the conversation layer (`services/conversationService.ts`) for a reply: small
 * talk, a follow-up, another entry, or a BM25 search. A reply about an entry carries its
 * myth/history `kind` in both modes and its citations in learning mode only. The lockout and
 * insult checks are later steps and plug in before the conversation layer (see `chat`).
 *
 * `/chat` and `/reset` also send up to three suggested questions, built from the session after
 * the reply (`services/suggestionService.ts`, change R3).
 */
import { randomUUID } from 'node:crypto';
import type { RequestHandler } from 'express';
import type {
  ChatCitation,
  ChatMessage,
  ChatMode,
  ChatRequest,
  ConversationResponse,
  ResetRequest,
  SessionStateView,
  TributeRequest,
} from '@museum/shared';
import type { LoreEntry } from '../models/loreSchema.js';
import { newSessionState, type SessionState, type SessionStore } from '../models/storage.js';
import type { Bm25Index } from '../services/bm25Service.js';
import { moodOf, respond, type ConversationReply } from '../services/conversationService.js';
import { suggest } from '../services/suggestionService.js';
import { notLocked, sessionNotFound, HttpError } from '../errors.js';

/** Poseidon's opening line for a new audience. */
export const GREETING = 'Speak, mortal. The ocean listens.';

/** The part of the session the client may see. */
export function toStateView(state: SessionState): SessionStateView {
  return {
    patience: state.patience,
    mood: moodOf(state.patience),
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
 * Turns the conversation layer's reply into a message. A reply about an entry keeps the entry's
 * myth/history `kind`, and its citations in learning mode.
 */
export function conversationReply(planned: ConversationReply, mode: ChatMode): ChatMessage {
  const { entry } = planned;
  if (!entry) return reply(planned.text, mode);
  return {
    ...reply(planned.text, mode),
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

    // Later steps go here, before the conversation layer: a locked session gets the lockout
    // reply, then the insult check (and patience) answers an insult. Only a polite message from
    // a visitor who isn't locked reaches `respond`.

    const { reply: planned, state } = respond(lore, session.state, body.text);

    // ── Optional AI fallback (clash F): NOT BUILT, OFF BY DEFAULT ──────────────────────────────
    // If it is ever added, it plugs in here and only here:
    // - only when `planned.step === 'outOfScope'` (nothing in the lore matched);
    // - only when switched on in config (`config/env.ts`), off unless set;
    // - its reply is labelled as AI-generated in the message, never shown as Poseidon's lore;
    // - it runs on the server, through Express: the client never calls an AI service itself.
    // Until then the out-of-scope reply (change R4) and its suggestions are the answer.

    sessions.save(session.id, state);

    const response: ConversationResponse = {
      sessionId: session.id,
      message: conversationReply(planned, body.mode),
      state: toStateView(state),
      suggestions: suggest(lore, state),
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
      suggestions: suggest(lore, state),
    };
    res.json(response);
  };

  return { chat, tribute, reset };
}
