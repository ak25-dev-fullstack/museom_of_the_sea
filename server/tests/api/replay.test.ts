/**
 * The replay test (change R2): the test conversation that started the rework, sent through the
 * real API in one session. None of it may get the out-of-scope reply, no reply may repeat an
 * earlier one, and every reply that tells an entry keeps its myth/history label.
 *
 * Then (change R3): every suggestion offered during that conversation is sent back, from the
 * point where it was offered, and none may get the out-of-scope reply.
 */
import { describe, expect, it } from 'vitest';
import request from 'supertest';
import { createApp } from '../../src/app.js';
import { loadLore, MemorySessionStore } from '../../src/models/storage.js';
import { OUT_OF_SCOPE_OPENINGS } from '../../src/services/conversationService.js';

/** Whether a reply is the out-of-scope reply, in any mood. */
const isOutOfScope = (text: string) =>
  Object.values(OUT_OF_SCOPE_OPENINGS).some((opening) => text.startsWith(opening));

const REPLAY = [
  'hi',
  'how are you',
  'what is happening to the sea?',
  'what about coral?',
  'why?',
  'tell me more',
  'another one',
  'is it getting worse?',
  'what can I do?',
  'tell me a myth',
  'ok',
  'thanks',
];

/** Messages that should tell an entry, with the label they must carry. */
const EXPECTED_KIND: Record<string, 'myth' | 'history'> = {
  'what is happening to the sea?': 'history',
  'what about coral?': 'history',
  'why?': 'history',
  'tell me more': 'history',
  'another one': 'history',
  'is it getting worse?': 'history',
  'what can I do?': 'history',
  'tell me a myth': 'myth',
};

describe.each(['learning', 'immersion'] as const)('replay conversation in %s mode', (mode) => {
  it('never falls back, never repeats, and labels every entry it tells', async () => {
    const sessions = new MemorySessionStore();
    const app = createApp({ sessions, lore: loadLore() });
    let sessionId: string | undefined;
    const texts: string[] = [];

    for (const text of REPLAY) {
      const res = await request(app)
        .post('/api/chat')
        .send({ ...(sessionId ? { sessionId } : {}), text, mode });
      expect(res.status, text).toBe(200);
      sessionId = res.body.sessionId as string;
      const message = res.body.message as { text: string; kind?: string; citations?: unknown[] };

      expect(isOutOfScope(message.text), text).toBe(false);
      expect(res.body.suggestions.length, text).toBeGreaterThan(0);
      expect(texts, `"${text}" repeated an earlier reply`).not.toContain(message.text);
      expect(message.kind, text).toBe(EXPECTED_KIND[text]);
      if (mode === 'immersion') expect(message.citations, text).toBeUndefined();
      texts.push(message.text);
    }
  });
});

describe.each(['learning', 'immersion'] as const)(
  'suggestions offered during the replay in %s mode',
  (mode) => {
    const lore = loadLore();

    /** A fresh session that has said the first `turns` messages of the replay. */
    async function sessionAfter(app: ReturnType<typeof createApp>, turns: number) {
      const reset = await request(app).post('/api/reset').send({});
      const sessionId = reset.body.sessionId as string;
      let suggestions = reset.body.suggestions as string[];
      for (const text of REPLAY.slice(0, turns)) {
        const res = await request(app).post('/api/chat').send({ sessionId, text, mode });
        suggestions = res.body.suggestions as string[];
      }
      return { sessionId, suggestions };
    }

    it('all lead to a real answer when sent back', async () => {
      const app = createApp({ sessions: new MemorySessionStore(), lore });
      const fallbacks: string[] = [];
      let sent = 0;

      for (let turns = 0; turns <= REPLAY.length; turns++) {
        const { suggestions } = await sessionAfter(app, turns);
        expect(suggestions.length, `after ${turns} turns`).toBeGreaterThan(0);
        for (const suggestion of suggestions) {
          // A new session for each one, so a suggestion is sent from where it was offered.
          const { sessionId } = await sessionAfter(app, turns);
          const res = await request(app)
            .post('/api/chat')
            .send({ sessionId, text: suggestion, mode });
          expect(res.status).toBe(200);
          sent++;
          if (isOutOfScope(res.body.message.text as string)) {
            fallbacks.push(`after ${turns} turns: "${suggestion}"`);
          }
        }
      }

      expect(fallbacks).toEqual([]);
      expect(sent).toBeGreaterThan(REPLAY.length);
    });
  },
);

describe('conversation memory stays on the server', () => {
  it('never sends lastEntryId or seenEntryIds, and ignores them from the client', async () => {
    const app = createApp({ sessions: new MemorySessionStore(), lore: loadLore() });
    const first = await request(app)
      .post('/api/chat')
      .send({ text: 'what about coral?', mode: 'learning' });
    const sessionId = first.body.sessionId as string;

    expect(first.body.state).not.toHaveProperty('lastEntryId');
    expect(first.body.state).not.toHaveProperty('seenEntryIds');

    // A client claiming nothing was seen still can't get the same full text again.
    const second = await request(app).post('/api/chat').send({
      sessionId,
      text: 'what about coral?',
      mode: 'learning',
      seenEntryIds: [],
      lastEntryId: null,
    });

    expect(second.status).toBe(200);
    expect(second.body.message.text).not.toBe(first.body.message.text);
  });
});
