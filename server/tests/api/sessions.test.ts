/**
 * API tests for the session routes (spec §13): status codes, error bodies, validation order,
 * the `/choices` alias, and that a refused turn changes nothing.
 */
import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { createApp } from '../../src/app.js';
import { loadContent } from '../../src/content/loader.js';
import { SessionStore } from '../../src/services/sessionStore.js';
import { createTestHarness, mergeState } from '../../src/testing/harness.js';

const content = loadContent();

/** A fresh app and its store. */
function setup() {
  const store = new SessionStore();
  return { store, agent: request(createApp({ content, store })) };
}

/** Starts a visit and returns its id. */
async function start(agent: ReturnType<typeof setup>['agent'], seed = 42): Promise<string> {
  const res = await agent.post('/api/sessions').send({ room: 'changing-sea', seed });
  expect(res.status).toBe(201);
  return res.body.sessionId as string;
}

describe('POST /api/sessions', () => {
  it('starts a visit with a UUID and the intro view', async () => {
    const { agent } = setup();
    const res = await agent.post('/api/sessions').send({ room: 'changing-sea' });
    expect(res.status).toBe(201);
    expect(res.body.sessionId).toMatch(/^[0-9a-f-]{36}$/);
    expect(res.body.reply.kind).toBe('intro');
    expect(res.body.turn).toBe(0);
  });

  it.each([
    [{}, 'missing room'],
    [{ room: 'atlantis' }, 'unknown room'],
    [{ room: 'changing-sea', seed: -1 }, 'negative seed'],
    [{ room: 'changing-sea', seed: 2_147_483_648 }, 'seed too large'],
    [{ room: 'changing-sea', seed: 1.5 }, 'fractional seed'],
    [{ room: 'changing-sea', extra: true }, 'extra field'],
  ] as [Record<string, unknown>, string][])(
    'rejects %j (%s) with 400 VALIDATION_ERROR',
    async (body) => {
      const res = await setup().agent.post('/api/sessions').send(body);
      expect(res.status).toBe(400);
      expect(res.body.error.code).toBe('VALIDATION_ERROR');
    },
  );

  it('gives the same view for the same seed', async () => {
    const { agent } = setup();
    const a = await agent.post('/api/sessions').send({ room: 'changing-sea', seed: 9 });
    const b = await agent.post('/api/sessions').send({ room: 'changing-sea', seed: 9 });
    expect({ ...a.body, sessionId: '' }).toEqual({ ...b.body, sessionId: '' });
  });
});

describe('GET /api/sessions/:id', () => {
  it('returns the last view', async () => {
    const { agent } = setup();
    const id = await start(agent);
    const turn = await agent
      .post(`/api/sessions/${id}/turns`)
      .send({ type: 'choice', choiceId: 'exhibit.mortals' });
    const res = await agent.get(`/api/sessions/${id}`);
    expect(res.status).toBe(200);
    expect(res.body).toEqual(turn.body);
  });

  it('400 for a non-UUID id, 404 SESSION_NOT_FOUND for an unknown one', async () => {
    const { agent } = setup();
    expect((await agent.get('/api/sessions/nope')).body.error.code).toBe('VALIDATION_ERROR');
    const res = await agent.get('/api/sessions/00000000-0000-4000-8000-000000000000');
    expect(res.status).toBe(404);
    expect(res.body).toEqual({
      error: { code: 'SESSION_NOT_FOUND', message: 'No visit with that id.' },
    });
  });
});

