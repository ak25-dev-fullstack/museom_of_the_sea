import { describe, expect, it } from 'vitest';
import request from 'supertest';
import type { ChatMode, ChatReply } from '@museum/shared';
import { createApp } from '../../src/app.js';

const app = createApp();

/** Poseidon's reply to the last of these messages, sent in one conversation. */
async function ask(mode: ChatMode, ...texts: string[]): Promise<ChatReply> {
  let sessionId: string | undefined;
  let reply: ChatReply | undefined;
  for (const text of texts) {
    const res = await request(app).post('/api/chat').send({ text, mode, sessionId });
    ({ sessionId, reply } = res.body);
  }
  return reply!;
}

describe('the wanted poster', () => {
  it.each([
    'Who is Odysseus?',
    'who is odyseus',
    'Who is Ulysses?',
    'Why did you punish Odysseus?',
    'Hello, who is Odysseus?',
  ])('comes with "%s"', async (text) => {
    const reply = await ask('immersion', text);
    expect(reply.text).toContain('He blinded my son');
    expect(reply.animation).toBe('wantedPoster');
  });

  it('still comes when he is annoyed and says so first', async () => {
    const reply = await ask('immersion', 'you are stupid', 'Who is Odysseus?');
    expect(reply.animation).toBe('wantedPoster');
  });

  it.each(['Who is Polyphemus?', 'Who is Zeus?', 'Who are you?', 'How do I bake a cake?'])(
    'does not come with "%s"',
    async (text) => {
      expect(await ask('immersion', text)).not.toHaveProperty('animation');
    },
  );

  it('does not drop again for "Tell me more"', async () => {
    const reply = await ask('immersion', 'Who is Odysseus?', 'Tell me more');
    expect(reply.text).toContain('I broke his raft');
    expect(reply).not.toHaveProperty('animation');
  });

  it('never comes in Learning Mode', async () => {
    const reply = await ask('learning', 'Who is Odysseus?');
    expect(reply.citation?.entryId).toBe('god_odysseus');
    expect(reply).not.toHaveProperty('animation');
  });

  it('does not come while he refuses to answer', async () => {
    const insults = ['you are stupid', 'you are ugly', 'you are an idiot'];
    const reply = await ask('immersion', ...insults, 'Who is Odysseus?');
    expect(reply.kind).toBe('locked');
    expect(reply).not.toHaveProperty('animation');
  });
});
