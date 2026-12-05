import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import App from './App';
import { ApiError, getSession, sendTurn, startSession } from './api/client';
import { makeFact, makeView } from './test/fixtures';

vi.mock('./api/client', async (importOriginal) => ({
  ...(await importOriginal<typeof import('./api/client')>()),
  startSession: vi.fn(),
  getSession: vi.fn(),
  sendTurn: vi.fn(),
}));

const SAVED_KEY = 'museum-of-the-sea.sessionId';

/** Enters the intro and skips straight to the Begin / Continue buttons. */
async function skipIntro(user: ReturnType<typeof userEvent.setup>) {
  await user.click(screen.getByRole('button', { name: 'Enter the storm' }));
  await user.click(screen.getByRole('button', { name: 'Skip intro' }));
}

/** Renders the app and begins a visit that opens on `view`. */
async function beginVisit(view = makeView()) {
  vi.mocked(startSession).mockResolvedValue(view);
  const user = userEvent.setup();
  render(<App />);
  await skipIntro(user);
  await user.click(screen.getByRole('button', { name: 'Begin your visit' }));
  await user.click(screen.getByRole('button', { name: 'Enter The Changing Sea' }));
  await screen.findByText(view.reply.text);
  return user;
}

beforeEach(() => {
  vi.mocked(startSession).mockReset();
  vi.mocked(getSession).mockReset();
  vi.mocked(sendTurn).mockReset();
  localStorage.clear();
});

