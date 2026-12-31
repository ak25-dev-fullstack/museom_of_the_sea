// @vitest-environment jsdom
// The client has no shared test setup, so this file sets up its own DOM.
import '@testing-library/jest-dom/vitest';
import type { ChatMode, ChatReply, ReplyKind } from '@museum/shared';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError, regenerateReply, sendChatMessage } from '../api/client';
import { getReplyPlayer } from '../audio/replyPlayer';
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

function send(question: string) {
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
    // jsdom has no dialogs. This opens the mode switch warning.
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

  it('carries on until the next reply arrives', async () => {
    render(<ChatPage />);
    fireEvent.click(hear());
    await ask('Who are you?', makeReply('I am Poseidon.', 'who'));
    pause.mockClear();
    vi.mocked(sendChatMessage).mockReturnValueOnce(new Promise(() => undefined));
    send('Who is Zeus?');
    expect(await screen.findByText('Who is Zeus?')).toBeInTheDocument();
    expect(pause).not.toHaveBeenCalled();
  });

  it('does not go back to an older reply when the newest is edited away', async () => {
    render(<ChatPage />);
    fireEvent.click(hear());
    await ask('Who are you?', makeReply('I am Poseidon.', 'who'));
    // Two replies in one test can share a millisecond. Real ones cannot.
    await act(() => new Promise((resolve) => setTimeout(resolve, 5)));
    await ask('Who is Zeus?', makeReply('My brother.', 'zeus'));

    vi.mocked(sendChatMessage).mockReturnValueOnce(new Promise(() => undefined));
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

  it('says the greeting without holding up the first question', () => {
    render(<ChatPage />);
    expect(played).toEqual([]);
    fireEvent.click(hear());
    expect(played).toEqual([GREETING]);
    fireEvent.change(screen.getByRole('textbox', { name: 'Message Poseidon' }), {
      target: { value: 'Who are you?' },
    });
    expect(screen.getByRole('button', { name: 'Send message' })).toBeEnabled();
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
    expect(pause).toHaveBeenCalled();
    expect(played).toEqual([GREETING, '/who.mp3', GREETING]);
  });

  it('is off, with no button, outside Immersion Mode', async () => {
    render(<ChatPage />);
    fireEvent.click(hear());
    await ask('Who are you?', makeReply('I am Poseidon.', 'who'));
    pause.mockClear();
    fireEvent.click(screen.getByRole('button', { name: /switch to learning mode/i }));
    fireEvent.click(screen.getByRole('button', { name: 'Enter Learning Mode' }));
    expect(pause).toHaveBeenCalled();
    expect(screen.queryByRole('button', { name: 'Hear Poseidon speak' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Text only' })).toBeNull();
  });
});
