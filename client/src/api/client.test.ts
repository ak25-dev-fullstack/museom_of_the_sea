import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError, sendChatMessage } from './client';

function lastBody(): Record<string, unknown> {
  const call = vi.mocked(fetch).mock.calls.at(-1);
  return JSON.parse(String(call?.[1]?.body)) as Record<string, unknown>;
}

describe('sendChatMessage', () => {
  beforeEach(() => {
    vi.stubGlobal(
      'fetch',
      vi.fn(
        async () =>
          new Response(
            JSON.stringify({
              reply: {
                mode: 'immersion',
                kind: 'answer',
                text: 'The sea remembers.',
                matched: true,
                citation: null,
              },
              suggestions: [],
              sessionId: 'session-1',
              state: { patience: 100, mood: 'calm', lockedUntil: null },
            }),
            { status: 200, headers: { 'Content-Type': 'application/json' } },
          ),
      ),
    );
  });

  afterEach(() => vi.unstubAllGlobals());

  it('omits sessionId when the caller has none', async () => {
    await sendChatMessage('Who is Medusa?', 'learning');

    expect(lastBody()).toEqual({ text: 'Who is Medusa?', mode: 'learning' });
  });

  it('sends the sessionId the caller was given', async () => {
    await sendChatMessage('Who killed her?', 'learning', 'session-1');

    expect(lastBody()).toEqual({
      text: 'Who killed her?',
      mode: 'learning',
      sessionId: 'session-1',
    });
  });

  it('throws an ApiError when the server rejects the message', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(
        async () =>
          new Response(
            JSON.stringify({ error: { code: 'VALIDATION_ERROR', message: 'Too long.' } }),
            {
              status: 400,
              headers: { 'Content-Type': 'application/json' },
            },
          ),
      ),
    );

    await expect(sendChatMessage('x', 'learning')).rejects.toMatchObject({
      name: 'ApiError',
      status: 400,
      code: 'VALIDATION_ERROR',
    });
    await expect(sendChatMessage('x', 'learning')).rejects.toBeInstanceOf(ApiError);
  });
});
