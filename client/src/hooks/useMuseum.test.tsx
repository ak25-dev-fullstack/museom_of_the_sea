// @vitest-environment jsdom
// The client has no shared test setup, so this file sets up its own DOM.
import '@testing-library/jest-dom/vitest';
import { act, cleanup, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { ChatMode, ChatReply, ChatResponse, Mood, ReplyKind } from '@museum/shared';
import {
  ApiError,
  REQUEST_TIMEOUT_MS,
  regenerateReply,
  sendChatMessage,
  sendOffering,
} from '../api/client';
import { wait } from '../utils/wait';
import { FORBIDDEN_OFFERING_VOICE, TRIBUTE_ACCEPTANCE_VOICE } from '../content/recordings';
import { ERROR_REPLY, MIN_THINKING_MS, REJECTED_REPLY, useMuseumChat } from './useMuseum';

vi.mock('../api/client', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../api/client')>()),
  sendChatMessage: vi.fn(),
  sendOffering: vi.fn(),
  regenerateReply: vi.fn(),
}));

// Skips the thinking time, so the tests stay fast. Its own tests below check it.
vi.mock('../utils/wait', () => ({ wait: vi.fn(async () => undefined) }));

let replyCount = 0;

function makeResponse(
  sessionId: string,
  mood: Mood = 'calm',
  kind: ReplyKind = 'answer',
  lockedUntil: number | null = null,
  patience: number = kind === 'locked' ? 0 : 100,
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
    state: { patience, mood, lockedUntil },
    canRegenerate: false,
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

  it("keeps the animation that comes with a reply, such as Odysseus's poster", async () => {
    const response = makeResponse('session-1');
    response.reply.animation = 'wantedPoster';
    vi.mocked(sendChatMessage).mockResolvedValueOnce(response);
    const { result } = renderHook(() => useMuseumChat());

    await act(async () => {
      await result.current.sendMessage('Who is Odysseus?');
    });
    await act(async () => {
      await result.current.sendMessage('Who is Medusa?');
    });

    const replies = result.current.messages.filter((m) => m.sender === 'poseidon').slice(1);
    expect(replies.map((m) => m.animation)).toEqual(['wantedPoster', undefined]);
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

describe('useMuseumChat lockout', () => {
  const lockedReply = (until: number) =>
    makeResponse(`session-${++replyCount}`, 'furious', 'locked', until);

  beforeEach(() => {
    replyCount = 0;
    vi.mocked(sendChatMessage).mockReset();
    vi.mocked(sendChatMessage).mockImplementation(async (_text: string, _mode: ChatMode) =>
      lockedReply(Date.now() + 60_000),
    );
  });

  afterEach(() => {
    cleanup();
    vi.useRealTimers();
  });

  it('locks when the reply carries a future lockedUntil', async () => {
    const { result } = renderHook(() => useMuseumChat());
    expect(result.current.isLocked).toBe(false);
    expect(result.current.remainingLockoutSeconds).toBe(0);

    await act(async () => {
      await result.current.sendMessage('Shut up');
    });

    expect(result.current.isLocked).toBe(true);
    expect(result.current.remainingLockoutSeconds).toBeGreaterThan(55);
    expect(result.current.remainingLockoutSeconds).toBeLessThanOrEqual(60);
  });

  it('stays unlocked after an ordinary reply', async () => {
    vi.mocked(sendChatMessage).mockImplementation(async (_text: string, _mode: ChatMode) =>
      makeResponse(`session-${++replyCount}`),
    );
    const { result } = renderHook(() => useMuseumChat());

    await act(async () => {
      await result.current.sendMessage('Hello');
    });

    expect(result.current.isLocked).toBe(false);
    expect(result.current.remainingLockoutSeconds).toBe(0);
  });

  it('counts down and unlocks itself', async () => {
    vi.useFakeTimers({
      toFake: ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval', 'Date'],
    });
    vi.setSystemTime(new Date('2026-12-21T12:00:00.000Z'));
    vi.mocked(sendChatMessage).mockImplementation(async (_text: string, _mode: ChatMode) =>
      lockedReply(Date.now() + 3_000),
    );
    const { result } = renderHook(() => useMuseumChat());

    await act(async () => {
      await result.current.sendMessage('Shut up');
    });
    expect(result.current.isLocked).toBe(true);
    expect(result.current.remainingLockoutSeconds).toBe(3);

    act(() => {
      vi.advanceTimersByTime(1_000);
    });
    expect(result.current.remainingLockoutSeconds).toBe(2);

    act(() => {
      vi.advanceTimersByTime(3_000);
    });
    expect(result.current.isLocked).toBe(false);
    expect(result.current.remainingLockoutSeconds).toBe(0);
  });

  it('remembers that he has accepted an apology, until New Audience', async () => {
    const { result } = renderHook(() => useMuseumChat());
    await act(async () => {
      await result.current.sendMessage('Shut up');
    });
    expect(result.current.isApologySpent).toBe(false);

    const pardon = makeResponse('session-1', 'agitated', 'smallTalk');
    pardon.state.apologySpent = true;
    vi.mocked(sendChatMessage).mockResolvedValueOnce(pardon);
    await act(async () => {
      await result.current.sendMessage('I am sorry');
    });
    expect(result.current.isApologySpent).toBe(true);

    act(() => {
      result.current.resetChat();
    });
    expect(result.current.isApologySpent).toBe(false);
  });

  it('clears the lockout on resetChat', async () => {
    const { result } = renderHook(() => useMuseumChat());

    await act(async () => {
      await result.current.sendMessage('Shut up');
    });
    expect(result.current.isLocked).toBe(true);

    act(() => {
      result.current.resetChat();
    });

    expect(result.current.isLocked).toBe(false);
    expect(result.current.remainingLockoutSeconds).toBe(0);
  });

  it('sends messages while locked until the server clears lockedUntil', async () => {
    const { result } = renderHook(() => useMuseumChat());

    await act(async () => {
      await result.current.sendMessage('Shut up');
    });
    expect(result.current.isLocked).toBe(true);
    expect(result.current.offerings).toHaveLength(4);

    const messagesBefore = result.current.messages.length;
    await act(async () => {
      await result.current.sendMessage('Who is Zeus?');
    });

    expect(vi.mocked(sendChatMessage)).toHaveBeenCalledTimes(2);
    expect(vi.mocked(sendChatMessage)).toHaveBeenLastCalledWith(
      'Who is Zeus?',
      'immersion',
      'session-1',
      false,
      [],
    );
    expect(result.current.messages.length).toBe(messagesBefore + 2);
    expect(result.current.isLocked).toBe(true);
    expect(result.current.offerings).toHaveLength(4);
  });

  it('unlocks straight away when a typed apology clears lockedUntil', async () => {
    const { result } = renderHook(() => useMuseumChat());

    await act(async () => {
      await result.current.sendMessage('Shut up');
    });
    expect(result.current.isLocked).toBe(true);

    vi.mocked(sendChatMessage).mockImplementationOnce(async () =>
      makeResponse('session-1', 'agitated', 'smallTalk', null, 50),
    );
    await act(async () => {
      await result.current.sendMessage('sorry for calling you stupid');
    });

    expect(result.current.isLocked).toBe(false);
    expect(result.current.mood).toBe('agitated');
    expect(result.current.offerings).toEqual([]);
    expect(sentSessionIds()).toEqual([undefined, 'session-1']);
  });
});

describe('useMuseumChat offerings', () => {
  const lockedReply = (until: number) =>
    makeResponse(`session-${++replyCount}`, 'furious', 'locked', until);

  beforeEach(() => {
    vi.mocked(sendOffering)
      .mockReset()
      .mockResolvedValue({
        sessionId: 'session-1',
        state: { patience: 50, mood: 'agitated', lockedUntil: null },
      });
    replyCount = 0;
    vi.mocked(sendChatMessage).mockReset();
    vi.mocked(sendChatMessage).mockImplementation(async (_text: string, _mode: ChatMode) =>
      lockedReply(Date.now() + 60_000),
    );
  });

  afterEach(() => {
    cleanup();
    vi.useRealTimers();
  });

  it('draws three genuine offerings plus the cursed fourth on lockout', async () => {
    const { result } = renderHook(() => useMuseumChat());

    await act(async () => {
      await result.current.sendMessage('Shut up');
    });

    expect(result.current.offerings).toHaveLength(4);
    expect(result.current.offerings.map((item) => item.tier)).toEqual([
      'minor',
      'medium',
      'grand',
      'forbidden',
    ]);
    expect(result.current.wrathMode).toBe(false);
  });

  it('accepts an offering on the same session and follows server mood', async () => {
    vi.useFakeTimers({
      toFake: ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval', 'Date'],
    });
    vi.setSystemTime(new Date('2026-12-21T12:00:00.000Z'));
    const { result } = renderHook(() => useMuseumChat());

    await act(async () => {
      await result.current.sendMessage('Shut up');
    });
    const medium = result.current.offerings.find((item) => item.tier === 'medium');
    expect(medium).toBeDefined();

    await act(async () => {
      await result.current.selectOffering(medium!);
    });

    expect(sendOffering).toHaveBeenCalledWith('session-1', 'immersion', 'medium');
    expect(sendChatMessage).toHaveBeenCalledTimes(1);
    expect(result.current.isLocked).toBe(false);
    expect(result.current.offerings).toEqual([]);
    expect(result.current.mood).toBe('agitated');
    expect(result.current.voicePhase).toBe('consecrating');
    expect(result.current.consecratingOffering?.id).toBe(medium!.id);
    const last = result.current.messages[result.current.messages.length - 1];
    expect(last?.isTributeAcceptance).toBe(true);
    expect(last?.voice).toBe(TRIBUTE_ACCEPTANCE_VOICE.medium);

    act(() => {
      vi.advanceTimersByTime(750);
    });
    expect(result.current.voicePhase).toBe('surfacing');

    act(() => {
      vi.advanceTimersByTime(650);
    });
    expect(result.current.voicePhase).toBe('idle');
    expect(result.current.consecratingOffering).toBeNull();

    // The next message stays on the same session and uses state.mood directly.
    vi.mocked(sendChatMessage).mockImplementationOnce(async () =>
      makeResponse('session-1', 'furious', 'insult', null, 16),
    );
    await act(async () => {
      await result.current.sendMessage('You are stupid');
    });
    expect(sentSessionIds()).toEqual([undefined, 'session-1']);
    expect(result.current.mood).toBe('furious');
  });

  it.each(['accepted', 'failed'])(
    'ignores an offering that is %s after a new audience starts',
    async (outcome) => {
      const { result } = renderHook(() => useMuseumChat());
      await act(async () => {
        await result.current.sendMessage('Shut up');
      });

      let finish = () => {};
      vi.mocked(sendOffering).mockImplementationOnce(
        () =>
          new Promise((resolve, reject) => {
            finish = () =>
              outcome === 'accepted'
                ? resolve({
                    sessionId: 'session-1',
                    state: { patience: 50, mood: 'agitated', lockedUntil: null },
                  })
                : reject(new ApiError(429, 'RATE_LIMITED', 'Try again later.'));
          }),
      );
      act(() => {
        void result.current.selectOffering(result.current.offerings[0]!);
      });
      expect(result.current.isThinking).toBe(true);

      act(() => result.current.resetChat());
      await act(async () => finish());

      expect(result.current.messages).toHaveLength(1);
      expect(result.current.mood).toBe('calm');
      expect(result.current.voicePhase).toBe('idle');
      expect(result.current.isThinking).toBe(false);

      // The new audience starts its own session.
      await act(async () => {
        await result.current.sendMessage('Who is Medusa?');
      });
      expect(sentSessionIds()).toEqual([undefined, undefined]);
    },
  );

  it('keeps the shelf available when the offering request fails', async () => {
    const { result } = renderHook(() => useMuseumChat());

    await act(async () => {
      await result.current.sendMessage('Shut up');
    });
    const minor = result.current.offerings.find((item) => item.tier === 'minor');
    expect(minor).toBeDefined();

    vi.mocked(sendOffering).mockRejectedValueOnce(
      new ApiError(429, 'RATE_LIMITED', 'Try again later.'),
    );
    await act(async () => {
      await result.current.selectOffering(minor!);
    });

    expect(result.current.isLocked).toBe(true);
    expect(result.current.offerings).toHaveLength(4);
    expect(result.current.voicePhase).toBe('idle');
    const last = result.current.messages[result.current.messages.length - 1];
    expect(last?.text).toBe('Try again later.');
    expect(last?.isTributeAcceptance).toBeFalsy();
  });

  it('gives the lines written in the page no voice in Learning Mode', async () => {
    vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval', 'Date'] });
    const { result } = renderHook(() => useMuseumChat());
    act(() => result.current.switchMode('learning'));
    act(() => result.current.resetChat());
    await act(async () => {
      await result.current.sendMessage('Shut up');
    });
    for (const tier of ['forbidden', 'medium']) {
      const offering = result.current.offerings.find((item) => item.tier === tier)!;
      await act(async () => {
        await result.current.selectOffering(offering);
      });
      // The darkness passes.
      act(() => {
        vi.advanceTimersByTime(5_000);
      });
    }
    const { messages } = result.current;
    expect(messages.at(-1)?.isTributeAcceptance).toBe(true);
    expect(messages.filter((message) => message.voice)).toEqual([]);
  });

  it('punishes the cursed anchovy with the blackout and then gives three offerings', async () => {
    vi.useFakeTimers({
      toFake: ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval', 'Date'],
    });
    vi.setSystemTime(new Date('2026-12-21T12:00:00.000Z'));
    const { result } = renderHook(() => useMuseumChat());

    await act(async () => {
      await result.current.sendMessage('Shut up');
    });
    const forbidden = result.current.offerings.find((item) => item.tier === 'forbidden');
    expect(forbidden).toBeDefined();

    await act(async () => {
      await result.current.selectOffering(forbidden!);
    });

    expect(result.current.isLocked).toBe(true);
    expect(sendOffering).not.toHaveBeenCalled();
    expect(result.current.isWrathBlackout).toBe(true);
    expect(result.current.offerings).toEqual([]);
    const rebuke = result.current.messages[result.current.messages.length - 1];
    expect(rebuke?.text).toMatch(/filth upon my altar/i);
    expect(rebuke?.voice).toBe(FORBIDDEN_OFFERING_VOICE);

    act(() => {
      vi.advanceTimersByTime(5_000);
    });

    expect(result.current.isWrathBlackout).toBe(false);
    expect(result.current.offerings).toHaveLength(3);
    expect(result.current.offerings.some((item) => item.tier === 'forbidden')).toBe(false);

    act(() => {
      vi.advanceTimersByTime(60_000);
    });
    act(() => {
      result.current.resetChat();
    });
    expect(result.current.isLocked).toBe(false);
    expect(result.current.offerings).toEqual([]);
    expect(result.current.isWrathBlackout).toBe(false);
  });
});

describe('useMuseumChat thinking time', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.mocked(sendChatMessage).mockReset();
    vi.mocked(sendChatMessage).mockImplementation(async () => makeResponse('session-1'));
    vi.mocked(wait).mockImplementation((ms) => new Promise((done) => setTimeout(done, ms)));
  });

  afterEach(() => {
    cleanup();
    vi.useRealTimers();
    vi.mocked(wait).mockImplementation(async () => undefined);
  });

  /** Sends a message, then lets `ms` pass. */
  async function askAndWait(
    result: { current: ReturnType<typeof useMuseumChat> },
    ms: number,
  ): Promise<void> {
    await act(async () => {
      void result.current.sendMessage('Who is Medusa?');
      await vi.advanceTimersByTimeAsync(ms);
    });
  }

  it('thinks for the whole minimum time before a fast reply', async () => {
    const { result } = renderHook(() => useMuseumChat());

    await askAndWait(result, MIN_THINKING_MS - 1);
    expect(result.current.isThinking).toBe(true);
    expect(result.current.messages).toHaveLength(2);

    await act(() => vi.advanceTimersByTimeAsync(1));
    expect(result.current.isThinking).toBe(false);
    expect(result.current.messages.at(-1)).toMatchObject({
      text: 'The sea remembers.',
      isSpoken: true,
    });
  });

  it('adds no wait to a slow reply', async () => {
    vi.mocked(sendChatMessage).mockImplementation(
      () => new Promise((done) => setTimeout(() => done(makeResponse('session-1')), 1500)),
    );
    const { result } = renderHook(() => useMuseumChat());

    await askAndWait(result, 1500);
    expect(result.current.isThinking).toBe(false);
    expect(result.current.messages).toHaveLength(3);
  });

  it('shows a care reply at once and all together', async () => {
    vi.mocked(sendChatMessage).mockResolvedValue(makeResponse('session-1', 'calm', 'care'));
    const { result } = renderHook(() => useMuseumChat());

    await askAndWait(result, 0);
    expect(result.current.isThinking).toBe(false);
    expect(result.current.messages.at(-1)).toMatchObject({
      sender: 'poseidon',
      kind: 'care',
      isSpoken: false,
    });
  });

  it('drops a reply that was on its way when a new audience starts', async () => {
    const { result } = renderHook(() => useMuseumChat());

    await askAndWait(result, 500);
    act(() => result.current.resetChat());
    await act(() => vi.advanceTimersByTimeAsync(MIN_THINKING_MS));

    expect(result.current.messages).toHaveLength(1);
    expect(result.current.isThinking).toBe(false);
  });
});

