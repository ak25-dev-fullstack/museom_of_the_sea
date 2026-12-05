import { describe, expect, it } from 'vitest';
import { makeFact, makeView } from '../test/fixtures';
import { addToJournal, initialVisitState, visitReducer, type VisitState } from './visit';

const error = {
  message: 'Could not reach the museum server.',
  canRetry: true,
  needsNewVisit: false,
};

/** Runs a list of actions through the reducer from the initial state. */
function run(...actions: Parameters<typeof visitReducer>[1][]): VisitState {
  return actions.reduce(visitReducer, initialVisitState);
}

describe('visitReducer', () => {
  it('adds the guide reply and stores the view when a response arrives', () => {
    const view = makeView();
    const state = run({ type: 'reset' }, { type: 'response', view });

    expect(state.status).toBe('ready');
    expect(state.view).toBe(view);
    expect(state.messages).toHaveLength(1);
    expect(state.messages[0]).toMatchObject({
      sender: 'poseidon',
      text: view.reply.text,
      factKind: 'myth',
    });
  });

  it("adds the visitor's line when a request is sent, then the reply", () => {
    const state = run(
      { type: 'response', view: makeView() },
      { type: 'request', userText: 'Warming waters' },
      {
        type: 'response',
        view: makeView({ turn: 1, reply: { ...makeView().reply, kind: 'exhibit' } }),
      },
    );

    expect(state.messages.map((m) => m.sender)).toEqual(['poseidon', 'user', 'poseidon']);
    expect(state.messages[1]?.text).toBe('Warming waters');
    expect(new Set(state.messages.map((m) => m.id)).size).toBe(3);
  });

  it('removes the unsent line on failure, keeps the last view and shows the error', () => {
    const view = makeView();
    const state = run(
      { type: 'response', view },
      { type: 'request', userText: 'hello' },
      { type: 'failure', error },
    );

    expect(state.messages).toHaveLength(1);
    expect(state.view).toBe(view);
    expect(state.status).toBe('ready');
    expect(state.error).toEqual(error);
  });

  it('goes back to idle when the very first request fails', () => {
    const state = run({ type: 'reset' }, { type: 'failure', error });
    expect(state.status).toBe('idle');
    expect(state.view).toBeNull();
  });

  it('syncs the view after a conflict without adding a message', () => {
    const synced = makeView({ turn: 4 });
    const state = run({ type: 'response', view: makeView() }, { type: 'sync', view: synced });

    expect(state.view).toBe(synced);
    expect(state.messages).toHaveLength(1);
  });

  it('collects facts in the journal once each', () => {
    const coral = makeFact();
    const ice = makeFact({ eventId: 'CL-2020-009', event: "Antarctica's hottest temperature" });
    const state = run(
      { type: 'response', view: makeView({ facts: [coral] }) },
      { type: 'response', view: makeView({ facts: [coral, ice] }) },
    );

    expect(state.journal.map((f) => f.eventId)).toEqual(['CL-2025-001', 'CL-2020-009']);
  });

  it('keeps the ending facts off the farewell message (the ending card shows them)', () => {
    const view = makeView({
      status: 'ended',
      reply: { ...makeView().reply, kind: 'ending', factKind: 'history' },
      facts: [makeFact()],
      ending: { id: 'landlubber', title: 'Landlubber', tokens: [] },
    });
    const state = run({ type: 'response', view });

    expect(state.messages[0]?.facts).toEqual([]);
    expect(state.journal).toHaveLength(1);
  });

  it('clears the transcript on reset', () => {
    const state = run({ type: 'response', view: makeView() }, { type: 'reset' });
    expect(state.messages).toEqual([]);
    expect(state.view).toBeNull();
    expect(state.status).toBe('loading');
  });
});

describe('addToJournal', () => {
  it('returns the same array when nothing is new', () => {
    const journal = [makeFact()];
    expect(addToJournal(journal, [makeFact()])).toBe(journal);
  });
});
