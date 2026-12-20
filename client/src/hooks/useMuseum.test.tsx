// @vitest-environment jsdom
// The client has no shared test setup, so this file sets up its own DOM.
import '@testing-library/jest-dom/vitest';
import { act, cleanup, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { ChatMode, ChatResponse, Mood, ReplyKind } from '@museum/shared';
import { ApiError, sendChatMessage } from '../api/client';
import { useMuseumChat } from './useMuseum';

vi.mock('../api/client', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../api/client')>()),
  sendChatMessage: vi.fn(),
}));

let replyCount = 0;

function makeResponse(
  sessionId: string,
  mood: Mood = 'calm',
  kind: ReplyKind = 'answer',
): ChatResponse {
  return {
    reply: {
      mode: 'immersion',
      kind,
      text: kind === 'insult' ? 'Careful, mortal.' : 'The sea remembers.',
      matched: kind === 'answer',
      citation: null,
    },
    suggestions: [],
    sessionId,
    state: { patience: 100, mood, lockedUntil: null },
  };
}

function sentSessionIds(): Array<string | undefined> {
  return vi.mocked(sendChatMessage).mock.calls.map((call) => call[2]);
}

describe('useMuseumChat sessionId', () => {
  beforeEach(() => {
    replyCount = 0;
    vi.mocked(sendChatMessage).mockReset();
    vi.mocked(sendChatMessage).mockImplementation(async (_text: string, _mode: ChatMode) =>
      makeResponse(`session-${++replyCount}`),
    );
  });

  afterEach(cleanup);

  it('sends no sessionId on the first message and the latest id after that', async () => {
    const { result } = renderHook(() => useMuseumChat());

    await act(async () => {
      await result.current.sendMessage('Who is Medusa?');
    });
    await act(async () => {
      await result.current.sendMessage('Who killed her?');
    });
    await act(async () => {
      await result.current.sendMessage('And then?');
    });

    expect(sentSessionIds()).toEqual([undefined, 'session-1', 'session-2']);
  });

  it('keeps the same id when the visitor switches mode', async () => {
    const { result } = renderHook(() => useMuseumChat());

    await act(async () => {
      await result.current.sendMessage('Who is Medusa?');
    });
    act(() => {
      result.current.switchMode('learning');
    });
    await act(async () => {
      await result.current.sendMessage('Who killed her?');
    });

    expect(result.current.mode).toBe('learning');
    expect(sentSessionIds()).toEqual([undefined, 'session-1']);
  });

  it('sends the id again when a message is edited and resent', async () => {
    const { result } = renderHook(() => useMuseumChat());

    await act(async () => {
      await result.current.sendMessage('Who is Medusa?');
    });
    const userId = result.current.messages.find((m) => m.sender === 'user')?.id;
    expect(userId).toBeDefined();

    await act(async () => {
      await result.current.editMessage(userId as string, 'Who killed Medusa?');
    });

    expect(sentSessionIds()).toEqual([undefined, 'session-1']);
  });

  it('starts a new session after resetChat', async () => {
    const { result } = renderHook(() => useMuseumChat());

    await act(async () => {
      await result.current.sendMessage('Who is Medusa?');
    });
    act(() => {
      result.current.resetChat();
    });
    await act(async () => {
      await result.current.sendMessage('Who is Poseidon?');
    });

    expect(sentSessionIds()).toEqual([undefined, undefined]);
  });

  it('keeps the previous id when a reply fails', async () => {
    const { result } = renderHook(() => useMuseumChat());

    await act(async () => {
      await result.current.sendMessage('Who is Medusa?');
    });
    vi.mocked(sendChatMessage).mockRejectedValueOnce(new Error('offline'));
    await act(async () => {
      await result.current.sendMessage('Who killed her?');
    });
    await act(async () => {
      await result.current.sendMessage('Tell me more');
    });

    expect(sentSessionIds()).toEqual([undefined, 'session-1', 'session-1']);
  });
});

describe('useMuseumChat mood', () => {
  let moods: Mood[];

  beforeEach(() => {
    replyCount = 0;
    moods = ['agitated', 'furious'];
    vi.mocked(sendChatMessage).mockReset();
    vi.mocked(sendChatMessage).mockImplementation(async (_text: string, _mode: ChatMode) =>
      makeResponse(`session-${++replyCount}`, moods.shift() ?? 'calm'),
    );
  });

  afterEach(cleanup);

  it('starts calm and follows the mood of every reply', async () => {
    const { result } = renderHook(() => useMuseumChat());
    expect(result.current.mood).toBe('calm');

    await act(async () => {
      await result.current.sendMessage('You are stupid');
    });
    expect(result.current.mood).toBe('agitated');

    await act(async () => {
      await result.current.sendMessage('Say that again');
    });
    expect(result.current.mood).toBe('furious');
  });

  it('keeps the mood when the visitor switches mode', async () => {
    const { result } = renderHook(() => useMuseumChat());

    await act(async () => {
      await result.current.sendMessage('You are stupid');
    });
    act(() => {
      result.current.switchMode('learning');
    });

    expect(result.current.mood).toBe('agitated');
  });

  it('returns to calm after resetChat', async () => {
    const { result } = renderHook(() => useMuseumChat());

    await act(async () => {
      await result.current.sendMessage('You are stupid');
    });
    act(() => {
      result.current.resetChat();
    });

    expect(result.current.mood).toBe('calm');
  });

  it('keeps the previous mood when a reply fails', async () => {
    const { result } = renderHook(() => useMuseumChat());

    await act(async () => {
      await result.current.sendMessage('You are stupid');
    });
    vi.mocked(sendChatMessage).mockRejectedValueOnce(new Error('offline'));
    await act(async () => {
      await result.current.sendMessage('And again?');
    });

    expect(result.current.mood).toBe('agitated');
  });
});

describe('useMuseumChat insult replies', () => {
  beforeEach(() => {
    replyCount = 0;
    vi.mocked(sendChatMessage).mockReset();
    vi.mocked(sendChatMessage).mockImplementation(async (_text: string, _mode: ChatMode) =>
      makeResponse(`session-${++replyCount}`, 'calm', 'insult'),
    );
  });

  afterEach(cleanup);

  const lastPoseidon = (messages: ReturnType<typeof useMuseumChat>['messages']) => {
    const replies = messages.filter((m) => m.sender === 'poseidon');
    return replies[replies.length - 1];
  };

  it('marks a Learning Mode insult so the switch button can show', async () => {
    const { result } = renderHook(() => useMuseumChat());
    act(() => {
      result.current.switchMode('learning');
    });
    await act(async () => {
      await result.current.sendMessage('You are stupid');
    });

    expect(lastPoseidon(result.current.messages)?.isFourthWall).toBe(true);
  });

  it('leaves an Immersion Mode insult in character', async () => {
    const { result } = renderHook(() => useMuseumChat());

    await act(async () => {
      await result.current.sendMessage('You are stupid');
    });

    expect(lastPoseidon(result.current.messages)?.isFourthWall).toBeFalsy();
  });

  it('shows the rate limit message instead of the generic error line', async () => {
    const { result } = renderHook(() => useMuseumChat());
    vi.mocked(sendChatMessage).mockRejectedValueOnce(
      new ApiError(429, 'RATE_LIMITED', 'Too many messages. Wait a minute and try again.'),
    );

    await act(async () => {
      await result.current.sendMessage('You are stupid');
    });

    expect(result.current.messages[result.current.messages.length - 1]?.text).toBe(
      'Too many messages. Wait a minute and try again.',
    );
  });
});
