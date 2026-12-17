import { describe, it, expect } from 'vitest';
import request from 'supertest';
import { createApp, CHAT_LIMIT_PER_MINUTE } from '../../src/app.js';

const question = { text: 'Tell me about the Titanic', mode: 'learning' };

describe('chat rate limit', () => {
  it('allows 30 messages a minute by default', () => {
    expect(CHAT_LIMIT_PER_MINUTE).toBe(30);
  });

  it('answers up to the limit, then replies 429 RATE_LIMITED', async () => {
    const app = createApp({ chatLimitPerMinute: 2 });
    expect((await request(app).post('/api/chat').send(question)).status).toBe(200);
    expect((await request(app).post('/api/chat').send(question)).status).toBe(200);

    const res = await request(app).post('/api/chat').send(question);
    expect(res.status).toBe(429);
    expect(res.body.error.code).toBe('RATE_LIMITED');
  });

  it('tells the client how many messages are left', async () => {
    const app = createApp({ chatLimitPerMinute: 2 });
    const res = await request(app).post('/api/chat').send(question);
    expect(res.headers['ratelimit']).toMatch(/r=1/);
  });

  it('never limits GET /api/health', async () => {
    const app = createApp({ chatLimitPerMinute: 1 });
    await request(app).post('/api/chat').send(question);
    await request(app).post('/api/chat').send(question);
    expect((await request(app).get('/api/health')).status).toBe(200);
  });
});
