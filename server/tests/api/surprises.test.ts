import { describe, expect, it, vi } from 'vitest';
import express from 'express';
import request from 'supertest';
import type { ChatMode, ChatResponse } from '@museum/shared';
import type { AskClaude } from '../../src/ai/aiFallback.js';
import { createChatRouter } from '../../src/routes/chat.js';
import { getSearchIndex } from '../../src/services/chatService.js';
import { SessionStore } from '../../src/services/sessions.js';
import { isOffered, suggestionFor } from '../../src/services/suggestions.js';

const offered = getSearchIndex()
  .entries.map(({ entry }) => entry)
  .filter(isOffered);
const ids = offered.map((entry) => entry.id);
/** A question about the entry that "Surprise me" would tell first. */
const ASK_FIRST = suggestionFor(offered[0]!);

/** One visitor, without the rate limit. The surprise is always the first one allowed. */
function visitor(askClaude: AskClaude | null = null) {
  const sessions = new SessionStore();
  const app = express()
    .use(express.json())
    .use(createChatRouter(askClaude, sessions, () => 0));
  let sessionId: string | undefined;
  const say = async (text: string, mode: ChatMode = 'learning'): Promise<ChatResponse> => {
    const { body } = await request(app).post('/').send({ text, mode, sessionId });
    sessionId = body.sessionId;
    return body;
  };
  return {
    say,
    /** Asks for a surprise and gives the id of the entry it told. */
    async surprise(mode: ChatMode = 'learning') {
      await say('Surprise me', mode);
      return sessions.get(sessionId).lastEntryId;
    },
    regenerate: async () =>
      (await request(app).post('/regenerate').send({ sessionId })).body as { reply: unknown },
    offer: async () => {
      await request(app).post('/offering').send({ sessionId, mode: 'immersion', tier: 'grand' });
    },
    newAudience() {
      sessionId = undefined;
    },
  };
}

describe('"Surprise me" without repeats', () => {
  it('tells every offered entry once, then starts a new round', async () => {
    const v = visitor();
    const told: (string | null)[] = [];
    for (let i = 0; i < 2 * ids.length; i++) told.push(await v.surprise());
    const first = told.slice(0, ids.length);
    const second = told.slice(ids.length);
    expect(new Set(first)).toEqual(new Set(ids));
    expect(new Set(second)).toEqual(new Set(ids));
    expect(second[0]).not.toBe(first.at(-1));
  });

  it('skips an entry the visitor asked about, even in the other mode', async () => {
    const v = visitor();
    expect((await v.say(ASK_FIRST)).reply.citation?.entryId).toBe(ids[0]);
    await v.surprise(); // so the entry asked about is no longer the last one
    expect(await v.surprise('immersion')).toBe(ids[2]);
  });

  it('starts a new list for a New Audience', async () => {
    const v = visitor();
    expect(await v.surprise()).toBe(ids[0]);
    expect(await v.surprise()).toBe(ids[1]);
    v.newAudience();
    expect(await v.surprise()).toBe(ids[0]);
  });

  it('does not count an entry he refused to tell while locked', async () => {
    const v = visitor();
    for (let i = 0; i < 3; i++) await v.say('You are stupid', 'immersion');
    expect((await v.say('Surprise me', 'immersion')).reply.kind).toBe('locked');
    await v.offer();
    expect(await v.surprise('immersion')).toBe(ids[0]);
  });

  it('still counts an answer replaced through "Not what I asked"', async () => {
    const v = visitor(vi.fn<AskClaude>(async () => ({ onTopic: true, answer: 'Something else.' })));
    await v.say(ASK_FIRST);
    expect((await v.regenerate()).reply).not.toBeNull();
    await v.surprise();
    expect(await v.surprise()).toBe(ids[2]);
  });

  it('still answers a direct question again (guard)', async () => {
    const v = visitor();
    const first = await v.say('Who is Zeus?');
    expect((await v.say('Who is Zeus?')).reply.text).toBe(first.reply.text);
  });
});
