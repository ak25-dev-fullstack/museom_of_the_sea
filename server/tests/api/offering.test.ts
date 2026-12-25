import { describe, expect, it } from 'vitest';
import request from 'supertest';
import type { ChatMode } from '@museum/shared';
import { createApp } from '../../src/app.js';
import { PATIENCE_AFTER_LOCKOUT } from '../../src/services/patience.js';

/** One visitor talking to a fresh app. */
function visitor(mode: ChatMode = 'immersion') {
  const app = createApp();
  let sessionId: string | undefined;
  return {
    async say(text: string) {
      const { body } = await request(app).post('/api/chat').send({ text, mode, sessionId });
      sessionId = body.sessionId;
      return body;
    },
    async offer(tier = 'grand') {
      return request(app).post('/api/chat/offering').send({ sessionId, mode, tier });
    },
    async lockOut() {
      for (let i = 0; i < 3; i++) await this.say('You are stupid');
    },
  };
}

describe('POST /api/chat/offering', () => {
  it('ends a lockout, and the conversation goes on where it was', async () => {
    const v = visitor();
    await v.say('Who is Medusa?');
    await v.lockOut();
    expect((await v.say('who killed her?')).reply.kind).toBe('locked');

    const res = await v.offer('minor');
    expect(res.status).toBe(200);
    expect(res.body.state).toEqual({
      patience: PATIENCE_AFTER_LOCKOUT,
      mood: 'agitated',
      lockedUntil: null,
    });

    // Still about Medusa. In Immersion Mode he points to Learning Mode for the record.
    const followUp = await v.say('who killed her?');
    expect(followUp.reply.text).toContain('Medusa');
    expect(followUp.sessionId).toBe(res.body.sessionId);
  });

  it('works on every lockout, while a typed apology works only once', async () => {
    const v = visitor();
    await v.lockOut();
    expect((await v.say('sorry')).state.lockedUntil).toBeNull();
    for (let round = 0; round < 2; round++) {
      await v.lockOut();
      expect((await v.say('sorry')).reply.kind).toBe('locked');
      expect((await v.offer()).body.state.lockedUntil).toBeNull();
    }
  });

  it('changes nothing when he is not locked (guard)', async () => {
    const v = visitor();
    await v.say('You are stupid');
    const res = await v.offer();
    expect(res.body.state).toEqual({ patience: 66, mood: 'agitated', lockedUntil: null });
  });

  it('refuses a bad request with the usual error shape (guard)', async () => {
    const app = createApp();
    const bad = [
      {},
      { sessionId: 'short', mode: 'immersion', tier: 'grand' },
      { sessionId: 'abcdefgh-1234', mode: 'loud', tier: 'grand' },
      { sessionId: 'abcdefgh-1234', mode: 'immersion', tier: 'anchovy' },
    ];
    for (const body of bad) {
      const res = await request(app).post('/api/chat/offering').send(body);
      expect(res.status).toBe(400);
      expect(res.body.error.code).toBe('VALIDATION_ERROR');
    }
  });
});
