// @vitest-environment jsdom
// The client has no shared test setup, so this file sets up its own DOM.
import '@testing-library/jest-dom/vitest';
import type { ChatMode, ChatReply, ReplyKind } from '@museum/shared';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError, regenerateReply, sendChatMessage } from '../api/client';
import { getReplyPlayer } from '../audio/replyPlayer';
import { VISIT_COPY } from '../content/guide';
import { GREETING_VOICE, UNREACHABLE_VOICE } from '../content/recordings';
import { ERROR_REPLY } from '../hooks/useMuseum';
import { ChatPage } from './ChatPage';

vi.mock('../api/client', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../api/client')>()),
  sendChatMessage: vi.fn(),
  regenerateReply: vi.fn(),
}));

// Skips the thinking time, so the tests stay fast.
vi.mock('../utils/wait', () => ({ wait: async () => undefined }));

// Drawn on a canvas, which jsdom does not have.
vi.mock('../components/PoseidonShadow', () => ({ PoseidonShadow: () => null }));

/** Played as soon as the voice is turned on, while the greeting is the newest message. */
const GREETING = GREETING_VOICE.src;

const hear = () => screen.getByRole('button', { name: 'Hear Poseidon speak' });
const textOnly = () => screen.getByRole('button', { name: 'Text only' });

/** A reply recorded as `/<name>.mp3`, or one with no recording. */
function makeReply(text: string, recording?: string, kind: ReplyKind = 'answer'): ChatReply {
  return {
    mode: 'immersion',
    kind,
    text,
    matched: true,
    citation: null,
    ...(recording && { voice: { src: `/${recording}.mp3`, cues: [{ text, start: 0, end: 2 }] } }),
  };
}

/** The recording that is playing comes to its end. */
const finish = () => fireEvent(getReplyPlayer(), new Event('ended'));

/** Hears him out first, because nothing can be sent while he speaks. */
function send(question: string) {
  finish();
  fireEvent.change(screen.getByRole('textbox', { name: 'Message Poseidon' }), {
    target: { value: question },
  });
  fireEvent.click(screen.getByRole('button', { name: 'Send message' }));
}

async function ask(question: string, reply: ChatReply) {
  vi.mocked(sendChatMessage).mockImplementationOnce(async (_text: string, mode: ChatMode) => ({
    reply: { ...reply, mode },
    suggestions: [],
    sessionId: 'session-1',
    state: { patience: 100, mood: 'calm', lockedUntil: null },
    canRegenerate: true,
  }));
  send(question);
  await screen.findAllByText(reply.text);
  // The buttons work again once the page knows that the whole reply is showing.
  await act(async () => undefined);
}

const box = () => screen.getByRole('textbox', { name: 'Message Poseidon' });
const sendButton = () => screen.getByRole('button', { name: 'Send message' });
const type = (text: string) => fireEvent.change(box(), { target: { value: text } });

