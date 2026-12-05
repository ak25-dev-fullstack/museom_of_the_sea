/**
 * Engine tests with plain state objects (no HTTP): starting a visit, moving through exhibits,
 * leaving, choice availability, typed text, and purity (same input → same output, input never
 * mutated).
 */
import { describe, expect, it } from 'vitest';
import { loadContent } from '../../src/content/loader.js';
import { restoreView, startVisit, takeTurn, type VisitState } from '../../src/engine/index.js';
import { favourBand, quizEligible } from '../../src/engine/view.js';

const content = loadContent();
const SESSION = '11111111-1111-4111-8111-111111111111';

/** A fresh visit's state. */
function fresh(seed = 42): VisitState {
  return startVisit(content, { sessionId: SESSION, seed }).state;
}

/** Takes a turn that must succeed. */
function turn(state: VisitState, input: Parameters<typeof takeTurn>[2]) {
  const result = takeTurn(content, state, input);
  if (!result.ok) throw new Error(`turn refused: ${result.refusal}`);
  return result;
}

const choose = (state: VisitState, choiceId: string) => turn(state, { type: 'choice', choiceId });
const ids = (r: { response: { choices: { id: string }[] } }) => r.response.choices.map((c) => c.id);

/** Walks the visitor through all three entries of an exhibit. */
function walk(state: VisitState, exhibitId: string): VisitState {
  let s = choose(state, `exhibit.${exhibitId}`).state;
  s = choose(s, 'next').state;
  return choose(s, 'next').state;
}

describe('startVisit', () => {
  it('starts at the intro with five exhibits and leave, as myth, with suggestions', () => {
    const { state, response } = startVisit(content, { sessionId: SESSION, seed: 42 });
    expect(state).toMatchObject({
      currentNodeId: 'cs.intro',
      favour: 0,
      flags: { flooded: false },
      visited: ['cs.intro'],
      turn: 0,
      seed: 42,
    });
    expect(response.reply).toMatchObject({ kind: 'intro', speaker: 'poseidon', factKind: 'myth' });
    expect(response.reply.text).not.toMatch(/\{guideName\}/);
    expect(response.reply.text).toContain('Poseidon');
    expect(ids({ response })).toEqual([
      'exhibit.warming-waters',
      'exhibit.ice-poles',
      'exhibit.storms-floods',
      'exhibit.rising-seas',
      'exhibit.mortals',
      'leave',
    ]);
    expect(response.suggestions).toHaveLength(3);
    expect(response.choices[0]?.label).toBe('Warming waters');
    expect(state.lastView).toEqual(response);
  });

  it('is deterministic for the same seed', () => {
    expect(fresh(7).lastView).toEqual(fresh(7).lastView);
  });
});

describe('exhibits', () => {
  it('entry 1 shows its event word for word, with its sources, and records the visit', () => {
    const { state, response } = choose(fresh(), 'exhibit.ice-poles');
    const fact = content.eventsById.get('CL-2020-009')!;
    expect(response.reply).toMatchObject({ kind: 'exhibit', factKind: 'history' });
    expect(response.facts).toEqual([fact]);
    expect(response.reply.text).toContain(`${fact.event} (${fact.date}): ${fact.whatHappened}`);
    expect(ids({ response })).toEqual(['next', 'hub', 'leave']);
    expect(state.currentNodeId).toBe('cs.ice-poles.1');
    expect(state.visited).toEqual(['cs.intro', 'cs.ice-poles.1']);
    expect(state.changingSea.told).toEqual(['CL-2020-009']);
    expect(state.turn).toBe(1);
    expect(state.favour).toBe(0);
  });

  it('includes Human impact and Climate link when filled, and the 2026 caveat', () => {
    const at2 = choose(choose(fresh(), 'exhibit.storms-floods').state, 'next');
    const amphan = content.eventsById.get('CL-2020-015')!;
    expect(at2.response.reply.text).toContain(amphan.humanImpact!);
    expect(at2.response.reply.text).toContain(amphan.climateLink!);

    const thwaites = walk(fresh(), 'rising-seas');
    expect(thwaites.lastView.reply.text).toContain('2026 figures may be revised.');
  });

  it('offers quiz.start once all three entries are seen, and no next at entry 3', () => {
    const s = walk(fresh(), 'warming-waters');
    expect(s.lastView.choices.map((c) => c.id)).toEqual(['quiz.start', 'hub', 'leave']);
    expect(quizEligible(content, s, 'warming-waters')).toBe(true);
    expect(s.lastView.progress.exhibits[0]).toMatchObject({ entriesSeen: 3, token: false });
  });

  it('does not offer the quiz while the exhibit is in review, or once the token is held', () => {
    const s = walk(fresh(), 'warming-waters');
    expect(
      quizEligible(
        content,
        { ...s, changingSea: { ...s.changingSea, review: ['warming-waters'] } },
        'warming-waters',
      ),
    ).toBe(false);
    expect(
      quizEligible(content, { ...s, knowledge: ['token:warming-waters'] }, 'warming-waters'),
    ).toBe(false);
  });

  it('re-opening an entry takes the exhibit out of review (§9 retry rule)', () => {
    const s = fresh();
    const reviewing = { ...s, changingSea: { ...s.changingSea, review: ['ice-poles'] } };
    const { state } = choose(reviewing, 'exhibit.ice-poles');
    expect(state.changingSea.review).toEqual([]);
  });

  it('hub goes to cs.hub; visited and told never get duplicates', () => {
    let s = choose(fresh(), 'exhibit.mortals').state;
    s = choose(s, 'hub').state;
    expect(s.lastView.reply.kind).toBe('hub');
    s = choose(s, 'exhibit.mortals').state;
    expect(s.visited).toEqual(['cs.intro', 'cs.mortals.1', 'cs.hub']);
    expect(s.changingSea.told).toEqual(['CL-2023-007']);
  });
});

