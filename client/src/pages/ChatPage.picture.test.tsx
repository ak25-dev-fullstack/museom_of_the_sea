// @vitest-environment jsdom
// The client has no shared test setup, so this file sets up its own DOM.
import '@testing-library/jest-dom/vitest';
import type { ChatMode, ChatResponse } from '@museum/shared';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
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

// Drawn on a canvas, which jsdom does not have.
vi.mock('../components/PoseidonShadow', () => ({ PoseidonShadow: () => null }));

const popup = (name: string) => screen.queryByRole('complementary', { name: `Picture: ${name}` });
const anyPopup = () => screen.queryByRole('complementary', { name: /^Picture: / });

function answer(entryId?: string, lockedUntil: number | null = null) {
  return async (_text: string, mode: ChatMode): Promise<ChatResponse> => ({
    reply: { mode, kind: 'answer', text: 'A tale.', matched: true, citation: null },
    suggestions: [],
    ...(entryId ? { entryId } : {}),
    sessionId: 'session-1',
    state: { patience: 100, mood: 'calm', lockedUntil },
    canRegenerate: false,
  });
}

function send(question: string) {
  fireEvent.change(screen.getByRole('textbox', { name: 'Message Poseidon' }), {
    target: { value: question },
  });
  fireEvent.click(screen.getByRole('button', { name: 'Send message' }));
}

/** Lets the reply arrive. Shorter than the wait before Medusa's stone. */
const settle = () => act(async () => vi.advanceTimersByTimeAsync(10));

async function ask(question: string, entryId?: string, lockedUntil: number | null = null) {
  vi.mocked(sendChatMessage).mockImplementationOnce(answer(entryId, lockedUntil));
  send(question);
  await settle();
}

function switchTo(mode: 'Learning' | 'Immersion') {
  fireEvent.click(screen.getByRole('button', { name: /^conversation mode: /i }));
  fireEvent.click(screen.getByRole('menuitemradio', { name: new RegExp(`^${mode}`, 'i') }));
  fireEvent.click(screen.getByRole('button', { name: `Enter ${mode} Mode` }));
}

describe('ChatPage: the picture of a creature', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.mocked(sendChatMessage).mockReset();
    // Replies show at once.
    vi.stubGlobal('matchMedia', () => ({ matches: true }));
    // jsdom has no dialogs.
    HTMLDialogElement.prototype.showModal = function () {
      this.open = true;
    };
    HTMLDialogElement.prototype.close = function () {
      this.open = false;
    };
    render(<ChatPage storm={new StormAudio()} />);
    switchTo('Learning');
  });

  afterEach(() => {
    cleanup();
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it('pops up with an answer about a creature, and goes with the next one that is not', async () => {
    expect(anyPopup()).not.toBeInTheDocument();
    await ask('Who is Scylla?', 'creature_scylla');
    expect(popup('Scylla')).toBeInTheDocument();
    expect(popup('Scylla')!.querySelector('img')).toHaveAttribute(
      'src',
      '/images/creatures/creature_scylla.jpg',
    );

    await ask('Who is Zeus?', 'god_zeus');
    expect(anyPopup()).not.toBeInTheDocument();
  });

  it('never shows for an answer given in Immersion Mode', async () => {
    switchTo('Immersion');
    await ask('Who is Scylla?', 'creature_scylla');
    expect(anyPopup()).not.toBeInTheDocument();

    switchTo('Learning');
    expect(anyPopup()).not.toBeInTheDocument();
  });

  it('goes when the visitor switches to Immersion Mode', async () => {
    await ask('Who is Scylla?', 'creature_scylla');
    expect(popup('Scylla')).toBeInTheDocument();
    switchTo('Immersion');
    expect(anyPopup()).not.toBeInTheDocument();
  });

  it('stays closed for more about the same creature, and opens for another', async () => {
    await ask('Who is Scylla?', 'creature_scylla');
    fireEvent.click(screen.getByRole('button', { name: 'Close picture' }));
    expect(anyPopup()).not.toBeInTheDocument();

    await ask('Where did she live?', 'creature_scylla');
    expect(anyPopup()).not.toBeInTheDocument();

    await ask('Who is Orion?', 'creature_orion');
    expect(popup('Orion')).toBeInTheDocument();
  });

  it('stays closed when the talk comes back to the same creature', async () => {
    await ask('Who is Scylla?', 'creature_scylla');
    fireEvent.click(screen.getByRole('button', { name: 'Close picture' }));
    await ask('Thank you');
    await ask('Tell me more', 'creature_scylla');
    expect(anyPopup()).not.toBeInTheDocument();
  });

  it('shows the picture large on a click, and closes it on the next', async () => {
    await ask('Who is Scylla?', 'creature_scylla');
    const viewer = popup('Scylla')!.querySelector('dialog');
    expect(viewer).not.toHaveAttribute('open');

    fireEvent.click(screen.getByRole('button', { name: /See it larger$/ }));
    expect(viewer).toHaveAttribute('open');
    fireEvent.click(screen.getByRole('button', { name: 'Back to Poseidon' }));
    expect(viewer).not.toHaveAttribute('open');
  });

  it('credits the photographer when the licence asks for it', async () => {
    await ask('Who is Antaeus?', 'creature_antaeus');
    expect(screen.getByRole('link', { name: /Jastrow, CC BY 3.0/ })).toBeInTheDocument();
  });

  it('keeps the picture while the next answer is on its way', async () => {
    await ask('Who is Scylla?', 'creature_scylla');
    vi.mocked(sendChatMessage).mockImplementationOnce(() => new Promise(() => undefined));
    send('Where did she live?');
    await settle();
    expect(popup('Scylla')).toBeInTheDocument();
  });

  it('goes when the visitor deletes the question', async () => {
    await ask('Who is Scylla?', 'creature_scylla');
    fireEvent.click(screen.getByRole('button', { name: 'Delete message' }));
    fireEvent.click(screen.getByRole('button', { name: 'OK' }));
    expect(anyPopup()).not.toBeInTheDocument();
  });

  it('closes when the picture cannot be loaded', async () => {
    await ask('Who is Scylla?', 'creature_scylla');
    fireEvent.error(popup('Scylla')!.querySelector('img')!);
    expect(anyPopup()).not.toBeInTheDocument();
  });

  it('stays away while Poseidon refuses to answer', async () => {
    await ask('Who is Scylla?', 'creature_scylla', Date.now() + 60_000);
    expect(anyPopup()).not.toBeInTheDocument();
  });
});
