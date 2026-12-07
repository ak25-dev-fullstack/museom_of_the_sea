import { afterEach, describe, expect, it, vi } from 'vitest';
import { ApiError, resetConversation, sendChat } from './client';

function stubFetch(status: number, body: unknown) {
  const fetchMock = vi.fn(async () => new Response(JSON.stringify(body), { status }));
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('api client', () => {
  it('posts the chat request and returns the suggestions', async () => {
    const fetchMock = stubFetch(200, { sessionId: 's', suggestions: ['Tell me more'] });

    const res = await sendChat({ sessionId: 's', text: 'coral?', mode: 'learning' });

    expect(res.suggestions).toEqual(['Tell me more']);
    expect(fetchMock).toHaveBeenCalledWith(
      '/api/chat',
      expect.objectContaining({
        method: 'POST',
        body: JSON.stringify({ sessionId: 's', text: 'coral?', mode: 'learning' }),
      }),
    );
  });

  it('resets with an empty body when no session is given', async () => {
    const fetchMock = stubFetch(200, { sessionId: 's', suggestions: [] });

    await resetConversation();

    expect(fetchMock).toHaveBeenCalledWith('/api/reset', expect.objectContaining({ body: '{}' }));
  });

  it("throws the server's error code and message", async () => {
    stubFetch(404, { error: { code: 'SESSION_NOT_FOUND', message: 'No such session.' } });

    const request = sendChat({ sessionId: 'x', text: 'hi', mode: 'learning' });

    await expect(request).rejects.toBeInstanceOf(ApiError);
    await expect(request).rejects.toMatchObject({
      status: 404,
      code: 'SESSION_NOT_FOUND',
      message: 'No such session.',
    });
  });

  it('throws NETWORK_ERROR when the server cannot be reached', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => {
        throw new TypeError('Failed to fetch');
      }),
    );

    await expect(resetConversation()).rejects.toMatchObject({ code: 'NETWORK_ERROR', status: 0 });
  });
});
