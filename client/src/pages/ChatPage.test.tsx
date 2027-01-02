// @vitest-environment jsdom
// The client has no shared test setup, so this file sets up its own DOM.
import '@testing-library/jest-dom/vitest';
import type { ChatResponse, ReplyKind } from '@museum/shared';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { regenerateReply, sendChatMessage } from '../api/client';
import { ERROR_REPLY } from '../hooks/useMuseum';
import { MODE_SWITCH_SKIP_KEY } from '../utils/modeSwitchChoice';
import { ChatPage } from './ChatPage';

vi.mock('../api/client', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../api/client')>()),
  sendChatMessage: vi.fn(),
  regenerateReply: vi.fn(),
}));

// Skips the thinking time, so the tests stay fast.
vi.mock('../utils/wait', () => ({ wait: async () => undefined }));

// Drawn on a canvas, which jsdom does not have. It has its own tests.
vi.mock('../components/PoseidonShadow', () => ({ PoseidonShadow: () => null }));

// Replies show at once, so the tests stay fast. The "while he speaks" tests turn this off.
beforeEach(() => {
  vi.stubGlobal('matchMedia', () => ({ matches: true }));
  // jsdom has no modal dialogs, so open and close them by attribute.
  HTMLDialogElement.prototype.showModal = function () {
    this.setAttribute('open', '');
  };
  HTMLDialogElement.prototype.close = function () {
    this.removeAttribute('open');
  };
});

const chooseMode = (label: 'Learning' | 'Immersion') => {
  fireEvent.click(screen.getByRole('button', { name: /^conversation mode: /i }));
  fireEvent.click(screen.getByRole('menuitemradio', { name: new RegExp(`^${label}`, 'i') }));
};
const toLearning = () => chooseMode('Learning');
const toImmersion = () => chooseMode('Immersion');

const box = () => screen.getByRole('textbox', { name: 'Message Poseidon' });
const chips = () => screen.queryByRole('group', { name: 'Suggested questions' });
const chipsToggle = () => screen.queryByRole('button', { name: 'Suggested questions' });
const shelf = () => screen.queryByRole('group', { name: 'Altar Offerings' });

async function ask(
  kind: ReplyKind,
  text: string,
  locked = false,
  suggestions = ['Tell me about Triton'],
  canRegenerate = false,
) {
  const response: ChatResponse = {
    reply: { mode: 'immersion', kind, text, matched: false, citation: null },
    suggestions: kind === 'care' || kind === 'insult' || locked ? [] : suggestions,
    sessionId: 'session-1',
    state: {
      patience: locked ? 0 : 100,
      mood: locked ? 'furious' : 'calm',
      lockedUntil: locked ? Date.now() + 60_000 : null,
    },
    canRegenerate,
  };
  vi.mocked(sendChatMessage).mockResolvedValueOnce(response);
  fireEvent.change(box(), { target: { value: 'A message' } });
  fireEvent.click(screen.getByRole('button', { name: 'Send message' }));
  await screen.findAllByText(text);
}

