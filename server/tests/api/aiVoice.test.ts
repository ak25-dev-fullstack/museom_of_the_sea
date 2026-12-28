import { describe, expect, it, vi } from 'vitest';
import request from 'supertest';
import type { ChatRequest } from '@museum/shared';
import { createApp } from '../../src/app.js';
import type { AskClaude } from '../../src/ai/aiFallback.js';
import type { Speak } from '../../src/ai/aiVoice.js';

const ANSWER = 'My waves scatter the light.';
const CUES = [{ text: ANSWER, start: 0, end: 2 }];
/** A question no entry answers, so the AI does. */
const AI_QUESTION: ChatRequest = { text: 'Why is the ocean blue?', mode: 'immersion', voice: true };

function setUp(
  speech: Awaited<ReturnType<Speak>> = { audio: Buffer.from('0123456789'), cues: CUES },
) {
  const speak = vi.fn<Speak>(async () => speech);
  const askClaude = vi.fn<AskClaude>(async () => ({ onTopic: true, answer: ANSWER }));
  const app = createApp({ askClaude, speak });
  const send = async (body: object) => (await request(app).post('/api/chat').send(body)).body;
  return { app, speak, send };
}

describe("the voice of the AI's answers", () => {
  it('comes with the answer, and its audio can be fetched whole or in part', async () => {
    const { app, speak, send } = setUp();
    const { reply } = await send(AI_QUESTION);
    expect(speak).toHaveBeenCalledExactlyOnceWith(ANSWER);
    expect(reply).toMatchObject({ kind: 'ai', text: ANSWER, voice: { cues: CUES } });
    expect(reply.voice.src).toMatch(/^\/api\/voice\/[\w-]+\.mp3$/);

    const whole = await request(app).get(reply.voice.src);
    expect(whole.status).toBe(200);
    expect(whole.headers['content-type']).toBe('audio/mpeg');
    expect(whole.body.toString()).toBe('0123456789');

    // Safari asks for the first two bytes before it plays anything.
    const part = await request(app).get(reply.voice.src).set('Range', 'bytes=0-1');
    expect(part.status).toBe(206);
    expect(part.headers['content-range']).toBe('bytes 0-1/10');
    expect(part.body.toString()).toBe('01');

    const beyond = await request(app).get(reply.voice.src).set('Range', 'bytes=50-');
    expect(beyond.status).toBe(416);
  });

  it('comes with a better answer too', async () => {
    const { app, speak, send } = setUp();
    const { sessionId, reply } = await send({ ...AI_QUESTION, text: 'Who is Zeus?' });
    expect(reply.voice.src).toContain('/audio/poseidon/replies/');
    expect(speak).not.toHaveBeenCalled();
    const again = await request(app).post('/api/chat/regenerate').send({ sessionId, voice: true });
    expect(again.body.reply.voice.cues).toEqual(CUES);
  });

  it.each([
    ['the voice is off', { ...AI_QUESTION, voice: undefined }],
    ['the voice is not a true or false', { ...AI_QUESTION, voice: 'yes' }],
    ['it is Learning Mode', { ...AI_QUESTION, mode: 'learning' }],
    ['the visitor may be in danger', { ...AI_QUESTION, text: 'I want to die' }],
  ])('is not made when %s', async (_name, body) => {
    const { speak, send } = setUp();
    const { reply } = await send(body);
    expect(speak).not.toHaveBeenCalled();
    expect(reply.voice).toBeUndefined();
  });

  it('is left out when it could not be made', async () => {
    const { send } = setUp(null);
    const { reply } = await send(AI_QUESTION);
    expect(reply.text).toBe(ANSWER);
    expect(reply.voice).toBeUndefined();
  });

  it('gives 404 for a clip that is gone', async () => {
    const res = await request(setUp().app).get('/api/voice/nothing.mp3');
    expect(res.status).toBe(404);
  });
});
