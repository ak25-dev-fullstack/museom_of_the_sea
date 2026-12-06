/**
 * Every choice the server offers must work. A bounded breadth-first walk over the room: from a
 * few start states (fresh, every entry seen, mid-quiz, flooded mid-quiz, after a list), take
 * **every** choice in each view and check that the engine accepts it (so the API can never answer
 * a choice it offered with an error, such as the old `501 NOT_IMPLEMENTED`). Along the way it
 * checks two view invariants: a flooded view offers only `apologise`, and a view never offers the
 * same choice id twice.
 */
import { describe, expect, it } from 'vitest';
import { loadContent } from '../../src/content/loader.js';
import { restoreView, startVisit, takeTurn, type VisitState } from '../../src/engine/index.js';

const content = loadContent();
const SESSION = '33333333-3333-4333-8333-333333333333';
/** Enough to cover every node, quiz question and the flood, and still run in a few seconds. */
const MAX_STATES = 2000;

function must(state: VisitState, input: Parameters<typeof takeTurn>[2]): VisitState {
  const r = takeTurn(content, state, input);
  if (!r.ok) throw new Error(`setup turn refused: ${r.refusal}`);
  return r.state;
}

/** The start states of the walk. */
function starts(): VisitState[] {
  const fresh = startVisit(content, { sessionId: SESSION, seed: 42 }).state;
  const allSeen = restoreView(
    content,
    {
      ...fresh,
      visited: ['cs.intro', ...content.exhibits.flatMap((x) => [...x.entries])],
      changingSea: {
        ...fresh.changingSea,
        told: content.exhibits.flatMap((x) =>
          x.entries.map((id) => content.nodesById.get(id)!.eventId!),
        ),
      },
    },
    SESSION,
  ).state;
  const atEnd = restoreView(
    content,
    { ...allSeen, currentNodeId: 'cs.storms-floods.3' },
    SESSION,
  ).state;
  const midQuiz = must(must(atEnd, { type: 'choice', choiceId: 'quiz.start' }), {
    type: 'choice',
    choiceId: 'q.storms-floods.1.a',
  });
  const floodedMidQuiz = must(
    must({ ...midQuiz, favour: -4 }, { type: 'text', text: 'You idiot' }),
    {
      type: 'text',
      text: 'hello',
    },
  );
  const listed = must(midQuiz, { type: 'text', text: 'How many storms were there in 2020?' });
  return [fresh, allSeen, atEnd, midQuiz, floodedMidQuiz, listed];
}

/** What makes two states different for the walk (wording and the turn number don't). */
function key(s: VisitState): string {
  return JSON.stringify([
    s.currentNodeId,
    s.favour,
    s.flags,
    s.knowledge,
    s.visited,
    s.changingSea,
    s.lastView.choices.map((c) => c.id),
  ]);
}

describe('every offered choice is accepted', () => {
  it('walks the room taking every choice in every view', () => {
    const queue = starts();
    const seen = new Set(queue.map(key));
    let taken = 0;
    const replyKinds = new Set<string>();

    while (queue.length > 0 && seen.size < MAX_STATES) {
      const state = queue.shift()!;
      const view = state.lastView;
      const choiceIds = view.choices.map((c) => c.id);
      expect(new Set(choiceIds).size, `duplicate choices: ${choiceIds}`).toBe(choiceIds.length);
      if (view.status === 'flooded') expect(choiceIds).toEqual(['apologise']);

      for (const choiceId of choiceIds) {
        const r = takeTurn(content, state, { type: 'choice', choiceId });
        expect(r, `${choiceId} at ${state.currentNodeId}`).toMatchObject({ ok: true });
        if (!r.ok) continue;
        taken++;
        replyKinds.add(r.response.reply.kind);
        const k = key(r.state);
        if (!seen.has(k) && r.state.changingSea.status !== 'ended') {
          seen.add(k);
          queue.push(r.state);
        }
      }
    }

    expect(taken).toBeGreaterThan(1000);
    for (const kind of ['hub', 'exhibit', 'quiz', 'quizResult', 'repent', 'answer', 'ending']) {
      expect(replyKinds, kind).toContain(kind);
    }
  });
});
