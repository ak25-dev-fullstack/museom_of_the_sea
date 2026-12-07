import { describe, it, expect } from 'vitest';
import request from 'supertest';
import { createApp } from '../../src/app.js';
import { loadLore, MemorySessionStore } from '../../src/models/storage.js';
import { OUT_OF_SCOPE_OPENINGS, SMALL_TALK_LINES } from '../../src/services/conversationService.js';
import { CALMING_SUGGESTION, TELL_ME_MORE } from '../../src/services/suggestionService.js';
import { TOPIC_NAMES } from '../../src/services/conversationPhrases.js';

/** Loaded once: lore never changes between tests. */
const lore = loadLore();

/** A fresh app with its own store, so tests never share sessions. */
function freshApp() {
  const sessions = new MemorySessionStore();
  return { app: createApp({ sessions, lore }), sessions };
}

/** A well-formed UUID the server never created. */
const UNKNOWN_ID = '3f2b8c1e-9a4d-4e6f-8b2a-1c3d5e7f9a0b';

async function startSession(app: ReturnType<typeof createApp>): Promise<string> {
  const res = await request(app).post('/api/chat').send({ text: 'Hello', mode: 'learning' });
  expect(res.status).toBe(200);
  return res.body.sessionId as string;
}

describe('POST /api/chat', () => {
  it('creates a session with a server-made UUID when none is sent', async () => {
    const { app } = freshApp();
    const res = await request(app).post('/api/chat').send({ text: 'Hello', mode: 'immersion' });

    expect(res.status).toBe(200);
    expect(res.body.sessionId).toMatch(/^[0-9a-f-]{36}$/);
    expect(res.body.message).toMatchObject({ sender: 'poseidon', mode: 'immersion' });
    expect(res.body.state).toMatchObject({ patience: 3, mood: 'calm', isLocked: false });
  });

  it('keeps using a session the server created', async () => {
    const { app } = freshApp();
    const id = await startSession(app);
    const res = await request(app)
      .post('/api/chat')
      .send({ sessionId: id, text: 'Again', mode: 'learning' });

    expect(res.status).toBe(200);
    expect(res.body.sessionId).toBe(id);
  });

  it.each([
    ['a mode that is not learning or immersion', { text: 'Hi', mode: 'Learning' }],
    ['a missing mode', { text: 'Hi' }],
    ['empty text', { text: '', mode: 'learning' }],
    ['text that is only spaces', { text: '   ', mode: 'learning' }],
    ['text over 300 characters', { text: 'a'.repeat(301), mode: 'learning' }],
    ['text that is not a string', { text: 42, mode: 'learning' }],
    ['a sessionId the client made up', { sessionId: 'kiosk_01', text: 'Hi', mode: 'learning' }],
  ])('returns 400 for %s', async (_label, body) => {
    const { app } = freshApp();
    const res = await request(app).post('/api/chat').send(body);

    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
    expect(typeof res.body.error.message).toBe('string');
  });

  it('accepts exactly 300 characters', async () => {
    const { app } = freshApp();
    const res = await request(app)
      .post('/api/chat')
      .send({ text: 'a'.repeat(300), mode: 'learning' });

    expect(res.status).toBe(200);
  });

  it('returns 400 when there is no body at all', async () => {
    const { app } = freshApp();
    const res = await request(app).post('/api/chat');

    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
  });

  it('returns 404 for a session the server did not create', async () => {
    const { app } = freshApp();
    const res = await request(app)
      .post('/api/chat')
      .send({ sessionId: UNKNOWN_ID, text: 'Hi', mode: 'learning' });

    expect(res.status).toBe(404);
    expect(res.body.error.code).toBe('SESSION_NOT_FOUND');
  });

  it('ignores a fake patience and other state sent by the client', async () => {
    const { app, sessions } = freshApp();
    const id = await startSession(app);
    const res = await request(app)
      .post('/api/chat')
      .send({
        sessionId: id,
        text: 'Hi',
        mode: 'immersion',
        patience: 0,
        isLocked: true,
        lockoutCount: 99,
        state: { patience: 0 },
      });

    expect(res.status).toBe(200);
    expect(res.body.state).toMatchObject({ patience: 3, isLocked: false, lockoutCount: 0 });
    expect(sessions.get(id)).toMatchObject({ patience: 3, isLocked: false, lockoutCount: 0 });
  });
});

