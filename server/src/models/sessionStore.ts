/**
 * @module models/sessionStore
 *
 * Where visitor sessions live. Routes only use the {@link SessionStore} interface, so the
 * in-memory store below can later be swapped for a file or a database without touching them.
 *
 * {@link MemorySessionStore} keeps sessions in memory (lost on restart, which is accepted).
 * To keep a small server safe from memory growth:
 *
 * - the server creates every id with `crypto.randomUUID()`; the client can never choose one;
 * - a session expires after `idleTtlMs` (default 2 hours) without being read or written;
 * - the store holds at most `maxSessions` (default 1,000): creating one more drops the session
 *   that has been idle longest.
 *
 * Expired sessions are removed when touched and by {@link MemorySessionStore.sweep}, which the
 * server runs on a timer. The clock can be passed in for tests.
 */
import { randomUUID } from 'node:crypto';
import type { ChatMode, PatienceLevel, TributeOffering } from '@museum/shared';

/** Everything the server remembers about one visit. Only the server changes it. */
export interface SessionState {
  mode: ChatMode;
  patience: PatienceLevel;
  isLocked: boolean;
  lockoutCount: number;
  wrathMode: boolean;
  offerings: TributeOffering[];
  hasUsedAnchovy: boolean;
  // The conversation so far (change R2). Server-only: `toStateView` never sends these, and the
  // client can't set them.
  /** The entry Poseidon told last, for "tell me more" and "another one". */
  lastEntryId: string | null;
  /** Every entry whose full text Poseidon has told, in order. He never tells one twice. */
  seenEntryIds: string[];
  /** How many `followUps` lines of each entry have been told, by entry id. */
  followUpsTold: Record<string, number>;
  /** How many small-talk lines of each group have been said, so they are used in turn. */
  smallTalkTold: Record<string, number>;
}

/** A newly created session. */
export interface Session {
  id: string;
  state: SessionState;
}

/** Storage for sessions. Every implementation must create ids itself. */
export interface SessionStore {
  /** Creates a session with a fresh random id and the starting state. */
  create(): Session;
  /** Returns a copy of a live session's state and marks it active, or `undefined`. */
  get(id: string): SessionState | undefined;
  /**
   * Saves a session's state and marks it active.
   *
   * @throws {UnknownSessionError} If the id was not created by {@link create} or has expired.
   */
  save(id: string, state: SessionState): void;
  /** Removes a session. Returns whether it existed. */
  delete(id: string): boolean;
}

/** Thrown by {@link SessionStore.save} for an id the store does not hold. */
export class UnknownSessionError extends Error {
  constructor(id: string) {
    super(`No live session with id ${id}`);
    this.name = 'UnknownSessionError';
  }
}

/** The state a new (or reset) visit starts with. */
export function newSessionState(mode: ChatMode = 'learning'): SessionState {
  return {
    mode,
    patience: 3,
    isLocked: false,
    lockoutCount: 0,
    wrathMode: false,
    offerings: [],
    hasUsedAnchovy: false,
    lastEntryId: null,
    seenEntryIds: [],
    followUpsTold: {},
    smallTalkTold: {},
  };
}

/** Limits and clock for {@link MemorySessionStore}. */
export interface MemorySessionStoreOptions {
  /** Most sessions kept at once. Default 1,000. */
  maxSessions?: number;
  /** Idle time before a session expires, in ms. Default 2 hours. */
  idleTtlMs?: number;
  /** Current time in ms. Default `Date.now`. */
  now?: () => number;
  /** Makes a new id. Default `crypto.randomUUID`. */
  newId?: () => string;
}

/** Default limits. */
export const SESSION_DEFAULTS = { maxSessions: 1_000, idleTtlMs: 2 * 60 * 60 * 1_000 } as const;

interface Entry {
  state: SessionState;
  lastActive: number;
}

/** Sessions in a `Map`, with idle expiry and a size cap. */
export class MemorySessionStore implements SessionStore {
  readonly maxSessions: number;
  readonly idleTtlMs: number;
  private readonly now: () => number;
  private readonly newId: () => string;
  /** Insertion order = least recently active first (entries are re-inserted on use). */
  private readonly sessions = new Map<string, Entry>();

  constructor(options: MemorySessionStoreOptions = {}) {
    this.maxSessions = options.maxSessions ?? SESSION_DEFAULTS.maxSessions;
    this.idleTtlMs = options.idleTtlMs ?? SESSION_DEFAULTS.idleTtlMs;
    this.now = options.now ?? Date.now;
    this.newId = options.newId ?? randomUUID;
    if (this.maxSessions < 1) throw new Error('maxSessions must be at least 1');
  }

  /** Number of sessions held (expired ones may be counted until the next sweep). */
  get size(): number {
    return this.sessions.size;
  }

  create(): Session {
    this.sweep();
    while (this.sessions.size >= this.maxSessions) {
      const oldest = this.sessions.keys().next().value;
      if (oldest === undefined) break;
      this.sessions.delete(oldest);
    }
    let id = this.newId();
    while (this.sessions.has(id)) id = this.newId();

    const state = newSessionState();
    this.touch(id, state);
    return { id, state: structuredClone(state) };
  }

  get(id: string): SessionState | undefined {
    const entry = this.live(id);
    if (!entry) return undefined;
    this.touch(id, entry.state);
    return structuredClone(entry.state);
  }

  save(id: string, state: SessionState): void {
    if (!this.live(id)) throw new UnknownSessionError(id);
    this.touch(id, structuredClone(state));
  }

  delete(id: string): boolean {
    return this.sessions.delete(id);
  }

  /**
   * Removes every expired session.
   *
   * @returns How many were removed.
   */
  sweep(): number {
    const now = this.now();
    let removed = 0;
    for (const [id, entry] of this.sessions) {
      if (now - entry.lastActive > this.idleTtlMs) {
        this.sessions.delete(id);
        removed++;
      }
    }
    return removed;
  }

  /**
   * Runs {@link sweep} on a timer. The timer is `unref`'d, so it never keeps the process alive.
   *
   * @param intervalMs - How often to sweep. Default 10 minutes.
   * @returns A function that stops the timer.
   */
  startSweeper(intervalMs = 10 * 60 * 1_000): () => void {
    const timer = setInterval(() => this.sweep(), intervalMs);
    timer.unref();
    return () => clearInterval(timer);
  }

  /** The entry if it exists and has not expired; an expired one is removed. */
  private live(id: string): Entry | undefined {
    const entry = this.sessions.get(id);
    if (!entry) return undefined;
    if (this.now() - entry.lastActive > this.idleTtlMs) {
      this.sessions.delete(id);
      return undefined;
    }
    return entry;
  }

  private touch(id: string, state: SessionState): void {
    this.sessions.delete(id);
    this.sessions.set(id, { state, lastActive: this.now() });
  }
}
