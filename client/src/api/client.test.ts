import { afterEach, describe, expect, it, vi } from 'vitest';
import { makeView } from '../test/fixtures';
import { ApiError, getSession, sendTurn, startSession } from './client';

/** Replaces `fetch` with one that answers every call with `status` and `body`. */
function mockFetch(status: number, body: unknown) {
  const fetchMock = vi.fn().mockResolvedValue(
    new Response(JSON.stringify(body), {
      status,
      headers: { 'Content-Type': 'application/json' },
    }),
  );
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('api client', () => {
  it('starts a visit in the changing sea room', async () => {
    const fetchMock = mockFetch(201, makeView());

    const view = await startSession();

    expect(view.reply.kind).toBe('intro');
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe('/api/sessions');
    expect(init.method).toBe('POST');
    expect(JSON.parse(init.body as string)).toEqual({ room: 'changing-sea' });
  });

  it('sends a turn to the session', async () => {
    const fetchMock = mockFetch(200, makeView({ turn: 1 }));

    await sendTurn('abc', { type: 'choice', choiceId: 'exhibit.mortals' });

    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe('/api/sessions/abc/turns');
    expect(JSON.parse(init.body as string)).toEqual({
      type: 'choice',
      choiceId: 'exhibit.mortals',
    });
  });

  it('turns an error body into an ApiError with its code', async () => {
    mockFetch(404, { error: { code: 'SESSION_NOT_FOUND', message: 'No such visit.' } });

    const err = await getSession('abc').catch((e: unknown) => e);

    expect(err).toBeInstanceOf(ApiError);
    expect(err).toMatchObject({
      status: 404,
      code: 'SESSION_NOT_FOUND',
      message: 'No such visit.',
    });
  });

  it('reports a network failure as status 0', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('Failed to fetch')));

    await expect(startSession()).rejects.toMatchObject({ status: 0, code: 'NETWORK_ERROR' });
  });
});