describe('App', () => {
  it('starts on the intro gate', () => {
    render(<App />);
    expect(screen.getByRole('button', { name: 'Enter the storm' })).toBeInTheDocument();
  });

  it('offers the two rooms after "Begin your visit", without starting a visit yet', async () => {
    const user = userEvent.setup();
    render(<App />);
    await skipIntro(user);
    await user.click(screen.getByRole('button', { name: 'Begin your visit' }));

    expect(screen.getByRole('heading', { name: 'Choose a room' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Enter The Changing Sea' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Enter Mythological Creatures' })).toHaveTextContent(
      'In preparation',
    );
    expect(startSession).not.toHaveBeenCalled();
  });

  it('opens the empty mythological creatures room without the API, and goes back', async () => {
    const user = userEvent.setup();
    render(<App />);
    await skipIntro(user);
    await user.click(screen.getByRole('button', { name: 'Begin your visit' }));
    await user.click(screen.getByRole('button', { name: 'Enter Mythological Creatures' }));

    expect(screen.getByRole('heading', { name: 'Mythological Creatures' })).toBeInTheDocument();
    expect(screen.getByText('This room is being prepared')).toBeInTheDocument();
    const cases = screen.getByRole('list', { name: 'Mythological Creatures exhibits' });
    expect(within(cases).getAllByRole('listitem')).toHaveLength(4);
    expect(startSession).not.toHaveBeenCalled();
    expect(sendTurn).not.toHaveBeenCalled();

    await user.click(screen.getByRole('button', { name: 'Back to the rooms' }));
    expect(screen.getByRole('heading', { name: 'Choose a room' })).toBeInTheDocument();
  });

  it('begins a visit: the welcome is labelled as myth, with choices and suggestions', async () => {
    await beginVisit();

    expect(screen.getByText('Myth')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Warming waters' })).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: 'How many storms were there in 2020?' }),
    ).toBeInTheDocument();
    expect(screen.getByText(/^Poseidon is/, { selector: '.mood' })).toHaveTextContent(
      'Poseidon is watchful',
    );
    expect(localStorage.getItem(SAVED_KEY)).toBe(makeView().sessionId);
  });

  it('sends a clicked choice and shows the exhibit with its fact and sources', async () => {
    const user = await beginVisit();
    vi.mocked(sendTurn).mockResolvedValue(
      makeView({
        turn: 1,
        reply: {
          kind: 'exhibit',
          speaker: 'poseidon',
          text: 'Put your hand to this glass.',
          factKind: 'history',
          label: null,
        },
        facts: [makeFact()],
        choices: [
          { id: 'next', label: 'Next' },
          { id: 'hub', label: 'Back to the hall' },
        ],
      }),
    );

    await user.click(screen.getByRole('button', { name: 'Warming waters' }));

    expect(sendTurn).toHaveBeenCalledWith(makeView().sessionId, {
      type: 'choice',
      choiceId: 'exhibit.warming-waters',
    });
    expect(await screen.findByText('Put your hand to this glass.')).toBeInTheDocument();
    const card = screen.getByRole('article', { name: /Biggest coral bleaching/ });
    expect(within(card).getByRole('link', { name: 'The Maritime Executive' })).toHaveAttribute(
      'rel',
      'noopener noreferrer',
    );
    // The visitor's choice appears as their line in the conversation.
    expect(within(screen.getByRole('log')).getByText('Warming waters')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Journal/ })).toHaveTextContent('1');
  });

  it('sends a typed question and clears the box once the guide replies', async () => {
    const user = await beginVisit();
    vi.mocked(sendTurn).mockResolvedValue(
      makeView({
        turn: 1,
        reply: {
          ...makeView().reply,
          kind: 'noMatch',
          text: 'The sea keeps no record of that.',
          factKind: null,
        },
      }),
    );

    const box = screen.getByRole('textbox', { name: 'Ask Poseidon a question' });
    await user.type(box, 'volcanoes in 2019{Enter}');

    expect(sendTurn).toHaveBeenCalledWith(makeView().sessionId, {
      type: 'text',
      text: 'volcanoes in 2019',
    });
    expect(await screen.findByText('The sea keeps no record of that.')).toBeInTheDocument();
    expect(box).toHaveValue('');
  });

  it('keeps the typed text and offers to try again when the server cannot be reached', async () => {
    const user = await beginVisit();
    vi.mocked(sendTurn).mockRejectedValueOnce(
      new ApiError(0, 'NETWORK_ERROR', 'Could not reach the museum server.'),
    );

    const box = screen.getByRole('textbox', { name: 'Ask Poseidon a question' });
    await user.type(box, 'storms in 2020{Enter}');

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Could not reach the museum server.',
    );
    expect(box).toHaveValue('storms in 2020');

    vi.mocked(sendTurn).mockResolvedValueOnce(
      makeView({ turn: 1, reply: { ...makeView().reply, text: 'Thirty storms.' } }),
    );
    await user.click(screen.getByRole('button', { name: 'Try again' }));
    expect(await screen.findByText('Thirty storms.')).toBeInTheDocument();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('floods the room on a rude message and calms it after an apology', async () => {
    const user = await beginVisit();
    vi.mocked(sendTurn).mockResolvedValueOnce(
      makeView({
        status: 'flooded',
        turn: 1,
        reply: {
          kind: 'flood',
          speaker: 'poseidon',
          text: 'ENOUGH. The sea rises.',
          factKind: null,
          label: null,
        },
        choices: [{ id: 'apologise', label: 'Apologise' }],
        suggestions: [],
        effects: ['flood'],
        progress: { ...makeView().progress, favourBand: 'stormy' },
      }),
    );

    await user.type(screen.getByRole('textbox'), 'you are useless{Enter}');

    expect(await screen.findByText('The sea is rising')).toBeInTheDocument();
    expect(screen.getByText(/^Poseidon is/, { selector: '.mood' })).toHaveTextContent(
      'Poseidon is furious',
    );
    expect(screen.queryByRole('button', { name: 'Leave the room' })).not.toBeInTheDocument();

    vi.mocked(sendTurn).mockResolvedValueOnce(
      makeView({
        turn: 2,
        reply: { ...makeView().reply, kind: 'repent', text: 'Very well. The waters fall.' },
        effects: ['calm'],
        progress: { ...makeView().progress, favourBand: 'cold' },
      }),
    );
    await user.click(screen.getByRole('button', { name: 'Apologise' }));

    expect(await screen.findByText('Very well. The waters fall.')).toBeInTheDocument();
    expect(screen.queryByText('The sea is rising')).not.toBeInTheDocument();
    expect(screen.getByText(/^Poseidon is/, { selector: '.mood' })).toHaveTextContent(
      'Poseidon is displeased',
    );
  });

  it('shows the quiz as lettered options with the question number', async () => {
    const user = await beginVisit();
    vi.mocked(sendTurn).mockResolvedValue(
      makeView({
        turn: 4,
        reply: {
          ...makeView().reply,
          kind: 'quiz',
          text: 'What record did global daily sea surface temperature hit?',
          factKind: null,
        },
        quiz: { exhibitId: 'warming-waters', questionNumber: 1, of: 3, paused: false },
        choices: [
          { id: 'q.warming-waters.1.a', label: '25.19 °C' },
          { id: 'q.warming-waters.1.b', label: '21.02 °C' },
          { id: 'q.warming-waters.1.c', label: '18.3 °C' },
          { id: 'quiz.stop', label: 'Stop the quiz' },
          { id: 'leave', label: 'Leave the room' },
        ],
      }),
    );

    await user.click(screen.getByRole('button', { name: 'Warming waters' }));

    const quiz = await screen.findByRole('group', { name: 'Question 1 of 3' });
    expect(within(quiz).getAllByRole('button')).toHaveLength(3);
    expect(within(quiz).getByRole('button', { name: '21.02 °C' })).toBeInTheDocument();
  });

  it('shows the ending with tokens and what was learned, and forgets the saved visit', async () => {
    const user = await beginVisit();
    vi.mocked(sendTurn).mockResolvedValue(
      makeView({
        status: 'ended',
        turn: 9,
        reply: {
          ...makeView().reply,
          kind: 'ending',
          text: 'Go well, mortal.',
          factKind: 'history',
        },
        facts: [makeFact()],
        choices: [],
        suggestions: [],
        input: { mode: 'none', maxLength: 300 },
        ending: {
          id: 'student-of-the-sea',
          title: 'Student of the Sea',
          tokens: ['warming-waters', 'mortals'],
        },
      }),
    );

    await user.click(screen.getByRole('button', { name: 'Leave the room' }));

    expect(await screen.findByRole('heading', { name: 'Student of the Sea' })).toBeInTheDocument();
    expect(
      screen.getByText('Tokens earned: Warming waters, What mortals have done.'),
    ).toBeInTheDocument();
    expect(screen.getByRole('article', { name: /Biggest coral bleaching/ })).toBeInTheDocument();
    expect(screen.queryByRole('textbox')).not.toBeInTheDocument();
    expect(localStorage.getItem(SAVED_KEY)).toBeNull();
  });

  it('continues a saved visit, and starts afresh if the server has forgotten it', async () => {
    localStorage.setItem(SAVED_KEY, 'old-visit');
    vi.mocked(getSession).mockRejectedValue(
      new ApiError(404, 'SESSION_NOT_FOUND', 'No such visit.'),
    );
    vi.mocked(startSession).mockResolvedValue(makeView());
    const user = userEvent.setup();
    render(<App />);
    await skipIntro(user);

    await user.click(screen.getByRole('button', { name: 'Continue your visit' }));

    expect(getSession).toHaveBeenCalledWith('old-visit');
    expect(await screen.findByText(makeView().reply.text)).toBeInTheDocument();
    expect(localStorage.getItem(SAVED_KEY)).toBe(makeView().sessionId);
  });

  it('opens and closes the journal', async () => {
    const user = await beginVisit();

    await user.click(screen.getByRole('button', { name: /Journal/ }));
    const dialog = screen.getByRole('dialog', { name: 'Journal' });
    expect(within(dialog).getByText(/Nothing yet/)).toBeInTheDocument();
    expect(within(dialog).getByRole('button', { name: 'Close' })).toHaveFocus();

    await user.keyboard('{Escape}');
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });
});
