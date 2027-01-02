import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  ApiError,
  regenerateReply,
  REQUEST_TIMEOUT_MS,
  sendChatMessage,
  sendOffering,
} from './client';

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

  it("says when Poseidon's voice is on", async () => {
    await sendChatMessage('Who killed her?', 'immersion', undefined, true);

    expect(lastBody()).toEqual({ text: 'Who killed her?', mode: 'immersion', voice: true });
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

it('posts an offering to the dedicated endpoint without chat text', async () => {
  const response = {
    sessionId: 'session-1',
    state: { patience: 50, mood: 'agitated', lockedUntil: null },
  };
  const fetchSpy = vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(Response.json(response));
  try {
    expect(await sendOffering('session-1', 'immersion', 'grand')).toEqual(response);
    expect(fetchSpy).toHaveBeenCalledWith(
      '/api/chat/offering',
      expect.objectContaining({ method: 'POST' }),
    );
    expect(lastBody()).toEqual({ sessionId: 'session-1', mode: 'immersion', tier: 'grand' });
  } finally {
    fetchSpy.mockRestore();
  }
});

it('asks for a better answer with only the session id', async () => {
  const fetchSpy = vi
    .spyOn(globalThis, 'fetch')
    .mockResolvedValueOnce(Response.json({ reply: null }));
  try {
    expect(await regenerateReply('session-1')).toEqual({ reply: null });
    expect(fetchSpy).toHaveBeenCalledWith(
      '/api/chat/regenerate',
      expect.objectContaining({ method: 'POST' }),
    );
    expect(lastBody()).toEqual({ sessionId: 'session-1' });
  } finally {
    fetchSpy.mockRestore();
  }
});

it('sends the deleted exchanges only when there are some', async () => {
  const fetchSpy = vi
    .spyOn(globalThis, 'fetch')
    .mockImplementation(async () => Response.json({ reply: null }));
  try {
    await sendChatMessage('Where is it?', 'learning', 'session-1', false, ['exchange-1']);
    expect(lastBody()).toMatchObject({ forget: ['exchange-1'] });
    await regenerateReply('session-1', false, ['exchange-1']);
    expect(lastBody()).toEqual({ sessionId: 'session-1', forget: ['exchange-1'] });
    await sendChatMessage('Where is it?', 'learning', 'session-1', false, []);
    expect(lastBody()).not.toHaveProperty('forget');
  } finally {
    fetchSpy.mockRestore();
  }
});

describe('the time limit', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it('stops a request that never gets an answer', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(
        (_url: string, init: RequestInit) =>
          new Promise((_resolve, reject) => {
            init.signal?.addEventListener('abort', () => reject(init.signal?.reason));
          }),
      ),
    );
    const onError = vi.fn();
    void sendChatMessage('Who is Medusa?', 'learning').catch(onError);

    await vi.advanceTimersByTimeAsync(REQUEST_TIMEOUT_MS - 1);
    expect(onError).not.toHaveBeenCalled();

    await vi.advanceTimersByTimeAsync(1);
    expect(onError).toHaveBeenCalledWith(expect.any(ApiError));
    expect(onError).toHaveBeenCalledWith(expect.objectContaining({ status: 0, code: 'TIMEOUT' }));
  });

  it('stops a reply that starts but never finishes', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async (_url: string, init: RequestInit) => {
        const body = new ReadableStream({
          start(stream) {
            stream.enqueue(new TextEncoder().encode('{"sessionId":'));
            init.signal?.addEventListener('abort', () => stream.error(init.signal?.reason));
          },
        });
        return new Response(body, { status: 200 });
      }),
    );
    const onError = vi.fn();
    void sendChatMessage('Who is Medusa?', 'learning').catch(onError);

    await vi.advanceTimersByTimeAsync(REQUEST_TIMEOUT_MS);

    expect(onError).toHaveBeenCalledWith(expect.objectContaining({ status: 0, code: 'TIMEOUT' }));
  });

  it('still returns a slow reply that arrives in time', async () => {
    const reply = { sessionId: 'session-1' };
    vi.stubGlobal(
      'fetch',
      vi.fn(
        () =>
          new Promise((resolve) => {
            setTimeout(() => resolve(Response.json(reply)), REQUEST_TIMEOUT_MS - 1);
          }),
      ),
    );
    const result = sendChatMessage('Who is Medusa?', 'learning');

    await vi.advanceTimersByTimeAsync(REQUEST_TIMEOUT_MS - 1);

    expect(await result).toEqual(reply);
    expect(vi.getTimerCount()).toBe(0);
  });
});
