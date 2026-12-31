/**
 * @module services/sessions
 *
 * Remembers each visitor's conversation for a while, so follow-ups work:
 * after "Who is Medusa?", "Who killed her?" knows "her" is Medusa.
 *
 * Sessions live in memory only. They end after SESSION_TTL_MS without a
 * message, and the oldest go first when there are more than MAX_SESSIONS.
 * A server restart forgets them all, which is fine for a museum visit.
 */
import { randomUUID } from 'node:crypto';
import type { ChatMode } from '@museum/shared';
import { START_PATIENCE, type Patience } from './patience.js';

/** One message in the conversation. */
export interface Turn {
  role: 'user' | 'assistant';
  text: string;
}

/** How many messages are remembered: the last 3 questions and their replies. */
export const HISTORY_TURNS = 6;

/** Adds a question and its reply, dropping the oldest past HISTORY_TURNS. */
export function addTurns(history: readonly Turn[], question: string, reply: string): Turn[] {
  const added: Turn[] = [
    { role: 'user', text: question },
    { role: 'assistant', text: reply },
  ];
  return [...history, ...added].slice(-HISTORY_TURNS);
}

/** Adds an entry to those the visitor was told about, once. Null adds nothing. */
export function addTold(told: readonly string[], entryId: string | null): readonly string[] {
  return entryId === null || told.includes(entryId) ? told : [...told, entryId];
}

/** Puts a better reply in place of the last one that said `oldReply`. */
export function replaceReply(history: readonly Turn[], oldReply: string, reply: string): Turn[] {
  const index = history.findLastIndex(
    (turn) => turn.role === 'assistant' && turn.text === oldReply,
  );
  return history.map((turn, i) => (i === index ? { ...turn, text: reply } : turn));
}

/** The last question, kept so the visitor can ask for a better answer to it. */
export interface Retry {
  text: string;
  mode: ChatMode;
  /** The entry the answer came from, or null for "not found". */
  entryId: string | null;
  /** The entry the visitor was last told about before that. */
  previousEntryId: string | null;
}

/** What the server remembers about one visitor. */
export interface Session {
  id: string;
  /** The entry the last answer came from, or null. */
  lastEntryId: string | null;
  /** The entry whose extra lines "Tell me more" already got, or null. */
  hadMoreOf: string | null;
  /** Every entry the visitor was told about, so "Surprise me" doesn't repeat them. */
  toldEntryIds: readonly string[];
  /** The last few messages, oldest first. Only the server writes them. */
  history: Turn[];
  /** The small-talk and "not found" lines shown lately, so they don't repeat. */
  recentLines: string[];
  /** Poseidon's patience with this visitor. */
  patience: Patience;
  /** Null when the last reply can't be answered again, or already was. */
  retry: Retry | null;
  /** When the visitor last sent a message (ms since 1970). */
  updatedAt: number;
}

/** A session ends after 30 minutes without a message. */
export const SESSION_TTL_MS = 30 * 60_000;

/** At most this many sessions are kept. */
export const MAX_SESSIONS = 1000;

/** What a session id may look like: letters, digits and dashes, 8 to 64 long. */
export const SESSION_ID_PATTERN = /^[A-Za-z0-9-]{8,64}$/;

/** Holds the sessions. One store per app, so tests get their own. */
export class SessionStore {
  private readonly sessions = new Map<string, Session>();

  /** @param now - The clock. Tests pass a fake one. */
  constructor(private readonly now: () => number = Date.now) {}

  /**
   * The session with this id, or a new one when the id is missing, unknown
   * or expired. A new session gets a new random id.
   */
  get(id: string | undefined): Session {
    const found = id === undefined ? undefined : this.sessions.get(id);
    if (found && this.now() - found.updatedAt <= SESSION_TTL_MS) return found;
    if (found) this.sessions.delete(found.id);
    return {
      id: randomUUID(),
      lastEntryId: null,
      hadMoreOf: null,
      toldEntryIds: [],
      history: [],
      recentLines: [],
      patience: START_PATIENCE,
      retry: null,
      updatedAt: this.now(),
    };
  }

  /** Saves the session as the most recent one, dropping the oldest past MAX_SESSIONS. */
  save(session: Session): void {
    this.sessions.delete(session.id);
    this.sessions.set(session.id, { ...session, updatedAt: this.now() });
    while (this.sessions.size > MAX_SESSIONS) {
      const oldest = this.sessions.keys().next().value as string;
      this.sessions.delete(oldest);
    }
  }

  /** How many sessions are kept. */
  get size(): number {
    return this.sessions.size;
  }
}
