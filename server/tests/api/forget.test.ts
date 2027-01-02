import { describe, expect, it, vi } from 'vitest';
import request from 'supertest';
import type { ChatResponse, RegenerateResponse } from '@museum/shared';
import { createApp } from '../../src/app.js';
import type { AskClaude } from '../../src/ai/aiFallback.js';

/** One visitor talking to a fresh app, with a fake AI that says the same thing every time. */
function visitor(withAi = false) {
  const ask = vi.fn<AskClaude>(async () => ({ onTopic: true, answer: 'The sea keeps it.' }));
  const app = createApp({ askClaude: withAi ? ask : null });
  let sessionId: string | undefined;
  return {
    ask,
    async say(text: string, forget?: unknown[]): Promise<ChatResponse> {
      const sent = { text, mode: 'immersion', sessionId, forget };
      const { body } = await request(app).post('/api/chat').send(sent);
      sessionId = body.sessionId;
      return body;
    },
    async regenerate(forget?: string[]): Promise<RegenerateResponse> {
      return (await request(app).post('/api/chat/regenerate').send({ sessionId, forget })).body;
    },
  };
}

const TRENCH = 'Tell me about the Mariana Trench';

describe('deleted questions', () => {
  it('no longer answers "Where is it?" from the deleted question', async () => {
    const kept = visitor();
    const trench = await kept.say(TRENCH);
    const about = (await kept.say('Where is it?')).entryId;
    expect(trench.entryId).toBeDefined();
    expect(about).toBe(trench.entryId);

    const v = visitor();
    const { exchangeId } = await v.say(TRENCH);
    expect((await v.say('Where is it?', [exchangeId!])).entryId).not.toBe(trench.entryId);
  });

  it('goes back to the question before the deleted one', async () => {
    const v = visitor();
    const medusa = await v.say('Who is Medusa?');
    const trench = await v.say(TRENCH);
    expect((await v.say('Where is she?', [trench.exchangeId!])).entryId).toBe(medusa.entryId);
  });

  it('keeps the newest entry when an older question is deleted', async () => {
    const v = visitor(true);
    const trench = await v.say(TRENCH);
    const medusa = await v.say('Who is Medusa?');
    await v.say('Do you like her?', [trench.exchangeId!]);
    const asked = v.ask.mock.calls[0]![0];
    expect(asked.lastEntry?.title).toContain('Medusa');
    expect(asked.history).toEqual([
      { role: 'user', text: 'Who is Medusa?' },
      { role: 'assistant', text: medusa.reply.text },
    ]);
  });

  it('gives the extra lines again when "Tell me more" was deleted', async () => {
    const v = visitor();
    await v.say('Who is Medusa?');
    const more = await v.say('Tell me more');
    const again = await v.say('Tell me more', [more.exchangeId!]);
    expect(again.reply.text).toBe(more.reply.text);
  });

  it('keeps his patience', async () => {
    const v = visitor();
    const insult = await v.say('You are stupid');
    expect(insult.state.patience).toBeLessThan(100);
    const next = await v.say('Who is Medusa?', [insult.exchangeId!]);
    expect(next.state.patience).toBe((await visitorAfterInsult()).state.patience);
  });

  it('cannot answer a deleted question again, and leaves it out of a better answer', async () => {
    const v = visitor(true);
    const trench = await v.say(TRENCH);
    const medusa = await v.say('Who is Medusa?');
    await v.regenerate([trench.exchangeId!]);
    expect(v.ask.mock.calls[0]![0]).toMatchObject({ history: [], lastEntry: null });

    expect((await v.regenerate([medusa.exchangeId!])).reply).toBeNull();
    const zeus = await v.say('Who is Zeus?');
    expect((await v.regenerate([zeus.exchangeId!])).reply).toBeNull();
    expect(v.ask).toHaveBeenCalledTimes(1);
  });

  it('has no id for a care reply, which is never remembered (guard)', async () => {
    expect(await visitor().say('I want to die')).not.toHaveProperty('exchangeId');
  });

  it.each([{ forget: 'not-a-list' }, { forget: [7] }, { forget: ['no spaces allowed'] }])(
    'refuses $forget (guard)',
    async ({ forget }) => {
      const app = createApp();
      const chat = { text: 'Hello', mode: 'immersion', forget };
      expect((await request(app).post('/api/chat').send(chat)).status).toBe(400);
      const again = { sessionId: 'session-1', forget };
      expect((await request(app).post('/api/chat/regenerate').send(again)).status).toBe(400);
    },
  );
});

/** The same two messages with nothing deleted, to compare his patience with. */
async function visitorAfterInsult(): Promise<ChatResponse> {
  const v = visitor();
  await v.say('You are stupid');
  return v.say('Who is Medusa?');
}
