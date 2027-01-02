import { describe, it, expect } from 'vitest';
import {
  MAX_SESSIONS,
  SESSION_ID_PATTERN,
  SESSION_TTL_MS,
  SessionStore,
  HISTORY_TURNS,
  addTurns,
  type Turn,
} from '../../src/services/sessions.js';

describe('SessionStore', () => {
  it('starts a new session with a valid id when none is given', () => {
    const session = new SessionStore().get(undefined);
    expect(session.id).toMatch(SESSION_ID_PATTERN);
    expect(session.lastEntryId).toBeNull();
  });

  it('finds a saved session by its id', () => {
    const store = new SessionStore();
    const session = store.get(undefined);
    store.save({ ...session, lastEntryId: 'creature_medusa' });
    expect(store.get(session.id).lastEntryId).toBe('creature_medusa');
  });

  it('forgets a session after 30 quiet minutes', () => {
    let now = 0;
    const store = new SessionStore(() => now);
    const session = store.get(undefined);
    store.save({ ...session, lastEntryId: 'creature_medusa' });
    now = SESSION_TTL_MS + 1;
    const next = store.get(session.id);
    expect(next.id).not.toBe(session.id);
    expect(next.lastEntryId).toBeNull();
  });

  it('keeps at most MAX_SESSIONS, dropping the oldest', () => {
    const store = new SessionStore();
    const first = store.get(undefined);
    store.save(first);
    for (let i = 0; i < MAX_SESSIONS; i++) store.save(store.get(undefined));
    expect(store.size).toBe(MAX_SESSIONS);
    expect(store.get(first.id).id).not.toBe(first.id);
  });

  it('starts a new session for an unknown id (guard)', () => {
    expect(new SessionStore().get('not-a-real-session').id).not.toBe('not-a-real-session');
  });
});

describe('addTurns', () => {
  it('keeps only the newest messages', () => {
    let history: Turn[] = [];
    for (let i = 1; i <= 5; i++) {
      history = addTurns(history, `question ${i}`, `reply ${i}`, `id-${i}`);
    }
    expect(history).toHaveLength(HISTORY_TURNS);
    expect(history[0]).toEqual({ role: 'user', text: 'question 3', exchangeId: 'id-3' });
  });
});
