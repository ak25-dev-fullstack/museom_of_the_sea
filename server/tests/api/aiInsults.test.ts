import { afterEach, beforeEach, describe, it, expect, vi } from 'vitest';
import request from 'supertest';
import type { ChatMode } from '@museum/shared';
import { createApp } from '../../src/app.js';
import type { AiAnswer, AskClaude } from '../../src/ai/aiFallback.js';
import { INSULT_TEXT } from '../../src/services/insults.js';
import { INSULT_LINES } from '../../src/services/patience.js';

/** Not on the word lists, and no entry matches it. */
const CREATIVE = 'Your breath could curdle milk';
const FLAGGED: AiAnswer = { onTopic: false, answer: 'How rude.', insult: true };

// The same line of each kind every time, so replies can be compared.
beforeEach(() => void vi.spyOn(Math, 'random').mockReturnValue(0));
afterEach(() => void vi.restoreAllMocks());

/** One visitor talking to a new app. */
function visitor(askClaude: AskClaude | null, mode: ChatMode = 'immersion') {
  const app = createApp({ askClaude });
  let sessionId: string | undefined;
  const say = async (text: string) => {
    const { body } = await request(app).post('/api/chat').send({ text, mode, sessionId });
    sessionId = body.sessionId;
    return body;
  };
  const regenerate = async () =>
    (await request(app).post('/api/chat/regenerate').send({ sessionId })).body;
  return { say, regenerate };
}

describe('POST /api/chat with an insult only the AI spots', () => {
  it('costs the same as a listed insult, and locks on the third', async () => {
    const creative = visitor(async () => FLAGGED);
    const listed = visitor(null);
    for (let i = 0; i < 3; i++) {
      const mine = await creative.say(CREATIVE);
      const theirs = await listed.say('You are stupid');
      expect(mine.reply).toEqual(theirs.reply);
      expect(mine.state.patience).toBe(theirs.state.patience);
      expect(mine.state.mood).toBe(theirs.state.mood);
      expect(mine.suggestions).toEqual([]);
      expect(mine.canRegenerate).toBe(false);
    }
    const locked = await creative.say('Who is Zeus?');
    expect(locked.reply.kind).toBe('locked');
    expect(locked.state.lockedUntil).toBeGreaterThan(Date.now());
  });

  it('has a recording, like every insult line', async () => {
    const { reply } = await visitor(async () => FLAGGED).say(CREATIVE);
    expect(reply.voice.src).toContain('.mp3');
  });

  it('changes nothing in Learning Mode', async () => {
    const { reply, state } = await visitor(async () => FLAGGED, 'learning').say(CREATIVE);
    expect(reply).toMatchObject({ kind: 'insult', text: INSULT_TEXT.learning });
    expect(state).toEqual({ patience: 100, mood: 'calm', lockedUntil: null });
  });

  it('keeps an insult sent while the AI was still answering', async () => {
    let finish = (): void => {};
    let started = (): void => {};
    const asked = new Promise<void>((resolve) => (started = resolve));
    const { say } = visitor(() => {
      started();
      return new Promise((resolve) => (finish = () => resolve(FLAGGED)));
    });
    await say('Who is Medusa?');
    const slow = say(CREATIVE);
    await asked;
    await say('You are stupid');
    finish();
    expect((await slow).state.patience).toBe(32);
  });

  it('is an ordinary question when the AI does not flag it, is off or fails (guard)', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const asks: (AskClaude | null)[] = [
      null,
      async () => null,
      async () => ({ onTopic: false, answer: 'Outside the museum.', insult: false }),
      () => Promise.reject(new Error('network down')),
    ];
    for (const ask of asks) {
      const { reply, state } = await visitor(ask).say(CREATIVE);
      expect(reply.kind).toBe('notFound');
      expect(state.patience).toBe(100);
    }
  });

  it('still counts when the insult loosely matches an entry', async () => {
    const text = 'You smell like a rotten whale carcass on a hot beach';
    expect((await visitor(null).say(text)).reply.kind).toBe('answer');
    const { reply, state, suggestions, canRegenerate } = await visitor(async () => FLAGGED).say(
      text,
    );
    expect(reply).toMatchObject({ kind: 'insult', text: INSULT_LINES.calm, citation: null });
    expect(state.patience).toBe(66);
    expect(suggestions).toEqual([]);
    expect(canRegenerate).toBe(false);
  });

  it('ignores the flag when the visitor asks again (guard)', async () => {
    const { say, regenerate } = visitor(async () => FLAGGED);
    await say('Who is Medusa?');
    expect(await regenerate()).toEqual({ reply: null });
    expect((await say('You are stupid')).reply.text).toBe(INSULT_LINES.calm);
  });
});
