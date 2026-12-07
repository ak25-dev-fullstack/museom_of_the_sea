/**
 * Engine tests for follow-ups and layered answers (spec §5, §6.4, §6.7; D25): "tell me more",
 * "why?", "explain"… refer to the last event told, show one new layer at a time (what happened →
 * human impact → climate link → notes and a related event), never repeat text, never cost favour,
 * and end in `noMatch`. "another one" tells the related event.
 */
import { describe, expect, it } from 'vitest';
import { loadContent } from '../../src/content/loader.js';
import { startVisit, takeTurn, type VisitState } from '../../src/engine/index.js';

const content = loadContent();
const SESSION = '33333333-3333-4333-8333-333333333333';
const event = (id: string) => content.eventsById.get(id)!;

const CAUSE_PHRASES = [
  'caused by climate change',
  'because of climate change',
  'climate change caused',
  'climate change made',
  'driven by climate change',
  'due to climate change',
  'climate change worsened',
];

function fresh(seed = 42): VisitState {
  return startVisit(content, { sessionId: SESSION, seed }).state;
}

function turn(state: VisitState, input: Parameters<typeof takeTurn>[2]) {
  const result = takeTurn(content, state, input);
  if (!result.ok) throw new Error(`turn refused: ${result.refusal} (${JSON.stringify(input)})`);
  return result;
}

const ask = (state: VisitState, text: string) => turn(state, { type: 'text', text });
const choose = (state: VisitState, choiceId: string) => turn(state, { type: 'choice', choiceId });
const ids = (r: { response: { choices: { id: string }[] } }) => r.response.choices.map((c) => c.id);

describe('a typed answer shows only the first layer (§11.1)', () => {
  it('what happened, without the human impact or the climate link', () => {
    const { response } = ask(fresh(), 'What hurricanes happened in 2020?');
    const fact = event('CL-2020-058');
    const retold = content.retellings['CL-2020-058']!;
    expect(response.reply.kind).toBe('answer');
    expect(response.reply.text).toContain(retold.whatHappened);
    expect(response.reply.text).not.toContain(retold.humanImpact!);
    expect(response.reply.text).not.toContain(retold.climateLink!);
    expect(response.facts).toEqual([fact]);
  });

  it('sets the follow-up focus and depth in the state', () => {
    const { state } = ask(fresh(), 'What hurricanes happened in 2020?');
    expect(state.changingSea.focus).toBe('CL-2020-058');
    expect(state.changingSea.depth).toEqual({ 'CL-2020-058': 1 });
  });
});

