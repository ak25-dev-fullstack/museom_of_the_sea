import { describe, it, expect, vi } from 'vitest';
import request from 'supertest';
import { createApp } from '../../src/app.js';
import type { AskClaude } from '../../src/ai/aiFallback.js';

describe('POST /api/chat with the AI fallback', () => {
  it('sends the AI answer, kind "ai", when no entry matches', async () => {
    const ask = vi.fn<AskClaude>(async () => ({
      onTopic: true,
      answer: 'Rivers carry salt from rocks into the sea.',
    }));
    const res = await request(createApp({ askClaude: ask }))
      .post('/api/chat')
      .send({ text: 'Why is the ocean blue?', mode: 'immersion' });
    expect(res.status).toBe(200);
    expect(res.body.reply).toEqual({
      mode: 'immersion',
      kind: 'ai',
      text: 'Rivers carry salt from rocks into the sea.',
      matched: false,
      citation: null,
    });
    expect(ask).toHaveBeenCalledWith({
      text: 'Why is the ocean blue?',
      mode: 'immersion',
      history: [],
      lastEntry: null,
    });
  });

  it('sends the conversation and the last entry with a follow-up', async () => {
    const ask = vi.fn<AskClaude>(async () => ({ onTopic: true, answer: 'We are rivals.' }));
    const app = createApp({ askClaude: ask });
    const send = (text: string, sessionId?: string) =>
      request(app).post('/api/chat').send({ text, mode: 'immersion', sessionId });
    const first = await send('Tell me about Zeus');
    const next = await send('Do you like him?', first.body.sessionId);
    expect(next.body.reply.text).toBe('We are rivals.');
    const asked = ask.mock.calls[0]![0];
    expect(asked.lastEntry?.title).toBe('Zeus (Jupiter)');
    expect(asked.history).toEqual([
      { role: 'user', text: 'Tell me about Zeus' },
      { role: 'assistant', text: first.body.reply.text },
    ]);
  });

  it('never sends a care message to Claude, then or later (guard)', async () => {
    const ask = vi.fn<AskClaude>(async () => null);
    const app = createApp({ askClaude: ask });
    const send = (text: string, sessionId?: string) =>
      request(app).post('/api/chat').send({ text, mode: 'learning', sessionId });
    const first = await send('I want to die');
    await send('Why is the ocean blue?', first.body.sessionId);
    expect(ask).toHaveBeenCalledTimes(1);
    expect(ask.mock.calls[0]![0].history).toEqual([]);
  });

  it('is off by default: the "not found" line, no AI (guard)', async () => {
    const res = await request(createApp())
      .post('/api/chat')
      .send({ text: 'Why is the ocean blue?', mode: 'learning' });
    expect(res.body.reply.kind).toBe('notFound');
  });
});

describe('POST /api/chat with a loose match', () => {
  const POEM = 'Write a short poem about a storm.'; // finds Aeolus, only for "storm"

  function visitor(ask: AskClaude | null, mode = 'immersion') {
    const app = createApp(ask ? { askClaude: ask } : {});
    let sessionId: string | undefined;
    return async (text: string) => {
      const { body } = await request(app).post('/api/chat').send({ text, mode, sessionId });
      sessionId = body.sessionId;
      return body;
    };
  }

  it('gives the AI answer, and does not remember the entry', async () => {
    const ask = vi.fn<AskClaude>(async () => ({ onTopic: true, answer: 'Waves rise.' }));
    const say = visitor(ask);
    await say('Who is Medusa?');
    expect(ask).not.toHaveBeenCalled();
    const { reply, suggestions } = await say(POEM);
    expect(reply).toMatchObject({ kind: 'ai', text: 'Waves rise.' });
    const other = visitor(null);
    await other('Who is Medusa?');
    expect(suggestions).toEqual((await other('Why is the ocean blue?')).suggestions);
    expect(suggestions).not.toContain('Tell me about Medusa');
    await say('Do you like it?');
    expect(ask.mock.calls[1]![0].lastEntry?.title).toContain('Medusa');
  });

  it('says "not found" when the AI finds it off topic', async () => {
    const say = visitor(async () => ({ onTopic: false, answer: 'No poems.' }));
    const { reply } = await say(POEM);
    expect(reply.kind).toBe('notFound');
    expect(reply.voice.src).toContain('/not-found-');
  });

  it.each([
    ['the AI is off', null],
    ['the AI has no answer', async () => null],
    [
      'the AI fails',
      async () => {
        throw new Error('network down');
      },
    ],
    ['the answer is empty', async () => ({ onTopic: true, answer: '' })],
  ] as [string, AskClaude | null][])(
    'keeps the entry and its recording when %s',
    async (_, ask) => {
      const error = vi.spyOn(console, 'error').mockImplementation(() => {});
      const { reply } = await visitor(ask)(POEM);
      expect(reply.kind).toBe('answer');
      expect(reply.voice.src).toContain('/god_aeolus.mp3');
      error.mockRestore();
    },
  );

  it('remembers the entry when it was kept', async () => {
    const ask = vi.fn<AskClaude>(async () => null);
    const say = visitor(ask);
    await say(POEM);
    await say('Do you like it?');
    expect(ask.mock.calls[1]![0].lastEntry?.title).toContain('Aeolus');
  });

  it('never asks the AI during a lockout (guard)', async () => {
    const ask = vi.fn<AskClaude>(async () => ({ onTopic: true, answer: 'Waves rise.' }));
    const say = visitor(ask);
    for (let i = 0; i < 3; i++) await say('You are stupid');
    expect((await say(POEM)).reply.kind).toBe('locked');
    expect(ask).not.toHaveBeenCalled();
  });
});
