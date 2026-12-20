// @vitest-environment jsdom
// The client has no shared test setup, so this file sets up its own DOM.
import '@testing-library/jest-dom/vitest';
import { act, cleanup, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { ChatMode, ChatResponse } from '@museum/shared';
import { sendChatMessage } from '../api/client';
import { useMuseumChat } from './useMuseum';

vi.mock('../api/client', () => ({ sendChatMessage: vi.fn() }));

let replyCount = 0;

function makeResponse(sessionId: string): ChatResponse {
  return {
    reply: {
      mode: 'immersion',
      kind: 'answer',
      text: 'The sea remembers.',
      matched: true,
      citation: null,
    },
    suggestions: [],
    sessionId,
    state: { patience: 100, mood: 'calm', lockedUntil: null },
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
