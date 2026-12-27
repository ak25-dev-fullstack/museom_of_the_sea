import { describe, expect, it, vi } from 'vitest';
import request from 'supertest';
import type { ChatMode, ChatResponse, RegenerateResponse } from '@museum/shared';
import { createApp } from '../../src/app.js';
import type { AiAnswer, AskClaude } from '../../src/ai/aiFallback.js';

/** One visitor talking to a fresh app with a fake AI. */
function visitor(answer: AiAnswer | null, mode: ChatMode = 'immersion') {
  const ask = vi.fn<AskClaude>(async () => answer);
  const app = createApp({ askClaude: ask });
  let sessionId: string | undefined;
  return {
    ask,
    async say(text: string): Promise<ChatResponse> {
      const { body } = await request(app).post('/api/chat').send({ text, mode, sessionId });
      sessionId = body.sessionId;
      return body;
    },
    async regenerate(): Promise<RegenerateResponse> {
      return (await request(app).post('/api/chat/regenerate').send({ sessionId })).body;
    },
  };
}

const STORM: AiAnswer = { onTopic: true, answer: 'The storm I sent to break his raft.' };

describe('POST /api/chat/regenerate', () => {
  it('answers again with the conversation, the entry before and the answer that missed', async () => {
    const v = visitor(STORM);
    const first = await v.say('Tell me about Odysseus');
    const wrong = await v.say('What storm?');
    expect(wrong.canRegenerate).toBe(true);
    expect(v.ask).not.toHaveBeenCalled();

    expect((await v.regenerate()).reply).toEqual({
      mode: 'immersion',
      kind: 'ai',
      text: STORM.answer,
      matched: false,
      citation: null,
    });
    const asked = v.ask.mock.calls[0]![0];
    expect(asked.text).toBe('What storm?');
    expect(asked.history).toEqual([
      { role: 'user', text: 'Tell me about Odysseus' },
      { role: 'assistant', text: first.reply.text },
    ]);
    expect(asked.lastEntry?.title).toContain('Odysseus');
    expect(asked.missed?.answer).toBe(wrong.reply.text);
    expect(asked.missed?.entry?.title).toContain('Aeolus');
  });

  it('goes back to the entry before, and remembers the new answer', async () => {
    const v = visitor(STORM);
    await v.say('Tell me about Odysseus');
    await v.say('What storm?');
    await v.regenerate();

    await v.say('Do you like him?');
    const asked = v.ask.mock.calls[1]![0];
    expect(asked.lastEntry?.title).toContain('Odysseus');
    expect(asked.history?.at(-1)).toEqual({ role: 'assistant', text: STORM.answer });
  });

  it('stays on the entry the question named', async () => {
    const v = visitor({ onTopic: true, answer: 'Clear and calm.' });
    await v.say('Who is Medusa?');
    await v.say('What was the weather like when the Titanic sank?');
    await v.regenerate();

    await v.say('Do you like it?');
    expect(v.ask.mock.calls[1]![0].lastEntry?.title).toContain('Titanic');
  });

  it('works once per question', async () => {
    const v = visitor(STORM);
    await v.say('What storm?');
    expect((await v.regenerate()).reply).not.toBeNull();
    expect((await v.regenerate()).reply).toBeNull();
    expect(v.ask).toHaveBeenCalledTimes(1);
  });

  it('keeps the old answer when the AI has none', async () => {
    const v = visitor(null);
    const { reply } = await v.say('Who is Zeus?');
    expect((await v.regenerate()).reply).toBeNull();

    await v.say('Do you like him?');
    const asked = v.ask.mock.calls[1]![0];
    expect(asked.lastEntry?.title).toContain('Zeus');
    expect(asked.history?.at(-1)?.text).toBe(reply.text);
  });

  it.each(['I want to die', 'You are stupid', 'Hello', 'Help', 'Surprise me'])(
    'is not offered after "%s", not even for the question before (guard)',
    async (text) => {
      const v = visitor(STORM);
      await v.say('Who is Zeus?');
      expect((await v.say(text)).canRegenerate).toBe(false);
      expect((await v.regenerate()).reply).toBeNull();
      expect(v.ask).not.toHaveBeenCalled();
    },
  );

  it('is not offered during a lockout (guard)', async () => {
    const v = visitor(STORM);
    for (let i = 0; i < 3; i++) await v.say('You are stupid');
    const locked = await v.say('Who is Zeus?');
    expect(locked.reply.kind).toBe('locked');
    expect(locked.canRegenerate).toBe(false);
    expect((await v.regenerate()).reply).toBeNull();
  });

  it('is not offered with the AI off (guard)', async () => {
    const app = createApp();
    const { body } = await request(app)
      .post('/api/chat')
      .send({ text: 'Who is Zeus?', mode: 'learning' });
    expect(body.canRegenerate).toBe(false);
    const res = await request(app).post('/api/chat/regenerate').send({ sessionId: body.sessionId });
    expect(res.body).toEqual({ reply: null });
  });

  it('needs a valid sessionId (guard)', async () => {
    const res = await request(createApp()).post('/api/chat/regenerate').send({});
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
  });
});
