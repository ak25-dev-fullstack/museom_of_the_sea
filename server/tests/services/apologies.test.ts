import { describe, expect, it } from 'vitest';
import request from 'supertest';
import { createApp } from '../../src/app.js';
import { answerMessage, isApology } from '../../src/services/chatService.js';
import {
  applyPatience,
  INSULT_COST,
  LOCKOUT_MS,
  NO_PARDON_TEXT,
  PARDON_TEXT,
  PATIENCE_AFTER_LOCKOUT,
} from '../../src/services/patience.js';

describe('isApology', () => {
  it.each([
    'sorry',
    "I'm so sorry, Poseidon",
    'please forgive me',
    'Sorry for calling you stupid',
    "I'm sorry I was rude",
    'Sorry about that',
    'Sorry, who is Zeus?',
  ])('accepts "%s"', (text) => {
    expect(isApology(text)).toBe(true);
    expect(answerMessage(text, 'immersion').kind).not.toBe('insult');
  });

  it.each([
    "Sorry you're so stupid",
    'Sorry for calling you stupid, but you are stupid',
    'I am not sorry for calling you stupid',
    'You are stupid',
    'Who is Zeus?',
  ])('does not accept "%s" (guard)', (text) => expect(isApology(text)).toBe(false));

  it('keeps an insult dressed as an apology an insult (guard)', () => {
    expect(answerMessage("Sorry you're so stupid", 'immersion').kind).toBe('insult');
    const twoFaced = 'Sorry for calling you stupid, but you are stupid';
    expect(answerMessage(twoFaced, 'immersion').kind).toBe('insult');
  });
});

describe('apologies and patience', () => {
  const sorry = answerMessage('sorry', 'immersion');
  const locked = { patience: 0, lockedUntil: LOCKOUT_MS };

  it('makes up for one insult', () => {
    const angry = { patience: 100 - INSULT_COST, lockedUntil: null };
    expect(applyPatience(angry, sorry, 'immersion', 0, true).patience.patience).toBe(100);
  });

  it('ends the first lockout, in either mode', () => {
    for (const mode of ['immersion', 'learning'] as const) {
      const result = applyPatience(locked, answerMessage('sorry', mode), mode, 0, true);
      expect(result.reply.kind).toBe('smallTalk');
      expect(result.reply.text).toBe(PARDON_TEXT[mode]);
      expect(result.patience).toEqual({
        patience: PATIENCE_AFTER_LOCKOUT,
        lockedUntil: null,
        pardoned: true,
      });
    }
  });

  it('ends a lockout with the pardon line when the rest of the apology is not a question', () => {
    const reply = answerMessage('Sorry for not listening', 'immersion');
    expect(reply.kind).toBe('smallTalk');
    const result = applyPatience(locked, reply, 'immersion', 0, true);
    expect(result.reply.text).toBe(PARDON_TEXT.immersion);
  });

  it('still answers a question after an apology (guard)', () => {
    expect(answerMessage('Sorry, who is Zeus?', 'immersion').kind).toBe('answer');
  });

  it('does not end a second lockout (guard)', () => {
    const again = { ...locked, pardoned: true };
    const result = applyPatience(again, sorry, 'immersion', 0, true);
    expect(result.reply.kind).toBe('locked');
    expect(result.reply.text).toBe(NO_PARDON_TEXT.immersion);
    expect(result.patience).toEqual(again);
  });

  it('works through the API: locked, sorry, talking, locked again, sorry refused', async () => {
    const app = createApp();
    let sessionId: string | undefined;
    const say = async (text: string) => {
      const { body } = await request(app)
        .post('/api/chat')
        .send({ text, mode: 'immersion', sessionId });
      sessionId = body.sessionId;
      return body;
    };
    for (let i = 0; i < 3; i++) await say('You are stupid');
    expect((await say('Who is Zeus?')).reply.text).toContain('apology');
    const pardon = await say('Sorry for calling you stupid');
    expect(pardon.reply.kind).toBe('smallTalk');
    expect(pardon.state).toEqual({
      patience: 50,
      mood: 'agitated',
      lockedUntil: null,
      apologySpent: true,
    });
    expect((await say('Who is Zeus?')).reply.kind).toBe('answer');
    for (let i = 0; i < 2; i++) await say('You are stupid');
    expect((await say('sorry')).reply.kind).toBe('locked');
  });
});
