/**
 * Engine tests with plain state objects (no HTTP): starting a visit, moving through exhibits,
 * leaving, choice availability, typed text (questions, lists, `hear.*` choices, choices kept
 * after typed text), and purity (same input → same output, input never mutated).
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
  it('entry 1 retells its event, keeps it exact in facts with its sources, and records the visit', () => {
    const { state, response } = choose(fresh(), 'exhibit.ice-poles');
    const fact = content.eventsById.get('CL-2020-009')!;
    expect(response.reply).toMatchObject({ kind: 'exhibit', factKind: 'history' });
    expect(response.facts).toEqual([fact]);
    expect(response.reply.text).toContain(content.retellings['CL-2020-009']!.whatHappened);
    expect(ids({ response })).toEqual(['next', 'hub', 'leave']);
    expect(state.currentNodeId).toBe('cs.ice-poles.1');
    expect(state.visited).toEqual(['cs.intro', 'cs.ice-poles.1']);
    expect(state.changingSea.told).toEqual(['CL-2020-009']);
    expect(state.turn).toBe(1);
    expect(state.favour).toBe(0);
  });

  it('includes Human impact and Climate link when filled, and the 2026 caveat', () => {
    const at2 = choose(choose(fresh(), 'exhibit.storms-floods').state, 'next');
    const amphan = content.retellings['CL-2020-015']!; // spoken (D29); exact in facts[]
    expect(at2.response.reply.text).toContain(amphan.humanImpact!);
    expect(at2.response.reply.text).toContain(amphan.climateLink!);
    expect(at2.response.facts).toEqual([content.eventsById.get('CL-2020-015')]);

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

describe('typed text: kinds without a question', () => {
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

  it('meta replies with the guide name and suggestions, and no favour change', () => {
    const { state, response } = turn(fresh(), { type: 'text', text: 'Who are you?' });
    expect(response.reply.kind).toBe('meta');
    expect(response.reply.text).not.toContain('{guideName}');
    expect(response.suggestions.length).toBeGreaterThan(0);
    expect(state.favour).toBe(0);
  });

  it.each([
    ['hello', 'greeting'],
    ['How are you?', 'howAreYou'],
    ['hi, how are you?', 'howAreYou'],
    ['great, thanks', 'thanks'],
    ['bye', 'bye'],
    ['ok', 'ack'],
  ] as const)(
    'small talk %j: a meta reply from the %s lines, no favour change (D28)',
    (text, group) => {
      const s = fresh();
      const { state, response } = turn(s, { type: 'text', text });
      expect(response.reply.kind).toBe('meta');
      const lines = content.templates.replies.smallTalk[group].map((l) =>
        l.replaceAll('{guideName}', content.guide.name),
      );
      expect(lines).toContain(response.reply.text);
      expect(response.facts).toEqual([]);
      expect(response.suggestions).toHaveLength(3);
      expect(ids({ response })).toEqual(ids({ response: s.lastView }));
      expect(state.favour).toBe(0);
      expect(state.changingSea.told).toEqual([]);
    },
  );

  it('"bye" never ends the visit: leaving stays a choice', () => {
    const { state, response } = turn(fresh(), { type: 'text', text: 'goodbye' });
    expect(state.changingSea.status).toBe('active');
    expect(ids({ response })).toContain('leave');
  });

  it('rude costs 3 favour, keeps the choices and turns the band cold (example 08)', () => {
    const s = fresh();
    const { state, response } = turn(s, { type: 'text', text: 'You are useless' });
    expect(response.reply).toMatchObject({ kind: 'rude', factKind: null });
    expect(response.status).toBe('active');
    expect(response.effects).toEqual([]);
    expect(response.progress.favourBand).toBe('cold');
    expect(ids({ response })).toEqual(ids({ response: s.lastView }));
    expect(state.favour).toBe(-3);
    expect(state.flags.flooded).toBe(false);
  });

  it('an apology when not flooded is noNeed and changes nothing, at any favour (D14)', () => {
    for (const favour of [0, -3, 4]) {
      const s = { ...fresh(), favour };
      const { state, response } = turn(s, { type: 'text', text: 'I apologise' });
      expect(response.reply.kind).toBe('noNeed');
      expect(state.favour).toBe(favour);
      expect(state.flags.flooded).toBe(false);
    }
  });

  it('a typed question never moves the visitor', () => {
    const at = choose(fresh(), 'exhibit.mortals').state;
    const { state, response } = turn(at, { type: 'text', text: 'hello' });
    expect(state.currentNodeId).toBe('cs.mortals.1');
    expect(ids({ response })).toEqual(['next', 'hub', 'leave']);
  });
});

const ask = (state: VisitState, text: string) => turn(state, { type: 'text', text });
const INTRO_CHOICES = [
  'exhibit.warming-waters',
  'exhibit.ice-poles',
  'exhibit.storms-floods',
  'exhibit.rising-seas',
  'exhibit.mortals',
  'leave',
];

describe('typed climate questions (§6.3, §6.4)', () => {
  it('answers with the picked event: +1 favour, added to told, stays put (example 03)', () => {
    const { state, response } = ask(fresh(), 'What hurricanes happened in 2020?');
    const fact = content.eventsById.get('CL-2020-058')!;
    expect(response.reply).toMatchObject({ kind: 'answer', factKind: 'history' });
    expect(response.facts).toEqual([fact]);
    expect(response.facts[0]?.sources.length).toBeGreaterThan(0);
    const retold = content.retellings['CL-2020-058']!;
    expect(response.reply.text).toContain(retold.whatHappened);
    expect(response.reply.text).not.toContain(retold.climateLink!); // layer 1 only (D25)
    expect(response.list).toBeNull();
    expect(ids({ response })).toEqual(INTRO_CHOICES);
    expect(state).toMatchObject({ currentNodeId: 'cs.intro', favour: 1, turn: 1 });
    expect(state.changingSea.told).toEqual(['CL-2020-058']);
    expect(state.visited).toEqual(['cs.intro']);
  });

  it('a repeat gives the next untold event, then alreadyTold with no favour (example 05)', () => {
    let s = ask(fresh(), 'What hurricanes happened in 2020?').state;
    const second = ask(s, 'What hurricanes happened in 2020?');
    expect(second.response.facts[0]?.eventId).toBe('CL-2020-015');
    s = ask(second.state, 'What happened with sea level in 2021?').state;
    expect(s.favour).toBe(3);
    const again = ask(s, 'What happened with sea level in 2021?');
    expect(again.response.reply).toMatchObject({ kind: 'alreadyTold', factKind: 'history' });
    expect(again.response.facts[0]?.eventId).toBe('CL-2021-020');
    expect(again.state.favour).toBe(3);
    expect(again.state.changingSea.told).toEqual(s.changingSea.told);
  });

  it('noMatch: in character, 3 suggestions, no favour, nothing told (example 06)', () => {
    for (const text of ['Tell me about volcanoes in 2019', 'Any El Niño news in 2020?']) {
      const { state, response } = ask(fresh(), text);
      expect(response.reply).toMatchObject({ kind: 'noMatch', factKind: null, label: null });
      expect(response.facts).toEqual([]);
      expect(response.list).toBeNull();
      expect(response.suggestions).toHaveLength(3);
      expect(response.reply.text).toContain('2020');
      expect(response.reply.text).toContain('2026');
      expect(state.favour).toBe(0);
      expect(state.changingSea.told).toEqual([]);
    }
  });

  it('uses exhibit context inside an exhibit, but an exact name still wins (example 15)', () => {
    const inside = choose(fresh(), 'exhibit.ice-poles').state;
    const vague = ask(inside, 'What happened in 2020?');
    expect(vague.response.facts[0]?.eventId).toBe('CL-2020-043');
    expect(ids(vague)).toEqual(['next', 'hub', 'leave']);
    const exact = ask(vague.state, 'Tell me about Hurricane Helene');
    expect(exact.response.facts[0]?.eventId).toBe('CL-2024-029');
  });

  it('favour from answers is clamped at +10', () => {
    const { state } = ask({ ...fresh(), favour: 10 }, 'What hurricanes happened in 2020?');
    expect(state.favour).toBe(10);
  });
});

describe('list questions and hear.* choices (§6.5)', () => {
  it('lists 13 storms with 8 hear.* choices before the usual ones; nothing changes (example 14)', () => {
    const { state, response } = ask(fresh(), 'How many storms were there in 2020?');
    expect(response.reply).toMatchObject({ kind: 'list', factKind: null });
    expect(response.facts).toEqual([]);
    expect(response.list?.total).toBe(13);
    expect(response.list?.items).toHaveLength(8);
    expect(response.reply.text).toContain('and 5 more');
    expect(ids({ response })).toEqual([
      ...response.list!.items.map((i) => `hear.${i.eventId.toLowerCase()}`),
      ...INTRO_CHOICES,
    ]);
    expect(state.favour).toBe(0);
    expect(state.changingSea.told).toEqual([]);
    expect(state.currentNodeId).toBe('cs.intro');
  });

  it('hear tells the event (+1), then the hear.* choices go away; hearing it again is alreadyTold', () => {
    const listed = ask(fresh(), 'How many storms were there in 2020?').state;
    const heard = choose(listed, 'hear.cl-2020-008');
    expect(heard.response.reply.kind).toBe('answer');
    expect(heard.response.facts[0]?.eventId).toBe('CL-2020-008');
    expect(heard.response.list).toBeNull();
    expect(ids(heard)).toEqual(INTRO_CHOICES);
    expect(heard.state.favour).toBe(1);
    expect(heard.state.changingSea.told).toEqual(['CL-2020-008']);

    const relisted = ask(heard.state, 'How many storms were there in 2020?');
    expect(relisted.response.list?.total).toBe(13); // told events still count
    const again = choose(relisted.state, 'hear.cl-2020-008');
    expect(again.response.reply.kind).toBe('alreadyTold');
    expect(again.state.favour).toBe(1);
  });

  it('a new list replaces the old hear.* choices; an old one is then refused', () => {
    let s = ask(fresh(), 'How many storms were there in 2020?').state;
    s = ask(s, 'List the floods in 2022').state;
    expect(s.lastView.choices.filter((c) => c.id.startsWith('hear.'))).toHaveLength(8);
    expect(s.lastView.reply.text).not.toMatch(/and \d+ more/);
    expect(takeTurn(content, s, { type: 'choice', choiceId: 'hear.cl-2020-015' })).toEqual({
      ok: false,
      refusal: 'CHOICE_NOT_AVAILABLE',
    });
  });

  it('one match is still a list with one hear.* choice and no favour (example 16)', () => {
    const { state, response } = ask(fresh(), 'How many El Niño events were there in 2023?');
    expect(response.reply.kind).toBe('list');
    expect(response.list).toEqual({
      total: 1,
      items: [{ eventId: 'CL-2023-021', event: 'El Niño returns (2023–24)', year: 2023 }],
    });
    expect(ids({ response })[0]).toBe('hear.cl-2023-021');
    expect(state.favour).toBe(0);
  });

  it('a list with no matches is noMatch, and "how many?" alone is not a list', () => {
    expect(ask(fresh(), 'How many El Niño events were there in 2020?').response).toMatchObject({
      reply: { kind: 'noMatch' },
      list: null,
    });
    expect(ask(fresh(), 'how many?').response.reply.kind).toBe('offTopic');
  });

  it("inside an exhibit, hear.* choices come before that node's choices", () => {
    const inside = choose(fresh(), 'exhibit.ice-poles').state;
    const { response } = ask(inside, 'list what happened in 2020');
    expect(ids({ response }).slice(0, 4)).toEqual([
      'hear.cl-2020-043',
      'hear.cl-2020-042',
      'hear.cl-2020-034',
      'hear.cl-2020-009',
    ]);
    expect(ids({ response }).slice(-3)).toEqual(['next', 'hub', 'leave']);
  });
});

describe('choices stay as they were after typed text (§5, §6.4)', () => {
  it.each([
    ['meta', 'hello'],
    ['meta', 'thanks'],
    ['clarify', '???'],
    ['offTopic', "What's for lunch?"],
    ['rude', 'You are useless'],
    ['noNeed', 'sorry'],
    ['answer', 'What hurricanes happened in 2020?'],
    ['alreadyTold', 'What happened with sea level in 2021?'],
    ['noMatch', 'Tell me about volcanoes in 2019'],
  ])('a %s reply keeps the hear.* choices of an earlier list', (kind, text) => {
    let s = ask(fresh(), 'How many storms were there in 2020?').state;
    if (kind === 'alreadyTold') {
      s = { ...s, changingSea: { ...s.changingSea, told: ['CL-2021-020'] } };
    }
    const listed = ids({ response: s.lastView });
    const { state, response } = ask(s, text);
    expect(response.reply.kind).toBe(kind);
    expect(ids({ response })).toEqual(listed);
    // …and a hear.* choice still works afterwards.
    expect(choose(state, 'hear.cl-2020-041').response.facts[0]?.eventId).toBe('CL-2020-041');
  });
});

describe('mood: the flood and repentance (§8)', () => {
  const { replies } = content.templates;

  /** Two rude messages from a fresh visit: −6, flooded. */
  function flooded(seed = 42): VisitState {
    const once = ask(fresh(seed), 'You are useless').state;
    return ask(once, 'Shut up, you idiot').state;
  }

  it('the second rude message starts the flood (example 08)', () => {
    const once = ask(fresh(), 'You are useless').state;
    const { state, response } = ask(once, 'Shut up, you idiot');
    expect(response.status).toBe('flooded');
    expect(response.reply).toMatchObject({ kind: 'flood', factKind: null });
    expect(ids({ response })).toEqual(['apologise']);
    expect(response.effects).toEqual(['flood']);
    expect(response.progress.favourBand).toBe('stormy');
    expect(response.input).toEqual({ mode: 'both', maxLength: 300 });
    expect(state.favour).toBe(-6);
    expect(state.flags.flooded).toBe(true);
  });

  it('off-topic at −4 starts the flood at −5 (example 07)', () => {
    const { state, response } = ask({ ...fresh(), favour: -4 }, "What's for lunch?");
    expect(response.reply.kind).toBe('flood');
    expect(response.effects).toEqual(['flood']);
    expect(response.suggestions).toEqual([]);
    expect(state.favour).toBe(-5);
    expect(state.flags.flooded).toBe(true);
  });

  it('the turn that starts the flood uses the flood lines; later turns use stillFlooded', () => {
    for (let seed = 0; seed < 20; seed++) {
      const start = flooded(seed);
      expect(start.lastView.reply.kind).toBe('flood');
      expect(replies.flood).toContain(start.lastView.reply.text);
      const later = ask(start, 'Tell me about coral').response;
      expect(later.reply.kind).toBe('flood');
      expect(replies.stillFlooded).toContain(later.reply.text);
      expect(later.effects).toEqual([]);
    }
  });

  it.each([
    'Tell me about coral',
    'You idiot',
    'How many storms were there in 2020?',
    'hello',
    "What's for lunch?",
    '???',
  ])('while flooded, %j gets a flood reply and changes nothing but the turn', (text) => {
    const s = flooded();
    const { state, response } = ask(s, text);
    expect(response.reply.kind).toBe('flood');
    expect(response.status).toBe('flooded');
    expect(response.effects).toEqual([]);
    expect(response.facts).toEqual([]);
    expect(response.list).toBeNull();
    expect(ids({ response })).toEqual(['apologise']);
    expect({ ...state, lastView: undefined }).toEqual({
      ...s,
      lastView: undefined,
      turn: s.turn + 1,
    });
  });

  it('rude beats repent while flooded: "sorry, you idiot" stays flooded', () => {
    const s = flooded();
    const { state, response } = ask(s, 'sorry, you idiot');
    expect(response.reply.kind).toBe('flood');
    expect(response.effects).toEqual([]);
    expect(state.flags.flooded).toBe(true);
    expect(state.favour).toBe(-6);
  });

  it('a typed apology ends the flood: favour −2, calm, the node choices again (example 09)', () => {
    const { state, response } = ask(flooded(), "I'm sorry");
    expect(response.status).toBe('active');
    expect(response.reply).toMatchObject({ kind: 'repent', factKind: null });
    expect(replies.repent).toContain(response.reply.text);
    expect(response.effects).toEqual(['calm']);
    expect(response.progress.favourBand).toBe('cold');
    expect(ids({ response })).toEqual(INTRO_CHOICES);
    expect(state.favour).toBe(-2);
    expect(state.flags.flooded).toBe(false);
  });

  it('the apologise choice works like a typed apology (example 09)', () => {
    const { state, response } = choose(flooded(), 'apologise');
    expect(response.reply.kind).toBe('repent');
    expect(response.effects).toEqual(['calm']);
    expect(ids({ response })).toEqual(INTRO_CHOICES);
    expect(state.favour).toBe(-2);
    expect(state.flags.flooded).toBe(false);
  });

  it('repenting inside an exhibit gives back that entry’s choices', () => {
    const inside = { ...choose(fresh(), 'exhibit.mortals').state, favour: -4 };
    const drowned = ask(inside, "What's for lunch?").state;
    expect(drowned.flags.flooded).toBe(true);
    const { state, response } = choose(drowned, 'apologise');
    expect(state.currentNodeId).toBe('cs.mortals.1');
    expect(ids({ response })).toEqual(['next', 'hub', 'leave']);
  });

  it('hear.* choices from before the flood are dropped after repenting (D23)', () => {
    let s = ask(fresh(), 'How many storms were there in 2020?').state;
    s = ask({ ...s, favour: -4 }, "What's for lunch?").state;
    expect(s.flags.flooded).toBe(true);
    const repented = choose(s, 'apologise');
    expect(ids(repented)).toEqual(INTRO_CHOICES);
    expect(
      takeTurn(content, repented.state, { type: 'choice', choiceId: 'hear.cl-2020-041' }),
    ).toEqual({ ok: false, refusal: 'CHOICE_NOT_AVAILABLE' });
  });

  it('one rude message straight after repenting floods again (−2 − 3 = −5)', () => {
    const repented = ask(flooded(), "I'm sorry").state;
    const { state, response } = ask(repented, 'You are useless');
    expect(response.reply.kind).toBe('flood');
    expect(replies.flood).toContain(response.reply.text);
    expect(response.effects).toEqual(['flood']);
    expect(state.favour).toBe(-5);
    expect(state.flags.flooded).toBe(true);
  });

  it('refuses every choice but apologise while flooded, without changing anything', () => {
    const s = flooded();
    for (const choiceId of ['leave', 'exhibit.mortals', 'hub', 'quiz.start']) {
      expect(takeTurn(content, s, { type: 'choice', choiceId })).toEqual({
        ok: false,
        refusal: 'CHOICE_NOT_AVAILABLE',
      });
    }
  });

  it('apologise is not on screen when not flooded, so it is refused (409)', () => {
    for (const s of [fresh(), { ...fresh(), favour: -4 }]) {
      expect(takeTurn(content, s, { type: 'choice', choiceId: 'apologise' })).toEqual({
        ok: false,
        refusal: 'CHOICE_NOT_AVAILABLE',
      });
    }
  });

  it('restoring a flooded state shows the flood with only apologise', () => {
    const base = fresh();
    const { response } = restoreView(
      content,
      { ...base, favour: -6, flags: { flooded: true } },
      SESSION,
    );
    expect(response.status).toBe('flooded');
    expect(response.reply.kind).toBe('flood');
    expect(replies.stillFlooded).toContain(response.reply.text);
    expect(response.effects).toEqual([]);
    expect(ids({ response })).toEqual(['apologise']);
  });

  it('favour changes that do not reach −5 never flood', () => {
    const { state } = ask({ ...fresh(), favour: -3 }, "What's for lunch?");
    expect(state.favour).toBe(-4);
    expect(state.flags.flooded).toBe(false);
  });
});

