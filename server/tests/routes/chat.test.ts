import { describe, it, expect } from 'vitest';
import request from 'supertest';
import { createApp } from '../../src/app.js';

const app = createApp();

describe('POST /api/chat', () => {
  it('answers a Learning Mode question with a citation', async () => {
    const res = await request(app)
      .post('/api/chat')
      .send({ text: 'Tell me about the Exxon Valdez oil spill', mode: 'learning' });

    expect(res.status).toBe(200);
    expect(res.body.reply.matched).toBe(true);
    expect(res.body.reply.mode).toBe('learning');
    expect(res.body.reply.kind).toBe('answer');
    expect(res.body.reply.citation.entryId).toBe('exxon_valdez_oil_spill_1989');
  });

  it('sends the kind "notFound" when nothing matches', async () => {
    const res = await request(app)
      .post('/api/chat')
      .send({ text: 'How do I bake a cake?', mode: 'immersion' });

    expect(res.status).toBe(200);
    expect(res.body.reply.kind).toBe('notFound');
    expect(res.body.reply.matched).toBe(false);
  });

  it('answers from the mythological creatures content too', async () => {
    const res = await request(app)
      .post('/api/chat')
      .send({ text: 'Tell me about the Cretan Bull', mode: 'learning' });

    expect(res.status).toBe(200);
    expect(res.body.reply.matched).toBe(true);
    expect(res.body.reply.citation.entryId).toBe('creature_cretan_bull');
  });

  it('answers "Who are you?" with Poseidon himself', async () => {
    const res = await request(app)
      .post('/api/chat')
      .send({ text: 'Who are you?', mode: 'learning' });

    expect(res.status).toBe(200);
    expect(res.body.reply.matched).toBe(true);
    expect(res.body.reply.citation.entryId).toBe('god_poseidon');
  });

  it('answers an Immersion Mode question without a citation', async () => {
    const res = await request(app)
      .post('/api/chat')
      .send({ text: 'Tell me about the Exxon Valdez oil spill', mode: 'immersion' });

    expect(res.status).toBe(200);
    expect(res.body.reply.matched).toBe(true);
    expect(res.body.reply.citation).toBeNull();
  });

  it('rejects an unknown mode such as "scholar" with a 400', async () => {
    const res = await request(app).post('/api/chat').send({ text: 'Hello', mode: 'scholar' });
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
  });

  it('rejects empty or blank text with a 400', async () => {
    const res = await request(app).post('/api/chat').send({ text: '   ', mode: 'learning' });
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
  });

  it('rejects text over 500 characters with a 400', async () => {
    const res = await request(app)
      .post('/api/chat')
      .send({ text: 'a'.repeat(501), mode: 'learning' });
    expect(res.status).toBe(400);
  });

  it('ignores extra fields the client sends, such as patience', async () => {
    const res = await request(app)
      .post('/api/chat')
      .send({ text: 'Tell me about the Exxon Valdez oil spill', mode: 'learning', patience: 99 });
    expect(res.status).toBe(200);
    expect(Object.keys(res.body)).toEqual([
      'reply',
      'suggestions',
      'entryId',
      'exchangeId',
      'sessionId',
      'state',
      'canRegenerate',
    ]);
  });
});

describe('POST /api/chat suggestions', () => {
  it('sends up to 3 suggestions next to the reply', async () => {
    const res = await request(app)
      .post('/api/chat')
      .send({ text: 'Who is Triton?', mode: 'immersion' });
    expect(res.status).toBe(200);
    expect(res.body.suggestions).toHaveLength(3);
    expect(res.body.suggestions[0]).toMatch(/^Tell me about /);
  });

  it('never suggests what the visitor already asked about', async () => {
    // Its own app, so these messages don't count towards the rate limit of the others.
    const ownApp = createApp();
    const first = await request(ownApp)
      .post('/api/chat')
      .send({ text: 'Who is Aeolus?', mode: 'immersion' });
    expect(first.body.suggestions).not.toContain('Tell me about Aeolus');

    const { sessionId } = first.body;
    for (const text of ['Who is Odysseus?', 'Thanks', 'Tell me about Iris']) {
      const res = await request(ownApp)
        .post('/api/chat')
        .send({ text, mode: 'immersion', sessionId });
      expect(res.body.suggestions).toHaveLength(3);
      expect(res.body.suggestions).not.toContain('Tell me about Aeolus');
    }
  });
});