describe("ChatPage: Poseidon's voice", () => {
  const audio = getReplyPlayer();
  const play = vi.fn();
  const pause = vi.fn();
  /** The recordings that were started, in order. */
  let played: (string | null)[] = [];

  beforeEach(() => {
    // Replies show at once.
    vi.stubGlobal('matchMedia', () => ({ matches: true }));
    window.sessionStorage.clear();
    played = [];
    play.mockReset().mockImplementation(async () => {
      played.push(audio.getAttribute('src'));
    });
    pause.mockReset();
    // jsdom cannot play audio.
    audio.removeAttribute('src');
    Object.assign(audio, { play, pause, load: vi.fn() });
    // jsdom has no dialogs. These open and close the warnings.
    HTMLDialogElement.prototype.showModal = function () {
      this.open = true;
    };
    HTMLDialogElement.prototype.close = function () {
      this.open = false;
    };
  });

  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
  });

  it('is text only, and loads nothing, until the visitor asks to hear him', async () => {
    render(<ChatPage />);
    await ask('Who are you?', makeReply('I am Poseidon.', 'who'));
    expect(audio.getAttribute('src')).toBeNull();

    fireEvent.click(hear());
    expect(audio.load).toHaveBeenCalledOnce();
    expect(played).toEqual(['/who.mp3']);

    pause.mockClear();
    fireEvent.click(textOnly());
    expect(pause).toHaveBeenCalled();
    expect(hear()).toBeInTheDocument();
  });

  it('speaks each new reply by himself, and stays silent for one with no recording', async () => {
    render(<ChatPage />);
    fireEvent.click(hear());
    await ask('Who are you?', makeReply('I am Poseidon.', 'who'));
    await ask('Who is Zeus?', makeReply('My brother.', 'zeus'));
    expect(played).toEqual([GREETING, '/who.mp3', '/zeus.mp3']);

    pause.mockClear();
    await ask('And then?', makeReply('Something new.'));
    expect(pause).toHaveBeenCalled();
    expect(played).toHaveLength(3);
  });

  it('does not go back to an older reply when the newest is edited away', async () => {
    render(<ChatPage />);
    fireEvent.click(hear());
    await ask('Who are you?', makeReply('I am Poseidon.', 'who'));
    // Two replies in one test can share a millisecond. Real ones cannot.
    await act(() => new Promise((resolve) => setTimeout(resolve, 5)));
    await ask('Who is Zeus?', makeReply('My brother.', 'zeus'));

    vi.mocked(sendChatMessage).mockReturnValueOnce(new Promise(() => undefined));
    finish();
    pause.mockClear();
    fireEvent.click(screen.getAllByRole('button', { name: /edit/i }).at(-1)!);
    fireEvent.change(screen.getByRole('textbox', { name: 'Edit your message' }), {
      target: { value: 'Who is Hera?' },
    });
    fireEvent.click(screen.getByRole('button', { name: /save|send$/i }));
    await waitFor(() => expect(screen.queryByText('My brother.')).toBeNull());
    expect(pause).toHaveBeenCalled();
    expect(played).toEqual([GREETING, '/who.mp3', '/zeus.mp3']);
  });

  it('speaks a better answer in place of the old one', async () => {
    render(<ChatPage />);
    fireEvent.click(hear());
    await ask('What storm?', makeReply('Which storm?', 'which'));
    vi.mocked(regenerateReply).mockResolvedValueOnce({ reply: makeReply('That storm.', 'that') });
    finish();
    fireEvent.click(screen.getByRole('button', { name: /not what i asked/i }));
    await screen.findAllByText('That storm.');
    expect(played).toEqual([GREETING, '/which.mp3', '/that.mp3']);
  });

  it('speaks a care reply that is recorded, and never one that is not', async () => {
    render(<ChatPage />);
    fireEvent.click(hear());
    await ask('I feel sad', makeReply('I will lower my voice.', 'grief', 'care'));
    expect(played).toEqual([GREETING, '/grief.mp3']);
    await ask('I am in danger', makeReply('Call for help now.', undefined, 'care'));
    expect(played).toHaveLength(2);
  });

  it('tells the server whether the voice is on, so AI answers can be spoken', async () => {
    render(<ChatPage />);
    await ask('Who are you?', makeReply('I am Poseidon.', 'who'));
    expect(vi.mocked(sendChatMessage).mock.lastCall?.[3]).toBe(false);
    fireEvent.click(hear());
    await ask('Do whales sing?', makeReply('They sing for me.', 'ai', 'ai'));
    expect(vi.mocked(sendChatMessage).mock.lastCall?.[3]).toBe(true);
    expect(played.at(-1)).toBe('/ai.mp3');
  });

  it('makes the visitor hear him out, and keeps what they typed', async () => {
    render(<ChatPage />);
    fireEvent.click(hear());
    expect(played).toEqual([GREETING]);
    expect(box()).toHaveAttribute('placeholder', VISIT_COPY.waiting[0]);
    expect(box()).toHaveAccessibleDescription(VISIT_COPY.waitingHint);
    expect(screen.getByRole('button', { name: 'Surprise me' })).toBeDisabled();

    vi.mocked(sendChatMessage).mockClear();
    type('Who are you?');
    expect(sendButton()).toHaveAttribute('aria-disabled', 'true');
    expect(screen.queryByText(VISIT_COPY.interrupted)).toBeNull();
    fireEvent.click(sendButton());
    fireEvent.keyDown(box(), { key: 'Enter' });
    expect(screen.getByText(VISIT_COPY.interrupted)).toBeInTheDocument();
    expect(sendChatMessage).not.toHaveBeenCalled();
    expect(box()).toHaveValue('Who are you?');

    finish();
    expect(screen.queryByText(VISIT_COPY.interrupted)).toBeNull();
    expect(sendButton()).toBeEnabled();
    expect(sendButton()).not.toHaveAttribute('aria-disabled');
    expect(screen.getByRole('button', { name: 'Surprise me' })).toBeEnabled();
    await ask('Who are you?', makeReply('I am Poseidon.', 'who'));
    expect(box()).toHaveAttribute('placeholder', VISIT_COPY.waiting[1]);
    expect(screen.getByRole('button', { name: /not what i asked/i })).toBeDisabled();
  });

  it('gives the turn back when he is stopped or the recording fails', () => {
    render(<ChatPage />);
    fireEvent.click(hear());
    type('Who are you?');
    fireEvent.click(textOnly());
    expect(sendButton()).not.toHaveAttribute('aria-disabled');
    expect(sendButton()).toBeEnabled();

    fireEvent.click(hear());
    expect(sendButton()).toHaveAttribute('aria-disabled', 'true');
    fireEvent(audio, new Event('error'));
    expect(sendButton()).not.toHaveAttribute('aria-disabled');
    expect(sendButton()).toBeEnabled();
  });

  it('gives the turn back when the recording stands still', () => {
    vi.useFakeTimers();
    try {
      render(<ChatPage />);
      fireEvent.click(hear());
      type('Who are you?');
      act(() => void vi.advanceTimersByTime(9_000));
      expect(sendButton()).toHaveAttribute('aria-disabled', 'true');
      act(() => void vi.advanceTimersByTime(2_000));
      expect(sendButton()).not.toHaveAttribute('aria-disabled');
      expect(sendButton()).toBeEnabled();
    } finally {
      vi.useRealTimers();
    }
  });

  it('never holds up a visitor after a care reply, even while he speaks', async () => {
    render(<ChatPage />);
    fireEvent.click(hear());
    finish();
    await ask('I feel sad', makeReply('I will lower my voice.', 'grief', 'care'));
    expect(played.at(-1)).toBe('/grief.mp3');
    type('Please help');
    expect(sendButton()).toBeEnabled();
    expect(sendButton()).not.toHaveAttribute('aria-disabled');
    expect(box()).not.toHaveAttribute('aria-describedby');
  });

  it('says so when the server cannot be reached, but not when there are too many messages', async () => {
    render(<ChatPage />);
    fireEvent.click(hear());
    vi.mocked(sendChatMessage).mockRejectedValueOnce(new Error('offline'));
    send('Who are you?');
    await screen.findAllByText(ERROR_REPLY.immersion);
    expect(played).toEqual([GREETING, UNREACHABLE_VOICE.src]);

    vi.mocked(sendChatMessage).mockRejectedValueOnce(
      new ApiError(429, 'RATE_LIMITED', 'Too many messages.'),
    );
    send('Who are you?');
    await screen.findByText('Too many messages.');
    expect(played).toHaveLength(2);
  });

  it('stops for a new audience, then greets it', async () => {
    render(<ChatPage />);
    fireEvent.click(hear());
    await ask('Who are you?', makeReply('I am Poseidon.', 'who'));
    pause.mockClear();
    fireEvent.click(screen.getByRole('button', { name: /new audience/i }));
    fireEvent.click(screen.getByRole('button', { name: 'Start new conversation' }));
    expect(pause).toHaveBeenCalled();
    expect(played).toEqual([GREETING, '/who.mp3', GREETING]);
  });

  it('is off, with no button, outside Immersion Mode', async () => {
    render(<ChatPage />);
    fireEvent.click(hear());
    await ask('Who are you?', makeReply('I am Poseidon.', 'who'));
    pause.mockClear();
    fireEvent.click(screen.getByRole('button', { name: /^conversation mode: /i }));
    fireEvent.click(screen.getByRole('menuitemradio', { name: /^learning/i }));
    fireEvent.click(screen.getByRole('button', { name: 'Enter Learning Mode' }));
    expect(pause).toHaveBeenCalled();
    expect(screen.queryByRole('button', { name: 'Hear Poseidon speak' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Text only' })).toBeNull();
  });
});