describe('useMuseumChat time limit', () => {
  beforeEach(async () => {
    const client = await vi.importActual<typeof import('../api/client')>('../api/client');
    vi.mocked(sendChatMessage).mockReset();
    vi.mocked(sendChatMessage).mockImplementationOnce(client.sendChatMessage);
    vi.stubGlobal(
      'fetch',
      vi.fn(
        (_url: string, init: RequestInit) =>
          new Promise((_resolve, reject) => {
            init.signal?.addEventListener('abort', () => reject(init.signal?.reason));
          }),
      ),
    );
    vi.useFakeTimers();
  });

  afterEach(() => {
    cleanup();
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it('shows the error reply when no answer comes, then lets the visitor try again', async () => {
    const { result } = renderHook(() => useMuseumChat());

    await act(async () => {
      void result.current.sendMessage('Who is Medusa?');
      await vi.advanceTimersByTimeAsync(REQUEST_TIMEOUT_MS - 1);
    });
    expect(result.current.isThinking).toBe(true);

    await act(() => vi.advanceTimersByTimeAsync(1));
    expect(result.current.isThinking).toBe(false);
    expect(result.current.messages.at(-1)?.text).toBe(ERROR_REPLY.immersion);

    vi.mocked(sendChatMessage).mockResolvedValueOnce(makeResponse('session-1'));
    await act(() => result.current.sendMessage('Who is Medusa?'));
    expect(result.current.messages.at(-1)?.text).toBe('The sea remembers.');
  });
});

describe('useMuseumChat suggestions', () => {
  afterEach(cleanup);

  const reply = (suggestions: string[], kind: ReplyKind = 'answer') =>
    vi
      .mocked(sendChatMessage)
      .mockResolvedValueOnce({ ...makeResponse('session-1', 'calm', kind), suggestions });

  it('keeps those of the latest reply, and forgets them on New Audience', async () => {
    const { result } = renderHook(() => useMuseumChat());
    expect(result.current.suggestions).toBeNull();

    reply(['Tell me about Triton']);
    await act(() => result.current.sendMessage('Who is Poseidon?'));
    expect(result.current.suggestions).toEqual(['Tell me about Triton']);

    reply([], 'insult');
    await act(() => result.current.sendMessage('You fool'));
    expect(result.current.suggestions).toEqual([]);

    act(() => result.current.resetChat());
    expect(result.current.suggestions).toBeNull();
  });

  it('keeps the previous ones when a reply fails', async () => {
    const { result } = renderHook(() => useMuseumChat());
    reply(['Tell me about Triton']);
    await act(() => result.current.sendMessage('Who is Poseidon?'));

    vi.mocked(sendChatMessage).mockRejectedValueOnce(new Error('offline'));
    await act(() => result.current.sendMessage('Who is Triton?'));
    expect(result.current.suggestions).toEqual(['Tell me about Triton']);
  });
});

describe('useMuseumChat asking for a better answer', () => {
  const BETTER: ChatReply = {
    mode: 'immersion',
    kind: 'ai',
    text: 'The storm I sent to break his raft.',
    matched: false,
    citation: null,
  };

  beforeEach(() => {
    vi.mocked(regenerateReply).mockReset();
    vi.mocked(sendChatMessage).mockReset();
    vi.mocked(sendChatMessage).mockResolvedValue({
      ...makeResponse('session-1'),
      canRegenerate: true,
    });
  });

  afterEach(cleanup);

  async function askWhatStorm() {
    const { result } = renderHook(() => useMuseumChat());
    await act(() => result.current.sendMessage('What storm?'));
    return result;
  }

  it("puts the new reply in the old one's place", async () => {
    vi.mocked(regenerateReply).mockResolvedValue({ reply: BETTER });
    const result = await askWhatStorm();
    const before = result.current.messages;
    expect(result.current.regeneration?.messageId).toBe(before.at(-1)!.id);

    await act(() => result.current.regenerate());

    expect(regenerateReply).toHaveBeenCalledWith('session-1', false, []);
    expect(result.current.messages).toHaveLength(before.length);
    expect(result.current.messages.at(-1)).toMatchObject({ text: BETTER.text, kind: 'ai' });
    expect(result.current.regeneration).toBeNull();
    expect(result.current.isThinking).toBe(false);
  });

  it('keeps the old reply when there is no better one, and does not ask twice', async () => {
    vi.mocked(regenerateReply).mockResolvedValue({ reply: null });
    const result = await askWhatStorm();

    await act(() => result.current.regenerate());
    expect(result.current.messages.at(-1)?.text).toBe('The sea remembers.');
    expect(result.current.regeneration).toMatchObject({ canAsk: false, hasFailed: true });

    await act(() => result.current.regenerate());
    expect(regenerateReply).toHaveBeenCalledTimes(1);
  });

  it('allows another try when the server could not be reached', async () => {
    vi.mocked(regenerateReply).mockRejectedValue(new ApiError(0, 'NETWORK_ERROR', 'Offline'));
    const result = await askWhatStorm();

    await act(() => result.current.regenerate());

    expect(result.current.regeneration).toMatchObject({ canAsk: true, hasFailed: true });
    expect(result.current.messages.at(-1)?.text).toBe('The sea remembers.');
  });

  it('is only for the latest reply, and only when the server allows it', async () => {
    const result = await askWhatStorm();
    vi.mocked(sendChatMessage).mockResolvedValue(makeResponse('session-1', 'calm', 'smallTalk'));
    await act(() => result.current.sendMessage('Thanks'));
    expect(result.current.regeneration).toBeNull();
  });

  it('drops a new reply that arrives after New Audience', async () => {
    let finish: (value: { reply: ChatReply }) => void = () => undefined;
    vi.mocked(regenerateReply).mockReturnValue(new Promise((resolve) => (finish = resolve)));
    const result = await askWhatStorm();

    let pending: Promise<void> = Promise.resolve();
    act(() => {
      pending = result.current.regenerate();
    });
    act(() => result.current.resetChat());
    await act(async () => {
      finish({ reply: BETTER });
      await pending;
    });

    expect(result.current.messages).toHaveLength(1);
    expect(result.current.regeneration).toBeNull();
  });
});

describe('useMuseumChat retrying a failed question', () => {
  const RATE_LIMITED = new ApiError(429, 'RATE_LIMITED', 'Wait a minute and try again.');
  const INVALID = new ApiError(400, 'VALIDATION_ERROR', 'Invalid chat request');
  const SERVER_ERROR = new ApiError(500, 'INTERNAL_ERROR', 'Something went wrong.');

  afterEach(cleanup);

  it.each([
    ['the server breaks', SERVER_ERROR, ERROR_REPLY.immersion, true],
    ['there are too many messages', RATE_LIMITED, RATE_LIMITED.message, true],
    ['the question is refused', INVALID, REJECTED_REPLY.immersion, false],
  ])('says what went wrong when %s', async (_case, error, text, canRetry) => {
    const { result } = renderHook(() => useMuseumChat());
    vi.mocked(sendChatMessage).mockRejectedValueOnce(error);
    await act(() => result.current.sendMessage('Who is Medusa?'));

    expect(result.current.messages.at(-1)?.text).toBe(text);
    expect(result.current.canRetry).toBe(canRetry);
  });

  it('has nothing to retry when the question was deleted while it was being sent', async () => {
    const { result } = renderHook(() => useMuseumChat());
    let fail = () => {};
    vi.mocked(sendChatMessage).mockReturnValueOnce(
      new Promise((_resolve, reject) => (fail = () => reject(SERVER_ERROR))),
    );
    act(() => void result.current.sendMessage('Who is Medusa?'));
    act(() => result.current.deleteMessage(result.current.messages.at(-1)!.id));
    await act(async () => fail());

    expect(result.current.messages.at(-1)?.text).toBe(ERROR_REPLY.immersion);
    expect(result.current.canRetry).toBe(false);
  });
});

describe('useMuseumChat forgetting deleted questions', () => {
  let count = 0;

  beforeEach(() => {
    count = 0;
    // Message ids come from the time, so each message needs its own.
    let now = 1_000_000;
    vi.spyOn(Date, 'now').mockImplementation(() => now++);
    vi.mocked(regenerateReply).mockReset();
    vi.mocked(sendChatMessage).mockReset();
    vi.mocked(sendChatMessage).mockImplementation(async () => ({
      ...makeResponse('session-1'),
      exchangeId: `exchange-${++count}`,
      canRegenerate: true,
    }));
  });

  afterEach(() => {
    cleanup();
    vi.mocked(Date.now).mockRestore();
  });

  const lastForget = () => vi.mocked(sendChatMessage).mock.lastCall?.[4];

  async function start(...questions: string[]) {
    const { result } = renderHook(() => useMuseumChat());
    for (const question of questions) await act(() => result.current.sendMessage(question));
    const idOf = (text: string) => result.current.messages.find((m) => m.text === text)!.id;
    return { result, idOf };
  }

  it('tells the server once, with the next question', async () => {
    const { result, idOf } = await start('Who is Medusa?', 'Who is Triton?');
    act(() => result.current.deleteMessage(idOf('Who is Medusa?')));
    expect(result.current.messages).toHaveLength(3);

    await act(() => result.current.sendMessage('Where is he?'));
    expect(lastForget()).toEqual(['exchange-1']);
    await act(() => result.current.sendMessage('And now?'));
    expect(lastForget()).toEqual([]);
  });

  it('tells it again when the next question failed', async () => {
    const { result, idOf } = await start('Who is Medusa?');
    act(() => result.current.deleteMessage(idOf('Who is Medusa?')));
    vi.mocked(sendChatMessage).mockRejectedValueOnce(new Error('offline'));
    await act(() => result.current.sendMessage('Where is she?'));
    await act(() => result.current.retryQuestion());
    expect(lastForget()).toEqual(['exchange-1']);
  });

  it('forgets the old answer and the later questions after an edit', async () => {
    const { result, idOf } = await start('Who is Medusa?', 'Who is Triton?');
    await act(() => result.current.editMessage(idOf('Who is Medusa?'), 'Who is Scylla?'));
    expect(lastForget()).toEqual(['exchange-1', 'exchange-2']);
  });

  it('forgets a better answer too', async () => {
    const better = makeResponse('session-1').reply;
    vi.mocked(regenerateReply).mockResolvedValue({ reply: { ...better, text: 'Better.' } });
    const { result, idOf } = await start('Who is Medusa?');
    await act(() => result.current.regenerate());
    act(() => result.current.deleteMessage(idOf('Who is Medusa?')));
    await act(() => result.current.sendMessage('Where is she?'));
    expect(lastForget()).toEqual(['exchange-1']);
  });

  it.each([
    ['drops the answer', 'answer', 1],
    ['still shows a care reply', 'care', 2],
  ] as const)('%s when the question was deleted while he was thinking', async (_, kind, left) => {
    const { result } = await start();
    let finish = (_response: ChatResponse) => {};
    vi.mocked(sendChatMessage).mockReturnValueOnce(new Promise((resolve) => (finish = resolve)));
    act(() => void result.current.sendMessage('Who is Medusa?'));
    act(() => result.current.deleteMessage(result.current.messages.at(-1)!.id));
    const exchangeId = kind === 'care' ? undefined : 'exchange-9';
    await act(async () => finish({ ...makeResponse('session-1', 'calm', kind), exchangeId }));
    expect(result.current.messages).toHaveLength(left);
    expect(result.current.isThinking).toBe(false);

    await act(() => result.current.sendMessage('Where is she?'));
    expect(lastForget()).toEqual(exchangeId ? [exchangeId] : []);
  });

  it('has nothing to forget after New Audience', async () => {
    const { result, idOf } = await start('Who is Medusa?');
    act(() => result.current.deleteMessage(idOf('Who is Medusa?')));
    act(() => result.current.resetChat());
    await act(() => result.current.sendMessage('Who is Triton?'));
    expect(lastForget()).toEqual([]);
  });
});
