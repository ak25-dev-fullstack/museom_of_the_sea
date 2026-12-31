import { describe, expect, it, vi } from 'vitest';
import request from 'supertest';
import type { ChatMode, ChatResponse } from '@museum/shared';
import { createApp } from '../../src/app.js';
import { limitCharactersPerDay, type Speak } from '../../src/ai/aiVoice.js';

/** One visitor with the voice on, and a fake ElevenLabs. The AI fallback is off. */
function visitor(limit = Infinity) {
  const speak = vi.fn<Speak>(async (text) => ({
    audio: Buffer.from('mp3'),
    cues: [{ text, start: 0, end: 1 }],
  }));
  const app = createApp({ speak: limitCharactersPerDay(speak, limit) });
  let sessionId: string | undefined;
  const say = async (text: string, mode: ChatMode = 'immersion') => {
    const { body } = await request(app)
      .post('/api/chat')
      .send({ text, mode, sessionId, voice: true });
    sessionId = body.sessionId;
    return (body as ChatResponse).reply;
  };
  return { speak, say };
}

describe('the voice of replies put together on the spot', () => {
  it.each([
    ['nothing more on a follow-up', ['Who is Medusa?', 'How old is she?'], 'Ask instead of'],
    [
      'a fact only Learning Mode has',
      ['What happened to the Titanic?', 'How many people died?'],
      'Learning Mode',
    ],
    ['"Tell me more" again', ['Who is Medusa?', 'Tell me more', 'Tell me more'], 'I have said all'],
    ['"Explain that"', ['Who is Medusa?', 'Explain that'], 'Then hear only this'],
    ['a broad question', ['gods'], 'Many tales lie in my halls'],
    ['a one-sentence answer', ['Tell me about Odysseus', 'Who blinded him?'], 'blinded'],
  ])('speaks %s, word for word', async (_name, messages, words) => {
    const { speak, say } = visitor();
    for (const message of messages.slice(0, -1)) await say(message);
    expect(speak).not.toHaveBeenCalled(); // those replies are recorded
    const reply = await say(messages.at(-1)!);
    expect(reply.text).toContain(words);
    expect(speak).toHaveBeenCalledExactlyOnceWith(reply.text);
    expect(reply.voice?.src).toMatch(/^\/api\/voice\//);
    expect(reply.voice?.cues[0]?.text).toBe(reply.text);
  });

  it('asks ElevenLabs once for the same reply', async () => {
    const { speak, say } = visitor();
    const first = await say('gods');
    const second = await say('gods');
    expect(second.text).toBe(first.text);
    expect(second.voice).toBeDefined();
    expect(speak).toHaveBeenCalledTimes(1);
  });

  it('leaves them as text when the limit of the day is used up', async () => {
    const { speak, say } = visitor(10);
    const reply = await say('gods');
    expect(reply.text).toContain('Many tales lie in my halls');
    expect(reply.voice).toBeUndefined();
    expect(speak).not.toHaveBeenCalled();
  });

  it.each(['I want to die', 'Hello, I want to die', 'I want to kill myself'])(
    'never sends the safety message for "%s" to ElevenLabs',
    async (text) => {
      const { speak, say } = visitor();
      const reply = await say(text);
      expect(reply.kind).toBe('care');
      expect(reply.voice).toBeUndefined();
      expect(speak).not.toHaveBeenCalled();
    },
  );

  it('leaves sources silent, also when he is angry', async () => {
    const { speak, say } = visitor();
    await say('Who is Medusa?');
    expect((await say('What is your source?')).text).toMatch(/^You doubt a god\?/);
    await say('You are stupid');
    await say('Who is Medusa?');
    expect((await say('What is your source?')).text).toContain('You doubt a god?');
    expect(speak).not.toHaveBeenCalled();
  });

  it('does not pay for an opening and an answer that are both recorded', async () => {
    const { speak, say } = visitor();
    const reply = await say('Hi, who is Medusa?');
    expect(reply.text).toMatch(/^Greetings, mortal\. /);
    expect(reply.voice?.src).toContain('opening-greeting--');
    expect(speak).not.toHaveBeenCalled();
  });

  it('is silent in Learning Mode (guard)', async () => {
    const { speak, say } = visitor();
    expect((await say('gods', 'learning')).voice).toBeUndefined();
    expect(speak).not.toHaveBeenCalled();
  });
});