describe('ChatPage mode switch warning', () => {
  beforeEach(() => {
    window.localStorage.clear();
    window.sessionStorage.clear();
  });

  afterEach(cleanup);

  it('warns before switching in both directions', () => {
    render(<ChatPage />);

    toLearning();
    expect(screen.getByRole('dialog', { name: 'Switch to Learning Mode?' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Enter Learning Mode' }));

    toImmersion();
    expect(screen.getByRole('dialog', { name: 'Switch to Immersion Mode?' })).toBeInTheDocument();
  });

  it('moves focus to Cancel when the modal opens', () => {
    render(<ChatPage />);

    toLearning();

    expect(screen.getByRole('button', { name: 'Cancel' })).toHaveFocus();
  });

  it('closes on Escape without switching mode', () => {
    render(<ChatPage />);

    toLearning();
    fireEvent(screen.getByRole('dialog'), new Event('cancel', { cancelable: true }));

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: 'Conversation mode: Immersion' }),
    ).toBeInTheDocument();
  });

  it('focuses the mode button when a mode is chosen, so focus can return to it', () => {
    // Skip the warning so the modal does not take focus and we can see where it went.
    window.sessionStorage.setItem(`${MODE_SWITCH_SKIP_KEY}_learning`, 'true');
    render(<ChatPage />);

    toLearning();

    expect(screen.getByRole('button', { name: 'Conversation mode: Learning' })).toHaveFocus();
  });

  it('stays in the same mode on Cancel', () => {
    render(<ChatPage />);

    toLearning();
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: 'Conversation mode: Immersion' }),
    ).toBeInTheDocument();
  });

  it.each([
    { hidden: 'Learning', other: 'Immersion' },
    { hidden: 'Immersion', other: 'Learning' },
  ])('hides only the $hidden Mode warning after "Don\'t ask again"', ({ hidden, other }) => {
    render(<ChatPage />);
    // The chat starts in Immersion Mode, so switch once first to test the other direction.
    if (hidden === 'Immersion') {
      toLearning();
      fireEvent.click(screen.getByRole('button', { name: 'Enter Learning Mode' }));
    }
    const switchTo = { Learning: toLearning, Immersion: toImmersion };

    switchTo[hidden as keyof typeof switchTo]();
    fireEvent.click(screen.getByRole('checkbox', { name: "Don't ask again" }));
    fireEvent.click(screen.getByRole('button', { name: `Enter ${hidden} Mode` }));

    switchTo[other as keyof typeof switchTo]();
    expect(screen.getByRole('dialog', { name: `Switch to ${other} Mode?` })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: `Enter ${other} Mode` }));

    switchTo[hidden as keyof typeof switchTo]();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('shows the warning again after New Audience', () => {
    render(<ChatPage />);

    toLearning();
    fireEvent.click(screen.getByRole('checkbox', { name: "Don't ask again" }));
    fireEvent.click(screen.getByRole('button', { name: 'Enter Learning Mode' }));
    toImmersion();
    fireEvent.click(screen.getByRole('button', { name: 'Enter Immersion Mode' }));

    fireEvent.click(screen.getByRole('button', { name: /new audience/i }));
    toLearning();
    expect(screen.getByRole('dialog', { name: 'Switch to Learning Mode?' })).toBeInTheDocument();
  });

  it('ignores a choice saved for good by an older version', () => {
    window.localStorage.setItem(MODE_SWITCH_SKIP_KEY, 'true');
    render(<ChatPage />);

    toLearning();
    expect(screen.getByRole('dialog', { name: 'Switch to Learning Mode?' })).toBeInTheDocument();
  });
});

describe('ChatPage New Audience', () => {
  afterEach(cleanup);

  const newAudience = () => fireEvent.click(screen.getByRole('button', { name: /new audience/i }));
  const warning = () => screen.queryByRole('dialog', { name: 'Start a new conversation?' });
  const confirm = () =>
    fireEvent.click(screen.getByRole('button', { name: 'Start new conversation' }));

  it('does not ask when there is nothing to lose', () => {
    render(<ChatPage />);
    fireEvent.change(box(), { target: { value: '   ' } });
    newAudience();

    expect(warning()).not.toBeInTheDocument();
    expect(box()).toHaveValue('');
  });

  it('asks before clearing a message that was typed but not sent', () => {
    render(<ChatPage />);
    fireEvent.change(box(), { target: { value: 'A half-written question' } });
    newAudience();

    expect(warning()).toBeInTheDocument();
    expect(box()).toHaveValue('A half-written question');

    confirm();
    expect(warning()).not.toBeInTheDocument();
    expect(box()).toHaveValue('');
    expect(box()).toHaveFocus();
    expect(screen.getByRole('button', { name: 'Send message' })).toBeDisabled();

    // The new conversation is empty, so there is nothing to ask about.
    newAudience();
    expect(warning()).not.toBeInTheDocument();
  });

  it('asks before clearing the conversation', async () => {
    render(<ChatPage />);
    await ask('answer', 'I am Poseidon.');
    newAudience();
    expect(warning()).toBeInTheDocument();
    expect(screen.getAllByText('I am Poseidon.')).not.toHaveLength(0);

    confirm();
    expect(warning()).not.toBeInTheDocument();
    expect(screen.queryAllByText('I am Poseidon.')).toHaveLength(0);
  });

  it.each([
    ['Cancel', () => fireEvent.click(screen.getByRole('button', { name: 'Cancel' }))],
    ['a click on the backdrop', () => fireEvent.click(warning()!)],
    // Escape makes the browser close the dialog, which then says so.
    ['Escape', () => fireEvent(warning()!, new Event('close'))],
  ])('keeps everything on %s', async (_name, dismiss) => {
    render(<ChatPage />);
    await ask('answer', 'I am Poseidon.');
    fireEvent.change(box(), { target: { value: 'A half-written question' } });
    newAudience();
    dismiss();

    expect(warning()).not.toBeInTheDocument();
    expect(screen.getAllByText('I am Poseidon.')).not.toHaveLength(0);
    expect(box()).toHaveValue('A half-written question');
  });
});

