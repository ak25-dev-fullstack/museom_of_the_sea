/**
 * Tests for the in-memory session store (spec §13.5): idle expiry, the size cap, sweeping.
 */
import { describe, expect, it } from 'vitest';
import { loadContent } from '../../src/content/loader.js';
import { startVisit, type VisitState } from '../../src/engine/index.js';
import { SESSION_DEFAULTS, SessionStore } from '../../src/services/sessionStore.js';

const content = loadContent();
const state: VisitState = startVisit(content, { sessionId: 'x', seed: 1 }).state;

/** A store with a clock the test controls. */
function storeWithClock(options: { maxSessions?: number; idleTtlMs?: number } = {}) {
  let now = 1_000;
  const store = new SessionStore({ ...options, now: () => now });
  return { store, advance: (ms: number) => (now += ms) };
}

describe('SessionStore', () => {
  it('uses the spec defaults: 1,000 sessions, 2 hours idle', () => {
    const store = new SessionStore();
    expect(store.maxSessions).toBe(SESSION_DEFAULTS.maxSessions);
    expect(store.idleTtlMs).toBe(2 * 60 * 60 * 1000);
  });

  it('saves and returns state', () => {
    const { store } = storeWithClock();
    store.set('a', state);
    expect(store.get('a')).toBe(state);
    expect(store.get('nope')).toBeUndefined();
  });

  it('expires a session idle longer than the TTL, but not one in use', () => {
    const { store, advance } = storeWithClock({ idleTtlMs: 100 });
    store.set('idle', state);
    store.set('busy', state);
    advance(60);
    expect(store.get('busy')).toBe(state); // marks it active
    advance(60);
    expect(store.get('idle')).toBeUndefined();
    expect(store.get('busy')).toBe(state);
  });

  it('drops the longest-idle session when full', () => {
    const { store, advance } = storeWithClock({ maxSessions: 2 });
    store.set('a', state);
    advance(1);
    store.set('b', state);
    advance(1);
    store.get('a'); // a is now more recent than b
    store.set('c', state);
    expect(store.size).toBe(2);
    expect(store.has('b')).toBe(false);
    expect(store.has('a')).toBe(true);
    expect(store.has('c')).toBe(true);
  });

  it('updating an existing session never evicts another', () => {
    const { store } = storeWithClock({ maxSessions: 2 });
    store.set('a', state);
    store.set('b', state);
    store.set('a', state);
    expect(store.size).toBe(2);
  });

  it('sweep removes only expired sessions', () => {
    const { store, advance } = storeWithClock({ idleTtlMs: 100 });
    store.set('old', state);
    advance(60);
    store.set('new', state); // adding a session also sweeps, but nothing has expired yet
    advance(60); // old: idle 120 ms (expired); new: idle 60 ms
    expect(store.size).toBe(2);
    expect(store.sweep()).toBe(1);
    expect(store.has('new')).toBe(true);
    expect(store.size).toBe(1);
  });

  it('startSweeper returns a stop function', () => {
    const stop = new SessionStore().startSweeper(1_000);
    expect(typeof stop).toBe('function');
    stop();
  });

  it('rejects a cap below 1', () => {
    expect(() => new SessionStore({ maxSessions: 0 })).toThrow();
  });
});