describe('POST /api/sessions/:id/turns', () => {
  it('takes a choice turn and counts it', async () => {
    const { agent } = setup();
    const id = await start(agent);
    const res = await agent
      .post(`/api/sessions/${id}/turns`)
      .send({ type: 'choice', choiceId: 'exhibit.ice-poles' });
    expect(res.status).toBe(200);
    expect(res.body.turn).toBe(1);
    expect(res.body.facts[0].eventId).toBe('CL-2020-009');
    expect(res.body.facts[0].sources[0]).toHaveProperty('url');
  });

  it('409 CHOICE_NOT_AVAILABLE leaves the stored state untouched', async () => {
    const { agent, store } = setup();
    const id = await start(agent);
    const before = structuredClone(store.get(id));
    const res = await agent
      .post(`/api/sessions/${id}/turns`)
      .send({ type: 'choice', choiceId: 'next' });
    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('CHOICE_NOT_AVAILABLE');
    expect(store.get(id)).toEqual(before);
  });

  it('floods after two rude messages; leave is then 409 and the apologise choice works', async () => {
    const { agent, store } = setup();
    const id = await start(agent);
    const turns = `/api/sessions/${id}/turns`;
    await agent.post(turns).send({ type: 'text', text: 'You are useless' });
    const flood = await agent.post(turns).send({ type: 'text', text: 'Shut up, you idiot' });
    expect(flood.status).toBe(200);
    expect(flood.body).toMatchObject({
      status: 'flooded',
      reply: { kind: 'flood' },
      effects: ['flood'],
      progress: { favourBand: 'stormy' },
    });
    expect(flood.body.choices).toEqual([{ id: 'apologise', label: 'Apologise' }]);
    expect(flood.body).not.toHaveProperty('favour');

    const before = structuredClone(store.get(id));
    const leave = await agent.post(turns).send({ type: 'choice', choiceId: 'leave' });
    expect(leave.status).toBe(409);
    expect(leave.body.error.code).toBe('CHOICE_NOT_AVAILABLE');
    expect(store.get(id)).toEqual(before);

    const calm = await agent.post(turns).send({ type: 'choice', choiceId: 'apologise' });
    expect(calm.status).toBe(200);
    expect(calm.body).toMatchObject({ status: 'active', reply: { kind: 'repent' } });
    expect(calm.body.effects).toEqual(['calm']);
    expect((await agent.get(`/api/sessions/${id}`)).body.status).toBe('active');
  });

  it('409 VISIT_ENDED after leaving, while GET still shows the ending', async () => {
    const { agent } = setup();
    const id = await start(agent);
    await agent.post(`/api/sessions/${id}/turns`).send({ type: 'choice', choiceId: 'leave' });
    const res = await agent.post(`/api/sessions/${id}/turns`).send({ type: 'text', text: 'hi' });
    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('VISIT_ENDED');
    expect((await agent.get(`/api/sessions/${id}`)).body.reply.kind).toBe('ending');
  });

  it('drives a quiz over HTTP to a token; no offered choice ever answers 501', async () => {
    const { agent } = setup();
    const id = await start(agent);
    const steps = [
      'exhibit.warming-waters',
      'next',
      'next',
      'quiz.start',
      'q.warming-waters.1.b',
      'q.warming-waters.2.a',
      'q.warming-waters.3.c',
      'leave',
    ];
    let last: request.Response | undefined;
    for (const choiceId of steps) {
      if (last) expect(last.body.choices.map((c: { id: string }) => c.id)).toContain(choiceId);
      last = await agent.post(`/api/sessions/${id}/turns`).send({ type: 'choice', choiceId });
      expect(last.status, choiceId).toBe(200);
      if (choiceId === 'quiz.start') {
        expect(last.body.quiz).toEqual({
          exhibitId: 'warming-waters',
          questionNumber: 1,
          of: 3,
          paused: false,
        });
      }
      if (choiceId === 'q.warming-waters.3.c') {
        expect(last.body).toMatchObject({ reply: { kind: 'quizResult' }, effects: ['token'] });
        expect(last.body.progress.tokens).toBe(1);
      }
    }
    expect(last?.body.ending).toMatchObject({ tokens: ['warming-waters'] });
    expect((await agent.get(`/api/sessions/${id}`)).body.reply.kind).toBe('ending');
  });

  it('validates params before the body, and before the session lookup', async () => {
    const { agent } = setup();
    const unknown = '00000000-0000-4000-8000-000000000000';
    const bad = await agent.post(`/api/sessions/${unknown}/turns`).send({ type: 'text', text: '' });
    expect(bad.status).toBe(400);
    const missing = await agent
      .post(`/api/sessions/${unknown}/turns`)
      .send({ type: 'text', text: 'hi' });
    expect(missing.status).toBe(404);
  });

  it('trims text and allows exactly 300 characters', async () => {
    const { agent } = setup();
    const id = await start(agent);
    const ok = await agent
      .post(`/api/sessions/${id}/turns`)
      .send({ type: 'text', text: `  ${'b'.repeat(300)}  ` });
    expect(ok.status).toBe(200);
  });
});

describe('POST /api/sessions/:id/choices (alias)', () => {
  it('behaves like a choice turn', async () => {
    const { agent } = setup();
    const id = await start(agent);
    const res = await agent
      .post(`/api/sessions/${id}/choices`)
      .send({ choiceId: 'exhibit.mortals' });
    expect(res.status).toBe(200);
    expect(res.body.reply.kind).toBe('exhibit');
    const bad = await agent
      .post(`/api/sessions/${id}/choices`)
      .send({ type: 'choice', choiceId: 'hub' });
    expect(bad.status).toBe(400);
  });
});

describe('test harness', () => {
  it('setState merges over the start state and rebuilds the view; getState returns it', async () => {
    const harness = createTestHarness();
    const agent = request(harness.app);
    const id = await start(agent);
    harness.setState(id, {
      currentNodeId: 'cs.hub',
      favour: -3,
      changingSea: { told: ['CL-2020-058'] },
    });
    const state = harness.getState(id);
    expect(state.favour).toBe(-3);
    expect(state.changingSea).toEqual({
      status: 'active',
      told: ['CL-2020-058'],
      review: [],
      quiz: null,
      endingId: null,
      focus: null,
      depth: {},
    });
    const view = await agent.get(`/api/sessions/${id}`);
    expect(view.body.reply.kind).toBe('hub');
    expect(view.body.progress.favourBand).toBe('cold');
  });

  it('gives each harness its own store', async () => {
    const a = createTestHarness();
    const id = await start(request(a.app));
    expect(() => createTestHarness().getState(id)).toThrow(/No session/);
  });

  it('mergeState merges objects key by key and replaces arrays', () => {
    expect(mergeState({ a: { b: 1, c: 2 }, d: [1, 2] }, { a: { c: 3 }, d: [9] })).toEqual({
      a: { b: 1, c: 3 },
      d: [9],
    });
  });
});
