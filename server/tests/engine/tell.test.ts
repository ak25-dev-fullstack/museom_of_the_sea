/**
 * Engine tests for how Poseidon speaks an event (D29, spec §11.1): curated events use the
 * hand-written retellings, the others a spoken template around the exact What happened, dates are
 * said as speech, and `facts[]` always keeps the source's exact wording and sources.
 */
import { describe, expect, it } from 'vitest';
import { loadContent } from '../../src/content/loader.js';
import { startVisit, takeTurn, type VisitState } from '../../src/engine/index.js';
import { createPicker } from '../../src/engine/random.js';
import { spokenDate, spokenLayer } from '../../src/engine/tell.js';
import { CAVEAT_2026 } from '../../src/engine/view.js';

const content = loadContent();
const SESSION = '44444444-4444-4444-8444-444444444444';
const event = (id: string) => content.eventsById.get(id)!;
const retelling = (id: string) => content.retellings[id]!;

function fresh(seed = 42): VisitState {
  return startVisit(content, { sessionId: SESSION, seed }).state;
}

function turn(state: VisitState, input: Parameters<typeof takeTurn>[2]) {
  const result = takeTurn(content, state, input);
  if (!result.ok) throw new Error(`turn refused: ${result.refusal}`);
  return result;
}
const ask = (state: VisitState, text: string) => turn(state, { type: 'text', text });
const choose = (state: VisitState, choiceId: string) => turn(state, { type: 'choice', choiceId });

/** Every number in a text. */
const numbersIn = (text: string) => [...text.matchAll(/\d+(?:[.,]\d+)*/g)].map((m) => m[0]);

describe('spokenDate says a date as speech', () => {
  it.each([
    ['22 Aug 2026', 'on the 22nd of August 2026'],
    ['1 Jul 2021', 'on the 1st of July 2021'],
    ['3 Mar 2023', 'on the 3rd of March 2023'],
    ['11 Nov 2022', 'on the 11th of November 2022'],
    ['Aug 2023', 'in August 2023'],
    ['16 – 21 May 2020', 'from the 16th to the 21st of May 2020'],
    ['Nov – Dec 2024', 'from November to December 2024'],
    ['30 Nov – 13 Dec 2023', 'from the 30th of November to the 13th of December 2023'],
    ['Dec 2021 – Jan 2022', 'from December 2021 to January 2022'],
    ['14 Jun – Oct 2022', 'from the 14th of June to October 2022'],
    ['2021', 'in 2021'],
  ])('%s → %s', (date, spoken) => {
    expect(spokenDate(date)).toBe(spoken);
  });

  it('keeps an unusual date as it is, in brackets', () => {
    expect(spokenDate('Season ended 30 Nov 2020')).toBe('(Season ended 30 Nov 2020)');
    expect(spokenDate('6 Feb 2020 (verified 1 Jul 2021)')).toBe(
      '(6 Feb 2020 (verified 1 Jul 2021))',
    );
  });

  it('never changes, drops or adds a digit, for all 366 dates', () => {
    for (const fact of content.events) {
      expect(numbersIn(spokenDate(fact.date)), fact.date).toEqual(numbersIn(fact.date));
    }
  });
});

describe('spokenLayer: curated events are retold (D29)', () => {
  const picker = () => createPicker(1, 1);

  it('layer 1 is the retelling, not the raw What happened', () => {
    const fact = event('CL-2020-058');
    const text = spokenLayer(content, fact, 1, picker());
    expect(text).toBe(retelling('CL-2020-058').whatHappened);
    expect(text).not.toContain(fact.whatHappened);
  });

  it('layers 2–4 are the retold Human impact, Climate link and Notes', () => {
    expect(spokenLayer(content, event('CL-2020-058'), 2, picker())).toBe(
      retelling('CL-2020-058').humanImpact,
    );
    expect(spokenLayer(content, event('CL-2020-058'), 3, picker())).toBe(
      retelling('CL-2020-058').climateLink,
    );
    expect(spokenLayer(content, event('CL-2025-001'), 4, picker())).toBe(
      retelling('CL-2025-001').notes,
    );
  });

  it('a layer the event does not have is null', () => {
    expect(spokenLayer(content, event('CL-2024-029'), 3, picker())).toBeNull();
    expect(spokenLayer(content, event('CL-2023-027'), 4, picker())).toBeNull();
  });

  it('a 2026 event gets the caveat once, after layer 1', () => {
    const text = spokenLayer(content, event('CL-2026-044'), 1, picker())!;
    expect(text.split(CAVEAT_2026)).toHaveLength(2);
    expect(text.endsWith(CAVEAT_2026)).toBe(true);
  });
});