describe('POST /api/chat: answers from the lore', () => {
  const polyphemus = lore.byId.get('creature_polyphemus');
  if (!polyphemus) throw new Error('creature_polyphemus missing');

  it('answers with the best entry, its kind and its citations in learning mode', async () => {
    const { app } = freshApp();
    const res = await request(app)
      .post('/api/chat')
      .send({ text: 'Who is Polyphemus?', mode: 'learning' });

    expect(res.status).toBe(200);
    expect(res.body.message).toMatchObject({
      text: polyphemus.poseidonDialogue,
      kind: 'myth',
      mode: 'learning',
    });
    expect(res.body.message.citations).toHaveLength(polyphemus.citations.length);
    expect(res.body.message.citations[0]).toMatchObject({
      id: 'creature_polyphemus-1',
      source: polyphemus.citations[0]?.publisher,
      title: polyphemus.citations[0]?.title,
      snippet: polyphemus.historicalContext,
    });
  });

  it('labels a history entry as history', async () => {
    const { app } = freshApp();
    const res = await request(app)
      .post('/api/chat')
      .send({ text: 'Tell me about the Mariana Trench', mode: 'learning' });

    expect(res.body.message.kind).toBe('history');
  });

  it('keeps the kind but drops citations in immersion mode', async () => {
    const { app } = freshApp();
    const res = await request(app)
      .post('/api/chat')
      .send({ text: 'Who is Polyphemus?', mode: 'immersion' });

    expect(res.body.message).toMatchObject({ text: polyphemus.poseidonDialogue, kind: 'myth' });
    expect(res.body.message).not.toHaveProperty('citations');
  });

  it('gives the in-character out-of-scope reply (R4), with topics and suggestions', async () => {
    const { app } = freshApp();
    const res = await request(app)
      .post('/api/chat')
      .send({ text: 'how to bake a cake', mode: 'learning' });

    expect(res.status).toBe(200);
    const text = res.body.message.text as string;
    expect(text.startsWith(OUT_OF_SCOPE_OPENINGS.calm)).toBe(true);
    const named = Object.values(TOPIC_NAMES).filter((name) => text.includes(name));
    expect(named.length).toBeGreaterThanOrEqual(2);
    expect(named.length).toBeLessThanOrEqual(3);
    expect(res.body.suggestions).toHaveLength(3);
    expect(res.body.message).not.toHaveProperty('kind');
    expect(res.body.message).not.toHaveProperty('citations');
  });
});

describe('suggestions (R3)', () => {
  it('come with every chat reply, up to 3', async () => {
    const { app } = freshApp();
    const res = await request(app)
      .post('/api/chat')
      .send({ text: 'what about coral?', mode: 'immersion' });

    expect(res.body.suggestions[0]).toBe(TELL_ME_MORE);
    expect(res.body.suggestions.length).toBeLessThanOrEqual(3);
  });

  it.each([2, 1] as const)('offer the calming option at patience %i', async (patience) => {
    const { app, sessions } = freshApp();
    const id = await startSession(app);
    const state = sessions.get(id);
    if (!state) throw new Error('session missing');
    sessions.save(id, { ...state, patience });

    const res = await request(app)
      .post('/api/chat')
      .send({ sessionId: id, text: 'what about coral?', mode: 'immersion' });
    expect(res.body.suggestions).toContain(CALMING_SUGGESTION);

    // Sending it back gets an apology line, not the out-of-scope reply.
    const calmed = await request(app)
      .post('/api/chat')
      .send({ sessionId: id, text: CALMING_SUGGESTION, mode: 'immersion' });
    const mood = patience === 2 ? 'agitated' : 'furious';
    expect(SMALL_TALK_LINES.apology[mood]).toContain(calmed.body.message.text);
  });

  it('do not offer the calming option while Poseidon is calm', async () => {
    const { app } = freshApp();
    const res = await request(app).post('/api/chat').send({ text: 'hello', mode: 'immersion' });

    expect(res.body.suggestions).not.toContain(CALMING_SUGGESTION);
  });
});

