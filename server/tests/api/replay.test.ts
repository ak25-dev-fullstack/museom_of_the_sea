/**
 * The replay test (change R2): the test conversation that started the rework, sent through the
 * real API in one session. None of it may get the out-of-scope reply, no reply may repeat an
 * earlier one, and every reply that tells an entry keeps its myth/history label.
 */
import { describe, expect, it } from 'vitest';
import request from 'supertest';
import { createApp } from '../../src/app.js';
import { loadLore, MemorySessionStore } from '../../src/models/storage.js';
import { OUT_OF_SCOPE_REPLY } from '../../src/controllers/conversationController.js';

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

      expect(message.text, text).not.toBe(OUT_OF_SCOPE_REPLY);
      expect(texts, `"${text}" repeated an earlier reply`).not.toContain(message.text);
      expect(message.kind, text).toBe(EXPECTED_KIND[text]);
      if (mode === 'immersion') expect(message.citations, text).toBeUndefined();
      texts.push(message.text);
    }
  });
});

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