describe('spokenLayer: other events use spoken templates', () => {
  // CL-2022-025 Pakistan floods: not curated; human impact and notes, no climate link.
  const fact = event('CL-2022-025');

  it('is not curated', () => {
    expect(content.retellings['CL-2022-025']).toBeUndefined();
  });

  it('layer 1 holds the exact What happened, the name and the spoken date', () => {
    for (let seed = 0; seed < 12; seed++) {
      const text = spokenLayer(content, fact, 1, createPicker(seed, 1))!;
      expect(text).toContain(fact.whatHappened);
      expect(text).toContain(fact.event);
      expect(text).toContain(spokenDate(fact.date));
      expect(text).not.toContain(`(${fact.date}):`);
    }
  });

  it('the layer 1 templates vary', () => {
    const texts = new Set(
      Array.from({ length: 30 }, (_, seed) => spokenLayer(content, fact, 1, createPicker(seed, 1))),
    );
    expect(texts.size).toBeGreaterThan(1);
  });

  it('layers 2 and 4 hold the exact Human impact and Notes after a spoken lead', () => {
    expect(spokenLayer(content, fact, 2, createPicker(3, 1))).toContain(fact.humanImpact!);
    expect(spokenLayer(content, fact, 4, createPicker(3, 1))).toContain(fact.notes!);
  });
});

describe('in a visit: speech is retold, the fact card stays exact', () => {
  it('a typed answer about a curated event speaks the retelling; facts[] is exact', () => {
    const { response } = ask(fresh(), 'What hurricanes happened in 2020?');
    const fact = event('CL-2020-058');
    expect(response.reply.kind).toBe('answer');
    expect(response.reply.text).toContain(retelling('CL-2020-058').whatHappened);
    expect(response.reply.text).not.toContain(fact.whatHappened);
    expect(response.facts).toEqual([fact]);
    expect(response.facts[0]!.sources.length).toBeGreaterThan(0);
  });

  it('follow-ups speak the retold layers 2 and 3', () => {
    let r = ask(fresh(), 'What hurricanes happened in 2020?');
    r = ask(r.state, 'tell me more');
    expect(r.response.reply.text).toBe(retelling('CL-2020-058').humanImpact);
    r = ask(r.state, 'why?');
    expect(r.response.reply.text).toBe(retelling('CL-2020-058').climateLink);
    expect(r.response.facts).toEqual([event('CL-2020-058')]);
  });

  it('an exhibit entry speaks the retold layers 1–3 after the entry line', () => {
    const r = choose(choose(fresh(), 'exhibit.storms-floods').state, 'next');
    const told = retelling('CL-2020-015');
    const text = r.response.reply.text;
    expect(text).toContain(told.whatHappened);
    expect(text).toContain(told.humanImpact!);
    expect(text).toContain(told.climateLink!);
    expect(text.indexOf(told.whatHappened)).toBeLessThan(text.indexOf(told.humanImpact!));
    expect(r.response.facts).toEqual([event('CL-2020-015')]);
  });

  it('no reply in a visit uses a citing lead-in', () => {
    let r = ask(fresh(7), 'Tell me about the Pakistan floods');
    const texts = [r.response.reply.text];
    for (const text of ['tell me more', 'why', 'more']) {
      r = ask(r.state, text);
      texts.push(r.response.reply.text);
    }
    for (const text of texts) {
      expect(text.toLowerCase()).not.toMatch(/the (source|record) says|record carries/);
    }
  });
});