describe('purity', () => {
  /**
   * Deep-freezes a value so any write to it throws (test files are ES modules, so strict mode).
   * Maps can't be frozen, so their writing methods are replaced with ones that throw.
   */
  function deepFreeze<T>(value: T, seen = new WeakSet<object>()): T {
    if (value === null || typeof value !== 'object' || seen.has(value)) return value;
    seen.add(value);
    if (value instanceof Map) {
      for (const [k, v] of value) {
        deepFreeze(k, seen);
        deepFreeze(v, seen);
      }
      for (const method of ['set', 'delete', 'clear'] as const) {
        Object.defineProperty(value, method, {
          value: () => {
            throw new TypeError(`Map.${method} on frozen content`);
          },
        });
      }
    }
    for (const key of Reflect.ownKeys(value)) {
      deepFreeze((value as Record<string | symbol, unknown>)[key], seen);
    }
    return Object.freeze(value);
  }

  // Its own copy, so freezing it doesn't affect the other tests.
  const frozenContent = deepFreeze(loadContent());

  const texts = [
    '???',
    'hello',
    'Who are you?',
    "What's for lunch?",
    'You are useless',
    'sorry',
    "I'm sorry",
    'sorry, you idiot',
    'What hurricanes happened in 2020?',
    'Tell me about Hurricane Helene',
    'What happened with sea level in 2021?',
    'Tell me about volcanoes in 2019',
    'Any El Niño news in 2020?',
    'How many storms were there in 2020?',
    'How many El Niño events were there in 2023?',
    'how many?',
  ];
  const offScreen = [
    'next',
    'exhibit.atlantis',
    'quiz.start',
    'quiz.stop',
    'q.warming-waters.3.a',
    'apologise',
    'hear.cl-2020-058',
  ];

  /**
   * States to start from: intro, inside an exhibit, its end, later on, after a list, flooded,
   * mid-quiz and flooded mid-quiz.
   */
  function startingStates(): VisitState[] {
    const go = (s: VisitState, choiceId: string) => {
      const r = takeTurn(frozenContent, s, { type: 'choice', choiceId });
      if (!r.ok) throw new Error(r.refusal);
      return r.state;
    };
    const intro = startVisit(frozenContent, { sessionId: SESSION, seed: 42 }).state;
    const inside = go(intro, 'exhibit.ice-poles');
    const end = go(go(go(intro, 'exhibit.warming-waters'), 'next'), 'next');
    const later = {
      ...end,
      favour: -3,
      changingSea: { ...end.changingSea, told: ['CL-2020-058'] },
    };
    const listed = takeTurn(frozenContent, inside, {
      type: 'text',
      text: 'How many storms were there in 2020?',
    });
    if (!listed.ok) throw new Error(listed.refusal);
    const say = (s: VisitState, text: string) => {
      const r = takeTurn(frozenContent, s, { type: 'text', text });
      if (!r.ok) throw new Error(r.refusal);
      return r.state;
    };
    const flooded = say(say(inside, 'You are useless'), 'Shut up, you idiot');
    const midQuiz = go(go(end, 'quiz.start'), 'q.warming-waters.1.b');
    const floodedMidQuiz = say(say(midQuiz, 'You are useless'), 'Shut up, you idiot');
    return [
      intro,
      inside,
      end,
      restoreView(frozenContent, later, SESSION).state,
      listed.state,
      flooded,
      midQuiz,
      floodedMidQuiz,
    ];
  }

  it('never mutates content or state, and the same input always gives the same output', () => {
    let checked = 0;
    for (const state of startingStates()) {
      deepFreeze(state);
      const snapshot = structuredClone(state);
      const inputs: Parameters<typeof takeTurn>[2][] = [
        ...texts.map((text) => ({ type: 'text' as const, text })),
        ...state.lastView.choices.map((c) => ({ type: 'choice' as const, choiceId: c.id })),
        ...offScreen.map((choiceId) => ({ type: 'choice' as const, choiceId })),
      ];
      for (const input of inputs) {
        const a = takeTurn(frozenContent, state, input);
        const b = takeTurn(frozenContent, state, input);
        expect(b, JSON.stringify(input)).toEqual(a);
        expect(state, JSON.stringify(input)).toEqual(snapshot);
        // A follow-up turn from the result must not mutate it either.
        if (a.ok) {
          deepFreeze(a.state);
          const after = structuredClone(a.state);
          takeTurn(frozenContent, a.state, { type: 'text', text: 'hello' });
          expect(a.state).toEqual(after);
        }
        checked++;
      }
    }
    expect(checked).toBeGreaterThan(60);
  });

  it('refuses without touching a frozen state (unavailable choice, ended visit)', () => {
    const state = deepFreeze(startVisit(frozenContent, { sessionId: SESSION, seed: 1 }).state);
    expect(takeTurn(frozenContent, state, { type: 'choice', choiceId: 'next' })).toEqual({
      ok: false,
      refusal: 'CHOICE_NOT_AVAILABLE',
    });
    const left = takeTurn(frozenContent, state, { type: 'choice', choiceId: 'leave' });
    if (!left.ok) throw new Error(left.refusal);
    const ended = deepFreeze(left.state);
    expect(takeTurn(frozenContent, ended, { type: 'text', text: 'hello' })).toEqual({
      ok: false,
      refusal: 'VISIT_ENDED',
    });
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
