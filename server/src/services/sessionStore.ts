/**
 * @module services/sessionStore
 *
 * In-memory session store (D1, spec §13.5). Visits are anonymous and lost on restart, which is
 * accepted. To protect a small server from memory growth:
 *
 * - a session expires after `idleTtlMs` (default 2 hours) without being read or written;
 * - the store holds at most `maxSessions` (default 1,000): adding one more drops the session
 *   that has been idle longest.
 *
 * Expired sessions are removed lazily on access and by {@link SessionStore.sweep}, which the
 * server runs on a timer ({@link SessionStore.startSweeper}). The clock is injectable for tests.
 */
import type { VisitState } from '../engine/index.js';

/** Store limits (§13.5 defaults). */
export interface SessionStoreOptions {
  /** Most sessions kept at once. Default 1,000. */
  maxSessions?: number;
  /** Idle time before a session expires, in ms. Default 2 hours. */
  idleTtlMs?: number;
  /** Current time in ms. Default `Date.now`. */
  now?: () => number;
}

/** The §13.5 defaults. */
export const SESSION_DEFAULTS = { maxSessions: 1_000, idleTtlMs: 2 * 60 * 60 * 1_000 } as const;

interface Entry {
  state: VisitState;
  lastActive: number;
}

/** A map of session id → visit state, with idle expiry and a size cap. */
export class SessionStore {
  readonly maxSessions: number;
  readonly idleTtlMs: number;
  private readonly now: () => number;
  /** Insertion order = least recently active first (entries are re-inserted on use). */
  private readonly sessions = new Map<string, Entry>();

  /** @param options - Limits and clock; see {@link SessionStoreOptions}. */
  constructor(options: SessionStoreOptions = {}) {
    this.maxSessions = options.maxSessions ?? SESSION_DEFAULTS.maxSessions;
    this.idleTtlMs = options.idleTtlMs ?? SESSION_DEFAULTS.idleTtlMs;
    this.now = options.now ?? Date.now;
    if (this.maxSessions < 1) throw new Error('maxSessions must be at least 1');
  }

  /** Number of sessions held (expired ones may be counted until the next sweep). */
  get size(): number {
    return this.sessions.size;
  }

  /**
   * Returns a session's state and marks it active.
   *
   * @param id - Session id.
   * @returns The state, or `undefined` if there is no such session or it has expired.
   */
  get(id: string): VisitState | undefined {
    const entry = this.sessions.get(id);
    if (!entry) return undefined;
    const now = this.now();
    if (now - entry.lastActive > this.idleTtlMs) {
      this.sessions.delete(id);
      return undefined;
    }
    this.touch(id, entry.state, now);
    return entry.state;
  }

  /**
   * Saves a session's state (new or updated) and marks it active. If the store is full, the
   * session idle the longest is dropped first.
   *
   * @param id - Session id.
   * @param state - The visit state to keep.
   */
  set(id: string, state: VisitState): void {
    if (!this.sessions.has(id)) {
      this.sweep();
      while (this.sessions.size >= this.maxSessions) {
        const oldest = this.sessions.keys().next().value;
        if (oldest === undefined) break;
        this.sessions.delete(oldest);
      }
    }
    this.touch(id, state, this.now());
  }

  /** Whether a live (not expired) session exists, without marking it active. */
  has(id: string): boolean {
    const entry = this.sessions.get(id);
    return entry !== undefined && this.now() - entry.lastActive <= this.idleTtlMs;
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

  private touch(id: string, state: VisitState, now: number): void {
    this.sessions.delete(id);
    this.sessions.set(id, { state, lastActive: now });
  }
}
