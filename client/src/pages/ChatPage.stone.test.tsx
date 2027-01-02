// @vitest-environment jsdom
// The client has no shared test setup, so this file sets up its own DOM.
import '@testing-library/jest-dom/vitest';
import type { ChatMode, FamilyTreeFocus, ReplyKind } from '@museum/shared';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { sendChatMessage } from '../api/client';
import { StormAudio } from '../audio/stormAudio';
import { FAMILY_TREE_COPY } from '../content/familyTree';
import { ChatPage } from './ChatPage';

vi.mock('../api/client', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../api/client')>()),
  sendChatMessage: vi.fn(),
}));

// Skips the thinking time, so the tests stay fast.
vi.mock('../utils/wait', () => ({ wait: async () => undefined }));

// Drawn on a canvas, which jsdom does not have.
vi.mock('../components/PoseidonShadow', () => ({ PoseidonShadow: () => null }));

/** Longer than any wait in the page. */
const A_WHILE = 5000;

const stone = () => screen.queryByRole('button', { name: 'Break the stone' });
const pass = (ms: number) => act(async () => vi.advanceTimersByTimeAsync(ms));

async function ask(question: string, kind: ReplyKind = 'answer', familyTree?: FamilyTreeFocus) {
  vi.mocked(sendChatMessage).mockImplementationOnce(async (_text: string, mode: ChatMode) => ({
    reply: { mode, kind, text: 'A tale.', matched: true, citation: null, familyTree },
    suggestions: [],
    sessionId: 'session-1',
    state: { patience: 100, mood: 'calm', lockedUntil: null },
    canRegenerate: false,
  }));
  fireEvent.change(screen.getByRole('textbox', { name: 'Message Poseidon' }), {
    target: { value: question },
  });
  fireEvent.click(screen.getByRole('button', { name: 'Send message' }));
  await pass(0);
  // The request was really sent, so "nothing happens" below means something.
  expect(sendChatMessage).toHaveBeenLastCalledWith(
    question,
    expect.anything(),
    undefined,
    expect.anything(),
    [],
  );
}

describe('ChatPage: turned to stone', () => {
  let storm: StormAudio;

  beforeEach(() => {
    vi.useFakeTimers();
    // Replies show at once.
    vi.stubGlobal('matchMedia', () => ({ matches: true }));
    // jsdom has no layout, which the family tree measures.
    vi.stubGlobal(
      'ResizeObserver',
      class {
        observe() {}
        disconnect() {}
      },
    );
    // jsdom has no dialogs.
    HTMLDialogElement.prototype.showModal = function () {
      this.open = true;
    };
    HTMLDialogElement.prototype.close = function () {
      this.open = false;
    };
    storm = new StormAudio();
    vi.spyOn(storm, 'crack');
    render(<ChatPage storm={storm} />);
  });

  afterEach(() => {
    cleanup();
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it('turns to stone after his answer about Medusa, and breaks on the third tap', async () => {
    await ask('Who is Medusa?');
    expect(stone()).not.toBeInTheDocument();
    await pass(A_WHILE);
    expect(stone()).toBeInTheDocument();

    fireEvent.click(stone()!);
    fireEvent.click(stone()!);
    expect(stone()).toBeInTheDocument();
    fireEvent.click(stone()!);
    expect(stone()).not.toBeInTheDocument();
    expect(screen.getByText('I did warn you not to look.')).toBeInTheDocument();
    // Once as the stone sets, then once for each tap.
    expect(storm.crack).toHaveBeenCalledTimes(4);

    await pass(A_WHILE);
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('ends at once on Escape, and does not come back for the same question', async () => {
    await ask('Who is Medusa?');
    await pass(A_WHILE);
    fireEvent(screen.getByRole('dialog'), new Event('cancel', { cancelable: true }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();

    await pass(A_WHILE);
    expect(stone()).not.toBeInTheDocument();
  });

  it('waits while the family tree is open', async () => {
    await ask('Who is Medusa?', 'answer', 'medusa');
    fireEvent.click(screen.getByRole('button', { name: 'See Medusa in the family tree' }));
    await pass(A_WHILE);
    expect(stone()).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: FAMILY_TREE_COPY.close }));
    await pass(A_WHILE);
    expect(stone()).toBeInTheDocument();
  });

  it.each([
    ['another question', 'Who is Triton?', 'answer'],
    ['a care reply', 'I feel like Medusa, alone', 'care'],
  ] as const)('does nothing after %s', async (_name, question, kind) => {
    await ask(question, kind);
    await pass(A_WHILE);
    expect(stone()).not.toBeInTheDocument();
  });
});
