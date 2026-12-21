import { describe, it, expect, vi } from 'vitest';
import request from 'supertest';
import { createApp } from '../../src/app.js';
import { FALLBACK_TEXT } from '../../src/services/chatService.js';
import type { AskClaude } from '../../src/ai/aiFallback.js';

describe('POST /api/chat with the AI fallback', () => {
  it('sends the AI answer, kind "ai", when no entry matches', async () => {
    const ask = vi.fn<AskClaude>(async () => ({
      onTopic: true,
      answer: 'Rivers carry salt from rocks into the sea.',
    }));
    const res = await request(createApp({ askClaude: ask }))
      .post('/api/chat')
      .send({ text: 'Why is the sea salty?', mode: 'immersion' });
    expect(res.status).toBe(200);
    expect(res.body.reply).toEqual({
      mode: 'immersion',
      kind: 'ai',
      text: 'Rivers carry salt from rocks into the sea.',
      matched: false,
      citation: null,
    });
    expect(ask).toHaveBeenCalledWith({
      text: 'Why is the sea salty?',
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
    await send('Why is the sea salty?', first.body.sessionId);
    expect(ask).toHaveBeenCalledTimes(1);
    expect(ask.mock.calls[0]![0].history).toEqual([]);
  });

  it('is off by default: the "not found" line, no AI (guard)', async () => {
    const res = await request(createApp())
      .post('/api/chat')
      .send({ text: 'Why is the sea salty?', mode: 'learning' });
    expect(res.body.reply.kind).toBe('notFound');
    expect(res.body.reply.text).toBe(FALLBACK_TEXT.learning);
  });
});
