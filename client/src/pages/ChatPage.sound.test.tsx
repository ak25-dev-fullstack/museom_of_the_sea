// @vitest-environment jsdom
// The client has no shared test setup, so this file sets up its own DOM.
import '@testing-library/jest-dom/vitest';
import type { ChatResponse, Mood, ReplyKind } from '@museum/shared';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { sendChatMessage } from '../api/client';
import { StormAudio } from '../audio/stormAudio';
import { ChatPage } from './ChatPage';

vi.mock('../api/client', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../api/client')>()),
  sendChatMessage: vi.fn(),
}));

// Skips the thinking time, so the tests stay fast.
vi.mock('../utils/wait', () => ({ wait: async () => undefined }));

// Drawn on a canvas, which jsdom does not have. This one only offers its lightning.
vi.mock('../components/PoseidonShadow', () => ({
  PoseidonShadow: ({ onStrike }: { onStrike: () => void }) => (
    <button onClick={onStrike}>Lightning</button>
  ),
}));

const button = () => screen.getByRole('button', { name: 'Storm sounds' });

/** Sends a message and waits for a reply that leaves him in the given mood. */
async function ask(kind: ReplyKind, mood: Mood, locked = false) {
  // Two replies in a row are never the same, so this waits for the new one.
  const text = `He is ${mood} (${kind}).`;
  vi.mocked(sendChatMessage).mockResolvedValueOnce({
    reply: { mode: 'immersion', kind, text, matched: false, citation: null },
    suggestions: [],
    sessionId: 'session-1',
    state: { patience: 0, mood, lockedUntil: locked ? Date.now() + 60_000 : null },
  } as unknown as ChatResponse);
  fireEvent.change(screen.getByRole('textbox', { name: 'Message Poseidon' }), {
    target: { value: 'A message' },
  });
  fireEvent.click(screen.getByRole('button', { name: 'Send message' }));
  await screen.findAllByText(text);
}

describe('ChatPage storm sounds', () => {
  let storm: StormAudio;

  beforeEach(() => {
    // Replies show at once.
    vi.stubGlobal('matchMedia', () => ({ matches: true }));
    // jsdom has no dialogs. These open and close the New Audience warning.
    HTMLDialogElement.prototype.showModal = function () {
      this.open = true;
    };
    HTMLDialogElement.prototype.close = function () {
      this.open = false;
    };
    storm = new StormAudio();
    for (const method of ['start', 'setMuted', 'setLevel', 'setPaused', 'strike'] as const) {
      vi.spyOn(storm, method).mockImplementation(() => undefined);
    }
  });

  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  // The level is set just after the reply shows, so these wait for it.
  it('grows with his anger, and calms down for New Audience', async () => {
    render(<ChatPage storm={storm} startsWithSound />);
    expect(storm.setLevel).toHaveBeenLastCalledWith('calm');

    await ask('insult', 'agitated');
    await waitFor(() => expect(storm.setLevel).toHaveBeenLastCalledWith('agitated'));
    await ask('insult', 'furious');
    await waitFor(() => expect(storm.setLevel).toHaveBeenLastCalledWith('furious'));
    await ask('locked', 'furious', true);
    await waitFor(() => expect(storm.setLevel).toHaveBeenLastCalledWith('locked'));

    fireEvent.click(screen.getByRole('button', { name: /new audience/i }));
    fireEvent.click(screen.getByRole('button', { name: 'Start new conversation' }));
    expect(storm.setLevel).toHaveBeenLastCalledWith('calm');
  });

  it('goes calm for a care reply, even in a lockout', async () => {
    render(<ChatPage storm={storm} startsWithSound />);
    await ask('locked', 'furious', true);
    await ask('care', 'furious', true);
    await waitFor(() => expect(storm.setLevel).toHaveBeenLastCalledWith('calm'));
  });

  it('keeps the sound choice from the intro', () => {
    render(<ChatPage storm={storm} startsWithSound />);
    expect(button()).toHaveAttribute('aria-pressed', 'true');
    cleanup();

    render(<ChatPage storm={storm} startsWithSound={false} />);
    expect(button()).toHaveAttribute('aria-pressed', 'false');
    // Never makes a sound that was not asked for.
    expect(storm.start).not.toHaveBeenCalled();
    expect(storm.setMuted).not.toHaveBeenCalled();
  });

  it('turns the sound on and off with the button', () => {
    render(<ChatPage storm={storm} startsWithSound={false} />);

    fireEvent.click(button());
    expect(storm.start).toHaveBeenCalled();
    expect(storm.setMuted).toHaveBeenLastCalledWith(false);
    expect(button()).toHaveAttribute('aria-pressed', 'true');

    fireEvent.click(button());
    expect(storm.setMuted).toHaveBeenLastCalledWith(true);
    expect(button()).toHaveAttribute('aria-pressed', 'false');
  });

  it('is silent while the page is in the background', () => {
    render(<ChatPage storm={storm} startsWithSound />);
    const hidden = vi.spyOn(document, 'hidden', 'get').mockReturnValue(true);
    act(() => void document.dispatchEvent(new Event('visibilitychange')));
    expect(storm.setPaused).toHaveBeenLastCalledWith(true);

    hidden.mockReturnValue(false);
    act(() => void document.dispatchEvent(new Event('visibilitychange')));
    expect(storm.setPaused).toHaveBeenLastCalledWith(false);
  });

  it('sends thunder after the lightning behind him', () => {
    render(<ChatPage storm={storm} startsWithSound />);
    fireEvent.click(screen.getByRole('button', { name: 'Lightning' }));
    expect(storm.strike).toHaveBeenCalledTimes(1);
  });
});