describe('POST /api/chat entry id', () => {
  const post = (body: object) => request(app).post('/api/chat').send(body);

  it.each(['learning', 'immersion'])('names the entry of an answer in %s mode', async (mode) => {
    const res = await post({ text: 'Who is Scylla?', mode });
    expect(res.body.entryId).toBe('creature_scylla');
  });

  it('names the same entry for a follow-up', async () => {
    const first = await post({ text: 'Who is Scylla?', mode: 'immersion' });
    const { sessionId } = first.body as { sessionId: string };
    const next = await post({ text: 'Tell me more', mode: 'immersion', sessionId });
    expect(next.body.entryId).toBe('creature_scylla');
  });

  it.each(['Hello', 'How do I bake a cake?'])('leaves it out for "%s"', async (text) => {
    const res = await post({ text, mode: 'immersion' });
    expect(res.body).not.toHaveProperty('entryId');
  });

  it('leaves it out while Poseidon refuses to answer', async () => {
    let sessionId: string | undefined;
    for (const text of ['You are stupid', 'You are stupid', 'You are stupid']) {
      const res = await post({ text, mode: 'immersion', sessionId });
      sessionId = (res.body as { sessionId: string }).sessionId;
    }
    const res = await post({ text: 'Who is Scylla?', mode: 'immersion', sessionId });
    expect(res.body.reply.kind).toBe('locked');
    expect(res.body).not.toHaveProperty('entryId');
  });
});

describe('POST /api/chat sessions', () => {
  it('sends a session id, and uses it for a follow-up', async () => {
    const first = await request(app)
      .post('/api/chat')
      .send({ text: 'Who is Medusa?', mode: 'learning' });
    const { sessionId } = first.body as { sessionId: string };
    expect(typeof sessionId).toBe('string');

    const next = await request(app)
      .post('/api/chat')
      .send({ text: 'Tell me more', mode: 'learning', sessionId });
    expect(next.body.sessionId).toBe(sessionId);
    expect(next.body.reply.text).toContain('That is all the museum holds on Medusa');
  });

  it('rejects a malformed session id with 400', async () => {
    const res = await request(app)
      .post('/api/chat')
      .send({ text: 'Hello', mode: 'learning', sessionId: '<script>' });
    expect(res.status).toBe(400);
  });

  it('starts a new session for an unknown id (guard)', async () => {
    const res = await request(app)
      .post('/api/chat')
      .send({ text: 'Tell me more', mode: 'learning', sessionId: 'abcdefgh-unknown' });
    expect(res.status).toBe(200);
    expect(res.body.sessionId).not.toBe('abcdefgh-unknown');
  });
});

describe('POST /api/chat patience', () => {
  it('starts calm and locks after three Immersion insults', async () => {
    const post = (body: object) => request(app).post('/api/chat').send(body);

    const first = await post({ text: 'Who is Medusa?', mode: 'immersion' });
    expect(first.body.state).toEqual({ patience: 100, mood: 'calm', lockedUntil: null });
    const { sessionId } = first.body as { sessionId: string };

    for (let i = 0; i < 3; i++)
      await post({ text: 'You are stupid', mode: 'immersion', sessionId });
    const locked = await post({ text: 'Who is Zeus?', mode: 'immersion', sessionId });
    expect(locked.body.reply.kind).toBe('locked');
    expect(locked.body.state.mood).toBe('furious');
    expect(locked.body.state.lockedUntil).toBeGreaterThan(Date.now());
    expect(locked.body.suggestions).toEqual([]);

    const other = await post({ text: 'Who is Zeus?', mode: 'immersion' });
    expect(other.body.reply.kind).toBe('answer');
  });

  it('keeps an insult sent while Claude is still answering', async () => {
    let finishClaude = (): void => {};
    let claudeAsked = (): void => {};
    const asked = new Promise<void>((resolve) => (claudeAsked = resolve));
    const slowApp = createApp({
      askClaude: () => {
        claudeAsked();
        return new Promise((resolve) => (finishClaude = () => resolve(null)));
      },
    });
    const post = (body: object) => request(slowApp).post('/api/chat').send(body);

    const first = await post({ text: 'Who is Medusa?', mode: 'immersion' });
    const { sessionId } = first.body as { sessionId: string };
    const slow = post({ text: 'How do I bake a cake?', mode: 'immersion', sessionId }).then(
      (res) => res,
    );
    await asked;
    await post({ text: 'You are stupid', mode: 'immersion', sessionId });
    finishClaude();
    await slow;

    const next = await post({ text: 'Who is Medusa?', mode: 'learning', sessionId });
    expect(next.body.state.patience).toBe(66);
  });
});