describe('ChatPage editing an earlier question', () => {
  beforeEach(() => vi.mocked(sendChatMessage).mockClear());
  afterEach(cleanup);

  const warning = () => screen.queryByRole('dialog', { name: 'Confirm edit' });
  const edit = (question: number, text: string) => {
    fireEvent.click(screen.getAllByRole('button', { name: 'Edit message' })[question]!);
    fireEvent.change(screen.getByRole('textbox', { name: 'Edit your message' }), {
      target: { value: text },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Save and Resend' }));
  };

  it('warns before it removes later questions, and changes nothing on Cancel', async () => {
    render(<ChatPage />);
    await ask('answer', 'First answer.');
    await ask('answer', 'Second answer.');
    edit(0, 'Who is Triton?');

    expect(warning()).toHaveTextContent('This removes the question you asked after this one');
    fireEvent.click(within(warning()!).getByRole('button', { name: 'Cancel' }));
    expect(warning()).not.toBeInTheDocument();
    expect(sendChatMessage).toHaveBeenCalledTimes(2);
    expect(screen.getAllByText('Second answer.')).not.toHaveLength(0);
    expect(screen.getByDisplayValue('Who is Triton?')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Save and Resend' }));
    fireEvent.click(screen.getByRole('button', { name: 'Remove and Resend' }));
    await waitFor(() => expect(sendChatMessage).toHaveBeenCalledTimes(3));
    expect(screen.queryAllByText('Second answer.')).toHaveLength(0);
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('does not warn for the latest question', async () => {
    render(<ChatPage />);
    await ask('answer', 'First answer.');
    edit(0, 'Who is Triton?');

    expect(warning()).not.toBeInTheDocument();
    await waitFor(() => expect(sendChatMessage).toHaveBeenCalledTimes(2));
  });
});

describe('ChatPage care replies', () => {
  afterEach(cleanup);

  it.each(['learning', 'immersion'])(
    'hides the chips until the next reply in %s mode',
    async (mode) => {
      render(<ChatPage />);
      if (mode === 'learning') {
        toLearning();
        fireEvent.click(screen.getByRole('button', { name: 'Enter Learning Mode' }));
      }
      expect(chips()).toBeInTheDocument();

      await ask('care', 'Please talk to someone.');
      expect(chips()).not.toBeInTheDocument();
      expect(box()).toBeEnabled();

      expect(chipsToggle()).not.toBeInTheDocument();

      await ask('smallTalk', 'You are welcome.');
      expect(chipsToggle()).toBeInTheDocument();
    },
  );

  it('puts the lockout and its offerings away, then brings them back', async () => {
    const { container } = render(<ChatPage />);
    const page = container.querySelector('.poseidon-page');

    await ask('locked', 'Silence.', true);
    expect(shelf()).toBeInTheDocument();
    expect(screen.getByText('Poseidon refuses to answer you')).toBeInTheDocument();
    expect(screen.getByRole('timer')).toHaveTextContent(/^Or wait (59|60) seconds\.$/);

    await ask('care', 'Please talk to someone.', true);
    expect(shelf()).not.toBeInTheDocument();
    expect(chips()).not.toBeInTheDocument();
    expect(screen.queryByText('Poseidon refuses to answer you')).not.toBeInTheDocument();
    expect(screen.queryByRole('timer')).not.toBeInTheDocument();
    expect(page).toHaveAttribute('data-locked', 'false');
    expect(page).toHaveAttribute('data-mood', 'calm');
    expect(box()).toBeEnabled();

    await ask('locked', 'Still silence.', true);
    expect(shelf()).toBeInTheDocument();
    expect(page).toHaveAttribute('data-locked', 'true');
  });
});

describe('ChatPage suggested questions', () => {
  afterEach(cleanup);

  const chipTexts = () =>
    within(screen.getByRole('group', { name: 'Suggested questions' }))
      .getAllByRole('button')
      .map((chip) => chip.textContent);

  it('swaps the starter questions for those of the latest reply', async () => {
    render(<ChatPage />);
    expect(chipTexts()).toContain('Who are you, Poseidon?');
    expect(chipTexts().at(-1)).toBe('Surprise me');

    await ask('answer', 'I am the sea.', false, ['Tell me about Triton', 'Tell me about Nereus']);
    fireEvent.click(chipsToggle()!);
    expect(chipTexts()).toEqual(['Tell me about Triton', 'Tell me about Nereus', 'Surprise me']);
  });

  it('sends a chip as a message', async () => {
    render(<ChatPage />);
    await ask('answer', 'I am the sea.');
    fireEvent.click(chipsToggle()!);
    const chip = screen.getByRole('button', { name: 'Tell me about Triton' });
    await waitFor(() => expect(chip).toBeEnabled());

    vi.mocked(sendChatMessage).mockRejectedValueOnce(new Error('offline'));
    fireEvent.click(chip);

    expect(sendChatMessage).toHaveBeenLastCalledWith(
      'Tell me about Triton',
      'immersion',
      'session-1',
      false,
      [],
    );
    // A failed reply keeps the chips that were there.
    await waitFor(() => expect(chipTexts()).toContain('Tell me about Triton'));
  });

  it('shows none after an insult', async () => {
    render(<ChatPage />);
    await ask('insult', 'Careful, mortal.');
    expect(chips()).not.toBeInTheDocument();
    expect(chipsToggle()).not.toBeInTheDocument();
  });

  it('folds them away after the first question, and lets the visitor open them again', async () => {
    render(<ChatPage />);
    expect(chips()).toBeInTheDocument();
    expect(chipsToggle()).not.toBeInTheDocument();

    await ask('answer', 'I am the sea.');
    expect(chips()).not.toBeInTheDocument();
    expect(chipsToggle()).toHaveAttribute('aria-expanded', 'false');

    fireEvent.click(chipsToggle()!);
    expect(chipsToggle()).toHaveAttribute('aria-expanded', 'true');
    expect(chips()).toBeInTheDocument();

    // They stay open until the visitor closes them.
    await ask('answer', 'I am the storm.');
    expect(chips()).toBeInTheDocument();
    fireEvent.click(chipsToggle()!);
    expect(chips()).not.toBeInTheDocument();
  });

  it('brings the starter questions back on New Audience, and folds them away again', async () => {
    render(<ChatPage />);
    await ask('answer', 'I am the sea.');
    fireEvent.click(chipsToggle()!);

    fireEvent.click(screen.getByRole('button', { name: /new audience/i }));
    fireEvent.click(screen.getByRole('button', { name: 'Start new conversation' }));
    expect(chipsToggle()).not.toBeInTheDocument();
    expect(chipTexts()).toContain('Who are you, Poseidon?');

    await ask('answer', 'I am the storm.');
    expect(chips()).not.toBeInTheDocument();
  });
});

describe('ChatPage while he speaks', () => {
  beforeEach(() => {
    vi.stubGlobal('matchMedia', () => ({ matches: false }));
    vi.mocked(sendChatMessage).mockClear();
  });

  afterEach(cleanup);

  const LONG_REPLY = 'word '.repeat(40).trim();
  const send = () => screen.getByRole('button', { name: 'Send message' });
  const chip = () => screen.getByRole('button', { name: 'Tell me about Triton' });

  it('takes the next question only once the whole reply is showing', async () => {
    const { container } = render(<ChatPage />);
    await ask('answer', LONG_REPLY);
    fireEvent.click(chipsToggle()!);

    // Typing ahead works, but nothing is sent and the text is kept.
    fireEvent.change(box(), { target: { value: 'Who is Medusa?' } });
    expect(chip()).toBeDisabled();
    expect(send()).toBeDisabled();
    fireEvent.keyDown(box(), { key: 'Enter' });
    expect(sendChatMessage).toHaveBeenCalledTimes(1);
    expect(box()).toHaveValue('Who is Medusa?');

    fireEvent.click(screen.getByRole('button', { name: 'Edit message' }));
    expect(screen.getByRole('button', { name: 'Save and Resend' })).toBeDisabled();

    // A click on the reply shows the rest of it.
    fireEvent.click(container.querySelector('.spoken-text-full')!.parentElement!);
    expect(chip()).toBeEnabled();
    expect(send()).toBeEnabled();
    expect(screen.getByRole('button', { name: 'Save and Resend' })).toBeEnabled();
  });

  it('does not wait for a reply that was deleted', async () => {
    HTMLDialogElement.prototype.close = function () {
      this.removeAttribute('open');
    };
    render(<ChatPage />);
    await ask('answer', LONG_REPLY);
    fireEvent.click(chipsToggle()!);
    expect(chip()).toBeDisabled();

    fireEvent.click(screen.getByRole('button', { name: 'OK', hidden: true }));
    expect(chip()).toBeEnabled();
  });
});

describe('ChatPage copying a message', () => {
  beforeEach(() => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
  });

  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  /** Asks a question, copies it, and waits for the message by the button. */
  async function copyWith(clipboard: { writeText: () => Promise<void> } | undefined) {
    vi.stubGlobal('navigator', { clipboard });
    render(<ChatPage />);
    await ask('answer', 'I am Poseidon.');
    fireEvent.click(screen.getByRole('button', { name: 'Copy message' }));
  }

  it('says "Copied" once the text is on the clipboard', async () => {
    const writeText = vi.fn(async () => undefined);
    await copyWith({ writeText });

    expect(await screen.findByText('Copied')).toHaveAttribute('role', 'status');
    expect(writeText).toHaveBeenCalledWith('A message');
  });

  it('says "Couldn\'t copy" when the browser refuses', async () => {
    await copyWith({ writeText: () => Promise.reject(new Error('Not allowed')) });

    expect(await screen.findByText("Couldn't copy")).toHaveAttribute('role', 'status');
  });

  it('says "Couldn\'t copy" when there is no clipboard, as over plain HTTP', async () => {
    await copyWith(undefined);

    expect(await screen.findByText("Couldn't copy")).toHaveAttribute('role', 'status');
  });
});

describe('ChatPage asking for a better answer', () => {
  afterEach(cleanup);

  const button = () => screen.queryByRole('button', { name: 'Not what I asked' });

  /** Clicks it once he has finished speaking. Until then it is disabled. */
  async function clickButton() {
    await waitFor(() => expect(button()).toBeEnabled());
    fireEvent.click(button()!);
  }

  it('swaps the reply for the new one, then puts the button away', async () => {
    vi.mocked(regenerateReply).mockResolvedValueOnce({
      reply: {
        mode: 'immersion',
        kind: 'ai',
        text: 'The storm I sent to break his raft.',
        matched: false,
        citation: null,
      },
    });
    render(<ChatPage />);
    await ask('answer', 'Aeolus keeps his gusts.', false, [], true);

    await clickButton();

    expect(await screen.findAllByText('The storm I sent to break his raft.')).not.toHaveLength(0);
    expect(screen.queryByText('Aeolus keeps his gusts.')).not.toBeInTheDocument();
    expect(button()).not.toBeInTheDocument();
  });

  it('keeps the reply and says so when there is no better one', async () => {
    vi.mocked(regenerateReply).mockResolvedValueOnce({ reply: null });
    render(<ChatPage />);
    await ask('answer', 'Aeolus keeps his gusts.', false, [], true);

    await clickButton();

    const status = await screen.findByText('No better answer right now');
    expect(status).toHaveAttribute('role', 'status');
    expect(screen.getAllByText('Aeolus keeps his gusts.')).not.toHaveLength(0);
    expect(button()).not.toBeInTheDocument();
  });

  it('is only on the latest reply', async () => {
    render(<ChatPage />);
    await ask('answer', 'The first answer.', false, [], true);
    await ask('answer', 'The second answer.', false, [], true);
    expect(screen.getAllByRole('button', { name: 'Not what I asked' })).toHaveLength(1);
  });

  it('is not there when the server does not offer it', async () => {
    render(<ChatPage />);
    await ask('answer', 'The first answer.');
    expect(button()).not.toBeInTheDocument();
  });
});

describe('ChatPage retrying a failed question', () => {
  afterEach(cleanup);

  const retryButton = () => screen.queryByRole('button', { name: 'Retry' });

  async function askAndFail(question: string) {
    vi.mocked(sendChatMessage).mockRejectedValueOnce(new Error('offline'));
    fireEvent.change(box(), { target: { value: question } });
    fireEvent.click(screen.getByRole('button', { name: 'Send message' }));
    await waitFor(() => expect(retryButton()).toBeEnabled());
  }

  it('answers the question in place of the error', async () => {
    render(<ChatPage />);
    await askAndFail('Who is Triton?');

    vi.mocked(sendChatMessage).mockResolvedValueOnce({
      reply: { mode: 'immersion', kind: 'answer', text: 'My son.', matched: true, citation: null },
      suggestions: [],
      sessionId: 'session-1',
      state: { patience: 100, mood: 'calm', lockedUntil: null },
      canRegenerate: false,
    });
    fireEvent.click(retryButton()!);

    expect(await screen.findAllByText('My son.')).not.toHaveLength(0);
    expect(vi.mocked(sendChatMessage).mock.lastCall?.[0]).toBe('Who is Triton?');
    expect(screen.getAllByText('Who is Triton?')).toHaveLength(1);
    expect(screen.queryByText(ERROR_REPLY.immersion)).not.toBeInTheDocument();
    expect(retryButton()).not.toBeInTheDocument();
  });

  it('is gone once the visitor asks something else', async () => {
    render(<ChatPage />);
    await askAndFail('Who is Triton?');
    await ask('answer', 'The sea remembers.');

    expect(screen.getByText(ERROR_REPLY.immersion)).toBeInTheDocument();
    expect(retryButton()).not.toBeInTheDocument();
  });
});
