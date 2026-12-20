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
    expect(ask).toHaveBeenCalledWith({ text: 'Why is the sea salty?', mode: 'immersion' });
  });

  it('is off by default: the "not found" line, no AI (guard)', async () => {
    const res = await request(createApp())
      .post('/api/chat')
      .send({ text: 'Why is the sea salty?', mode: 'learning' });
    expect(res.body.reply.kind).toBe('notFound');
    expect(res.body.reply.text).toBe(FALLBACK_TEXT.learning);
  });
});
