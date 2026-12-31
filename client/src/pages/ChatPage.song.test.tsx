// @vitest-environment jsdom
// The client has no shared test setup, so this file sets up its own DOM.
import '@testing-library/jest-dom/vitest';
import type { ChatReply } from '@museum/shared';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { sendChatMessage } from '../api/client';
import { getReplyPlayer } from '../audio/replyPlayer';
import { StormAudio } from '../audio/stormAudio';
import { ChatPage } from './ChatPage';

vi.mock('../api/client', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../api/client')>()),
  sendChatMessage: vi.fn(),
}));

// Skips the thinking time, so the tests stay fast.
vi.mock('../utils/wait', () => ({ wait: async () => undefined }));

// Drawn on a canvas, which jsdom does not have.
vi.mock('../components/PoseidonShadow', () => ({ PoseidonShadow: () => null }));

const SONG = { title: 'Ocean Eyes', artist: 'Billie Eilish', youtubeId: 'abc123' };

async function ask(
  question: string,
  text: string,
  song?: ChatReply['song'],
  voice?: ChatReply['voice'],
) {
  vi.mocked(sendChatMessage).mockResolvedValueOnce({
    reply: {
      mode: 'immersion',
      kind: 'smallTalk',
      text,
      matched: false,
      citation: null,
      song,
      voice,
    },
    suggestions: [],
    sessionId: 'session-1',
    state: { patience: 100, mood: 'calm', lockedUntil: null },
    canRegenerate: false,
  });
  fireEvent.change(screen.getByRole('textbox', { name: 'Message Poseidon' }), {
    target: { value: question },
  });
  fireEvent.click(screen.getByRole('button', { name: 'Send message' }));
  await screen.findAllByText(text);
  await act(async () => undefined);
}

const video = () => screen.queryByTitle('Ocean Eyes by Billie Eilish');

describe("ChatPage: Poseidon's favourite song", () => {
  const storm = new StormAudio();
  const setPaused = vi.spyOn(storm, 'setPaused');

  beforeEach(() => {
    // Replies show at once.
    vi.stubGlobal('matchMedia', () => ({ matches: true }));
    setPaused.mockClear();
  });

  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
  });

  it('plays after his answer and holds the storm', async () => {
    render(<ChatPage storm={storm} />);
    await ask('What music do you like?', 'Ocean Eyes.', SONG);
    expect(video()).toHaveAttribute('src', expect.stringContaining('/embed/abc123?autoplay=1'));
    expect(setPaused).toHaveBeenLastCalledWith(true);
  });

  it('can be stopped and played again', async () => {
    render(<ChatPage storm={storm} />);
    await ask('What music do you like?', 'Ocean Eyes.', SONG);
    fireEvent.click(screen.getByRole('button', { name: 'Stop the song' }));
    expect(video()).toBeNull();
    expect(setPaused).toHaveBeenLastCalledWith(false);
    fireEvent.click(screen.getByRole('button', { name: 'Play Ocean Eyes' }));
    expect(video()).toBeInTheDocument();
  });

  it('waits until he has finished speaking', async () => {
    const player = getReplyPlayer();
    // jsdom cannot play audio.
    Object.assign(player, { play: async () => undefined, pause: vi.fn(), load: vi.fn() });
    render(<ChatPage storm={storm} />);
    fireEvent.click(screen.getByRole('button', { name: 'Hear Poseidon speak' }));
    await act(async () => undefined);
    fireEvent(player, new Event('ended')); // the greeting
    const voice = { src: '/song.mp3', cues: [{ text: 'Ocean Eyes.', start: 0, end: 2 }] };
    await ask('What music do you like?', 'Ocean Eyes.', SONG, voice);
    expect(video()).toBeNull();
    fireEvent(player, new Event('ended'));
    expect(video()).toBeInTheDocument();
  });

  it('stops with the next question', async () => {
    render(<ChatPage storm={storm} />);
    await ask('What music do you like?', 'Ocean Eyes.', SONG);
    await ask('Who are you?', 'I am Poseidon.');
    expect(video()).toBeNull();
    expect(setPaused).toHaveBeenLastCalledWith(false);
  });
});