describe('choice availability', () => {
  it('refuses a choice that is not in the last view, without changing anything', () => {
    const s = fresh();
    expect(takeTurn(content, s, { type: 'choice', choiceId: 'next' })).toEqual({
      ok: false,
      refusal: 'CHOICE_NOT_AVAILABLE',
    });
    expect(takeTurn(content, s, { type: 'choice', choiceId: 'exhibit.atlantis' })).toMatchObject({
      refusal: 'CHOICE_NOT_AVAILABLE',
    });
  });

  it('refuses choices of later slices that are on screen as NOT_IMPLEMENTED', () => {
    const s = walk(fresh(), 'warming-waters');
    expect(takeTurn(content, s, { type: 'choice', choiceId: 'quiz.start' })).toEqual({
      ok: false,
      refusal: 'NOT_IMPLEMENTED',
    });
  });
});

describe('leave and the ending', () => {
  it('ends the visit with the ending for the tokens held, listing every event told', () => {
    let s = choose(fresh(), 'exhibit.ice-poles').state;
    s = { ...s, knowledge: ['token:ice-poles', 'token:mortals'] };
    s = restoreView(content, s, SESSION).state;
    const { state, response } = choose(s, 'leave');
    expect(state.changingSea).toMatchObject({ status: 'ended', endingId: 'student-of-the-sea' });
    expect(response).toMatchObject({
      status: 'ended',
      choices: [],
      input: { mode: 'none', maxLength: 300 },
      ending: {
        id: 'student-of-the-sea',
        title: 'Student of the Sea',
        tokens: ['ice-poles', 'mortals'],
      },
    });
    expect(response.facts.map((f) => f.eventId)).toEqual(['CL-2020-009']);
  });

  it.each([
    [0, 'landlubber'],
    [1, 'landlubber'],
    [2, 'student-of-the-sea'],
    [4, 'student-of-the-sea'],
    [5, 'keeper-of-the-tides'],
  ])('%i tokens → %s (§10)', (count, ending) => {
    const tokens = content.exhibits.slice(0, count).map((x) => `token:${x.id}`);
    const s = restoreView(content, { ...fresh(), knowledge: tokens }, SESSION).state;
    expect(choose(s, 'leave').state.changingSea.endingId).toBe(ending);
  });

  it('refuses every turn after the ending', () => {
    const ended = choose(fresh(), 'leave').state;
    expect(takeTurn(content, ended, { type: 'text', text: 'hello' })).toEqual({
      ok: false,
      refusal: 'VISIT_ENDED',
    });
  });
});

describe('typed text (walking skeleton)', () => {
  it('clarify changes nothing but the turn', () => {
    const s = fresh();
    const { state, response } = turn(s, { type: 'text', text: '???' });
    expect(response.reply).toMatchObject({ kind: 'clarify', factKind: null });
    expect(response.reply.text).toContain('Speak plainly, visitor.');
    expect(ids({ response })).toEqual(ids({ response: s.lastView }));
    expect({ ...state, lastView: undefined, turn: 0 }).toEqual({ ...s, lastView: undefined });
  });

  it('off-topic costs 1 favour and offers suggestions; favour is clamped at −10', () => {
    const { state, response } = turn(fresh(), { type: 'text', text: "What's for lunch?" });
    expect(response.reply.kind).toBe('offTopic');
    expect(state.favour).toBe(-1);
    expect(response.suggestions).toHaveLength(3);
    const low = turn({ ...fresh(), favour: -10 }, { type: 'text', text: 'lunch?' }).state;
    expect(low.favour).toBe(-10);
  });

  it('meta (and, for now, other recognised kinds) replies with the guide name and suggestions', () => {
    const { state, response } = turn(fresh(), { type: 'text', text: 'Who are you?' });
    expect(response.reply.kind).toBe('meta');
    expect(response.reply.text).not.toContain('{guideName}');
    expect(response.suggestions.length).toBeGreaterThan(0);
    expect(state.favour).toBe(0);
  });

  it('a typed question never moves the visitor', () => {
    const at = choose(fresh(), 'exhibit.mortals').state;
    const { state, response } = turn(at, { type: 'text', text: 'hello' });
    expect(state.currentNodeId).toBe('cs.mortals.1');
    expect(ids({ response })).toEqual(['next', 'hub', 'leave']);
  });
});

describe('purity', () => {
  it('never mutates the state it is given and gives the same result for the same input', () => {
    const s = fresh();
    const before = structuredClone(s);
    const a = takeTurn(content, s, { type: 'choice', choiceId: 'exhibit.warming-waters' });
    const b = takeTurn(content, s, { type: 'choice', choiceId: 'exhibit.warming-waters' });
    expect(s).toEqual(before);
    expect(a).toEqual(b);
  });
});

describe('favourBand (§8.1)', () => {
  it.each([
    [3, false, 'warm'],
    [2, false, 'neutral'],
    [-1, false, 'neutral'],
    [-2, false, 'cold'],
    [5, true, 'stormy'],
  ] as const)('favour %i, flooded %s → %s', (favour, flooded, band) => {
    expect(favourBand({ ...fresh(), favour, flags: { flooded } })).toBe(band);
  });
});