describe('follow-ups go through the layers (§6.7)', () => {
  it('human impact, then climate link with the related event, then nothing more; never repeated', () => {
    const fact = event('CL-2020-058');
    let r = ask(fresh(), 'What hurricanes happened in 2020?');
    const seen = [r.response.reply.text];

    const retold = content.retellings['CL-2020-058']!;
    r = ask(r.state, 'Tell me more');
    expect(r.response.reply.kind).toBe('followUp');
    expect(r.response.reply.text).toContain(retold.humanImpact!);
    expect(r.response.reply.text).not.toContain(retold.whatHappened);
    expect(r.response.reply.text).not.toContain(retold.climateLink!);
    expect(r.response.facts).toEqual([fact]);
    expect(r.response.reply.factKind).toBe('history');
    seen.push(r.response.reply.text);

    r = ask(r.state, 'Why?');
    expect(r.response.reply.kind).toBe('followUp');
    expect(r.response.reply.text).toContain(retold.climateLink!);
    expect(r.response.reply.text).not.toContain(retold.humanImpact!);
    seen.push(r.response.reply.text);

    expect(ids(r)[0]).toBe('hear.cl-2020-015');
    expect(r.response.reply.text).not.toContain(event('CL-2020-015').event);

    r = ask(r.state, 'explain');
    expect(r.response.reply.kind).toBe('followUp');
    expect(content.templates.replies.nothingMore).toContain(r.response.reply.text);
    expect(ids(r)[0]).toBe('hear.cl-2020-015');
    expect(r.response.facts).toEqual([]);
    seen.push(r.response.reply.text);
    expect(new Set(seen).size).toBe(seen.length);
  });

  it('says an opener only when the topic is new (D30)', () => {
    let r = ask(fresh(), 'What hurricanes happened in 2020?');
    const hurricane = content.retellings['CL-2020-058']!.whatHappened;
    expect(r.response.reply.text).not.toBe(hurricane);
    expect(r.response.reply.text.endsWith(hurricane)).toBe(true);
    r = ask(r.state, 'another one');
    expect(r.response.reply.kind).toBe('answer');
    expect(r.response.reply.text).toBe(content.retellings['CL-2020-015']!.whatHappened);
    r = ask(r.state, 'What happened with sea level in 2021?');
    const fact = r.response.facts[0]!;
    const openers = content.templates.openers[fact.category as never] as string[];
    expect(openers.some((o) => r.response.reply.text.startsWith(o))).toBe(true);
  });

  it('never changes favour or told', () => {
    let r = ask(fresh(), 'What hurricanes happened in 2020?');
    const favour = r.state.favour;
    const told = r.state.changingSea.told;
    for (const text of ['tell me more', 'why', 'explain', 'what happened next?', 'expand']) {
      r = ask(r.state, text);
      expect(r.state.favour).toBe(favour);
      expect(r.state.changingSea.told).toEqual(told);
    }
  });

  it('skips an empty climate link and never claims a cause without one', () => {
    // CL-2022-025 Pakistan floods: human impact and notes, no climate link.
    const fact = event('CL-2022-025');
    expect(fact.climateLink).toBeNull();
    let r = ask(fresh(), 'Tell me about the Pakistan floods');
    expect(r.response.facts[0]?.eventId).toBe('CL-2022-025');
    r = ask(r.state, 'tell me more');
    expect(r.response.reply.text).toContain(fact.humanImpact!);
    r = ask(r.state, 'why?');
    expect(r.response.reply.kind).toBe('followUp');
    expect(r.response.reply.text).toContain(fact.notes!);
    for (const phrase of CAUSE_PHRASES) {
      expect(r.response.reply.text.toLowerCase()).not.toContain(phrase);
    }
    const causeLeads = content.templates.causeLead;
    expect(causeLeads.some((l) => r.response.reply.text.includes(l))).toBe(false);
  });

  it('the related event can be heard, and becomes the new focus', () => {
    let r = ask(fresh(), 'What hurricanes happened in 2020?');
    for (const text of ['more', 'more', 'more']) r = ask(r.state, text);
    r = choose(r.state, 'hear.cl-2020-015');
    expect(r.response.reply.kind).toBe('answer');
    expect(r.state.changingSea.focus).toBe('CL-2020-015');
    r = ask(r.state, 'tell me more');
    expect(r.response.reply.text).toContain(content.retellings['CL-2020-015']!.humanImpact!);
  });

  it('with nothing told yet, a follow-up is noMatch (and costs nothing)', () => {
    const r = ask(fresh(), 'Tell me more');
    expect(r.response.reply.kind).toBe('noMatch');
    expect(r.state.favour).toBe(0);
  });

  it('after an exhibit entry (all three layers shown) it goes straight to layer 4', () => {
    let r = choose(fresh(), 'exhibit.warming-waters');
    const eventId = content.nodesById.get('cs.warming-waters.1')!.eventId!;
    expect(r.state.changingSea.focus).toBe(eventId);
    expect(r.state.changingSea.depth[eventId]).toBe(3);
    r = ask(r.state, 'tell me more');
    const retold = content.retellings[eventId]!;
    if (retold.humanImpact) expect(r.response.reply.text).not.toContain(retold.humanImpact);
    expect(r.response.reply.text).not.toContain(retold.whatHappened);
  });

  it('alreadyTold moves the focus back, but keeps the layers already shown', () => {
    let r = ask(fresh(), 'What hurricanes happened in 2020?');
    r = ask(r.state, 'tell me more'); // layer 2 of CL-2020-058
    const shown = r.response.reply.text;
    r = ask(r.state, 'What happened with sea level in 2021?');
    expect(r.state.changingSea.focus).not.toBe('CL-2020-058');
    r = ask(r.state, 'Tell me about the record-breaking 2020 Atlantic hurricane season');
    expect(r.response.reply.kind).toBe('alreadyTold');
    expect(r.state.changingSea.focus).toBe('CL-2020-058');
    expect(r.state.changingSea.depth['CL-2020-058']).toBe(2);
    r = ask(r.state, 'tell me more');
    expect(r.response.reply.text).not.toBe(shown);
    expect(r.response.reply.text).toContain(content.retellings['CL-2020-058']!.climateLink!);
  });

  it.each([
    'Tell me more',
    'explain',
    'expand',
    'why?',
    'What happened next?',
    'Why did that happen?',
    'go on',
  ])('"%s" is a follow-up', (text) => {
    const r = ask(ask(fresh(), 'What hurricanes happened in 2020?').state, text);
    expect(r.response.reply.kind).toBe('followUp');
  });

  it('"tell me more about hurricanes" is still an ordinary question', () => {
    const r = ask(fresh(), 'Tell me more about hurricanes');
    expect(r.response.reply.kind).toBe('answer');
  });

  it('mid-quiz, a follow-up keeps the question’s options', () => {
    let s = choose(fresh(), 'exhibit.warming-waters').state;
    s = choose(s, 'next').state;
    s = choose(s, 'next').state;
    const q = choose(s, 'quiz.start');
    const r = ask(q.state, 'tell me more');
    expect(r.response.reply.kind).toBe('followUp');
    expect(ids(r).filter((id) => !id.startsWith('hear.'))).toEqual(
      ids(q).filter((id) => !id.startsWith('hear.')),
    );
    expect(r.state.changingSea.quiz).toEqual(q.state.changingSea.quiz);
  });

  it('while flooded, a follow-up gets the flood reply', () => {
    let s = ask(fresh(), 'What hurricanes happened in 2020?').state;
    s = ask(s, 'You are useless').state;
    s = ask(s, 'Shut up, you idiot').state;
    expect(s.flags.flooded).toBe(true);
    expect(ask(s, 'tell me more').response.reply.kind).toBe('flood');
  });
});

describe('"another one" tells the related event (D25)', () => {
  it('is an answer (+1 if new) and moves the focus', () => {
    const before = ask(fresh(), 'What hurricanes happened in 2020?');
    const r = ask(before.state, 'Another one');
    expect(r.response.reply.kind).toBe('answer');
    expect(r.response.facts[0]?.eventId).toBe('CL-2020-015');
    expect(r.state.favour).toBe(before.state.favour + 1);
    expect(r.state.changingSea.focus).toBe('CL-2020-015');
  });

  it('with nothing told yet it is noMatch', () => {
    expect(ask(fresh(), 'another one').response.reply.kind).toBe('noMatch');
  });
});

describe('purity with follow-up state (§12.4)', () => {
  it('the same state and input give the same result, and the input state is never mutated', () => {
    let s = ask(fresh(), 'What hurricanes happened in 2020?').state;
    s = ask(s, 'tell me more').state;
    const frozen = structuredClone(s);
    for (const text of ['why?', 'another one', 'tell me more', 'Why is the sea salty?']) {
      expect(takeTurn(content, s, { type: 'text', text })).toEqual(
        takeTurn(content, s, { type: 'text', text }),
      );
    }
    expect(s).toEqual(frozen);
  });
});
