import { describe, it, expect } from 'vitest';
import {
  MemorySessionStore,
  SESSION_DEFAULTS,
  UnknownSessionError,
} from '../src/models/storage.js';

const HOUR = 60 * 60 * 1_000;
const TWO_HOURS = 2 * HOUR;

/** A store with a clock the test moves by hand. */
function storeWithClock(options: { maxSessions?: number } = {}) {
  let time = 0;
  const store = new MemorySessionStore({ ...options, now: () => time });
  return { store, advance: (ms: number) => (time += ms) };
}

describe('MemorySessionStore', () => {
  it('expires after 2 hours by default', () => {
    expect(SESSION_DEFAULTS.idleTtlMs).toBe(TWO_HOURS);
  });

  it('creates random UUIDs that differ each time', () => {
    const { store } = storeWithClock();
    const a = store.create().id;
    const b = store.create().id;

    expect(a).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
    expect(a).not.toBe(b);
  });

  it('starts every session with full patience in learning mode', () => {
    const { store } = storeWithClock();
    expect(store.create().state).toMatchObject({ mode: 'learning', patience: 3, isLocked: false });
  });

  it('keeps a session used within 2 hours, and drops it after 2 idle hours', () => {
    const { store, advance } = storeWithClock();
    const { id } = store.create();

    advance(TWO_HOURS);
    expect(store.get(id)).toBeDefined(); // exactly 2 hours: still alive, and the clock restarts

    advance(TWO_HOURS + 1);
    expect(store.get(id)).toBeUndefined();
  });

  it('refuses to save under an id it did not create', () => {
    const { store } = storeWithClock();
    const { state } = store.create();

    expect(() => store.save('3f2b8c1e-9a4d-4e6f-8b2a-1c3d5e7f9a0b', state)).toThrow(
      UnknownSessionError,
    );
  });

  it('returns copies, so a change outside the store counts only once saved', () => {
    const { store } = storeWithClock();
    const { id } = store.create();
    const state = store.get(id);
    if (!state) throw new Error('session missing');
    state.patience = 0;

    expect(store.get(id)?.patience).toBe(3);
    store.save(id, state);
    expect(store.get(id)?.patience).toBe(0);
  });

  it('drops the longest-idle session when full', () => {
    const { store, advance } = storeWithClock({ maxSessions: 2 });
    const first = store.create().id;
    advance(1);
    const second = store.create().id;
    advance(1);
    store.get(first); // first is now the most recently used
    store.create();

    expect(store.size).toBe(2);
    expect(store.get(first)).toBeDefined();
    expect(store.get(second)).toBeUndefined();
  });

  it('sweep removes only expired sessions', () => {
    const { store, advance } = storeWithClock();
    store.create();
    advance(HOUR);
    const recent = store.create().id;
    advance(HOUR + 1); // the first is now idle for 2 h + 1 ms, the second for 1 h + 1 ms

    expect(store.sweep()).toBe(1);
    expect(store.size).toBe(1);
    expect(store.get(recent)).toBeDefined();
  });
});