describe('POST /api/reset', () => {
  it('creates a session and greets when none is sent', async () => {
    const { app } = freshApp();
    const res = await request(app).post('/api/reset').send({});

    expect(res.status).toBe(200);
    expect(res.body.sessionId).toMatch(/^[0-9a-f-]{36}$/);
    expect(res.body.state.patience).toBe(3);
    expect(res.body.suggestions).toHaveLength(3);
  });

  it('resets an existing session and keeps its id and mode', async () => {
    const { app } = freshApp();
    const created = await request(app).post('/api/chat').send({ text: 'Hi', mode: 'immersion' });
    const id = created.body.sessionId as string;
    const res = await request(app).post('/api/reset').send({ sessionId: id });

    expect(res.status).toBe(200);
    expect(res.body.sessionId).toBe(id);
    expect(res.body.message.mode).toBe('immersion');
  });

  it('returns 400 for a sessionId that is not a UUID', async () => {
    const { app } = freshApp();
    const res = await request(app).post('/api/reset').send({ sessionId: 'kiosk_01' });

    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
  });

  it('returns 404 for a session the server did not create', async () => {
    const { app } = freshApp();
    const res = await request(app).post('/api/reset').send({ sessionId: UNKNOWN_ID });

    expect(res.status).toBe(404);
    expect(res.body.error.code).toBe('SESSION_NOT_FOUND');
  });

  it('ignores a fake patience sent by the client', async () => {
    const { app } = freshApp();
    const res = await request(app).post('/api/reset').send({ patience: 1, wrathMode: true });

    expect(res.status).toBe(200);
    expect(res.body.state).toMatchObject({ patience: 3, wrathMode: false });
  });
});

describe('POST /api/tribute', () => {
  it.each([
    ['a missing sessionId', { offeringId: 'off_shell' }],
    ['a missing offeringId', { sessionId: UNKNOWN_ID }],
    ['an empty offeringId', { sessionId: UNKNOWN_ID, offeringId: '' }],
    ['a sessionId that is not a UUID', { sessionId: 'kiosk_01', offeringId: 'off_shell' }],
  ])('returns 400 for %s', async (_label, body) => {
    const { app } = freshApp();
    const res = await request(app).post('/api/tribute').send(body);

    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
  });

  it('returns 404 for a session the server did not create', async () => {
    const { app } = freshApp();
    const res = await request(app)
      .post('/api/tribute')
      .send({ sessionId: UNKNOWN_ID, offeringId: 'off_shell' });

    expect(res.status).toBe(404);
    expect(res.body.error.code).toBe('SESSION_NOT_FOUND');
  });

  it('returns 409 when the visitor is not locked out, even if the client claims to be', async () => {
    const { app } = freshApp();
    const id = await startSession(app);
    const res = await request(app)
      .post('/api/tribute')
      .send({ sessionId: id, offeringId: 'off_pearl', isLocked: true, patience: 0 });

    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('NOT_LOCKED');
  });
});

describe('error format', () => {
  it('sends { error: { code, message } } with field details, never the raw input', async () => {
    const { app } = freshApp();
    const res = await request(app).post('/api/chat').send({ text: 'secret', mode: 'loud' });

    expect(res.body.error).toMatchObject({ code: 'VALIDATION_ERROR', message: expect.any(String) });
    expect(res.body.error.details).toEqual([{ field: 'mode', message: expect.any(String) }]);
    expect(JSON.stringify(res.body)).not.toContain('loud');
  });
});
