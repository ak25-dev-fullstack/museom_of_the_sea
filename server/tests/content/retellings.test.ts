/**
 * Content checks for the spoken retellings (D29, spec §11): Poseidon retells the 15 curated
 * events in his own short sentences, while `facts[]` keeps the source's exact wording. These
 * tests guard the one promise a retelling must keep: **no number, name, date or place changes,
 * and no new facts**. Numbers are checked mechanically; names and places are checked by hand
 * (see `retellings.json`'s note).
 */
import { describe, expect, it } from 'vitest';
import { loadContent } from '../../src/content/loader.js';
import type { Fact } from '../../src/content/schemas/fact.js';
import { CAVEAT_2026 } from '../../src/engine/view.js';

const content = loadContent();
const { retellings, eventsById, exhibits, nodesById, quiz, templates, nodes } = content;

/** The 15 curated events: one per exhibit entry (§7.2). */
const curated = exhibits.flatMap((x) => x.entries.map((id) => nodesById.get(id)!.eventId!));

/** The fact fields a retelling may retell, one per layer (D25). */
const LAYER_FIELDS = ['whatHappened', 'humanImpact', 'climateLink', 'notes'] as const;

/** Cause phrases the guide's own words may use only with a Climate link (§11, D15). */
const CAUSE_PHRASES = [
  'caused by climate change',
  'because of climate change',
  'climate change caused',
  'climate change made',
  'driven by climate change',
  'due to climate change',
  'climate change worsened',
];

/** Lead-ins that make the guide sound like he is reading a database (D29). */
const CITING_LEAD_INS = [
  'the source says',
  'the record says',
  'record carries',
  'here is what the record',
  'written beside',
  'studied it wrote',
  'read the record',
  'let the record',
];

/** Number words and the digits they stand for. */
const NUMBER_WORDS: Record<string, string> = {
  zero: '0',
  one: '1',
  two: '2',
  three: '3',
  four: '4',
  five: '5',
  six: '6',
  seven: '7',
  eight: '8',
  nine: '9',
  ten: '10',
  eleven: '11',
  twelve: '12',
  thirteen: '13',
  fourteen: '14',
  fifteen: '15',
  sixteen: '16',
  seventeen: '17',
  eighteen: '18',
  nineteen: '19',
  twenty: '20',
  thirty: '30',
  forty: '40',
  fifty: '50',
  hundred: '100',
  dozen: '12',
  twice: '2',
  double: '2',
  triple: '3',
  half: '2',
  quarter: '4',
  third: '3',
};

/** Scale words, allowed only when the data has the word or its abbreviation after a digit. */
const SCALE_WORDS: Record<string, RegExp> = {
  thousand: /thousand|\d\s?k\b/i,
  million: /million|\d\s?m\b/i,
  billion: /billion|\d\s?bn\b/i,
};

/** Every number in a text: digit runs with their decimals and thousands commas. */
function numbersIn(text: string): string[] {
  return [...text.matchAll(/\d+(?:[.,]\d+)*/g)].map((m) => m[0]);
}

/** All of an event's own text: the fields the retelling may draw on. */
function dataOf(fact: Fact): string {
  return [
    fact.event,
    fact.date,
    fact.location,
    fact.region,
    String(fact.year),
    fact.whatHappened,
    fact.humanImpact ?? '',
    fact.climateLink ?? '',
    fact.notes ?? '',
  ].join(' \n ');
}

/** The numbers in the data, as a set (also without thousands commas, e.g. 11309). */
function dataNumbers(fact: Fact): Set<string> {
  const found = numbersIn(dataOf(fact));
  return new Set([...found, ...found.map((n) => n.replace(/,/g, ''))]);
}

/** Every retold text, with where it came from. */
const retold = Object.entries(retellings).flatMap(([eventId, r]) =>
  LAYER_FIELDS.filter((f) => r[f] !== undefined).map((field) => ({
    eventId,
    field,
    text: r[field]!,
  })),
);

describe('retellings cover the curated events (D29)', () => {
  it('has exactly 15 curated events', () => {
    expect(new Set(curated).size).toBe(15);
  });

  it.each(curated)('%s has a retelling for every layer the data has', (eventId) => {
    const fact = eventsById.get(eventId)!;
    const r = retellings[eventId];
    expect(r, `${eventId} has no retelling`).toBeDefined();
    for (const field of LAYER_FIELDS) {
      expect(r![field] !== undefined, `${eventId}.${field}`).toBe(fact[field] !== null);
    }
  });
});

describe('a retelling changes no number and adds none (D29)', () => {
  it.each(retold)('$eventId $field: every digit number is in the event data', (r) => {
    const known = dataNumbers(eventsById.get(r.eventId)!);
    const unknown = numbersIn(r.text).filter(
      (n) => !known.has(n) && !known.has(n.replace(/,/g, '')),
    );
    expect(unknown, r.text).toEqual([]);
  });

  it.each(retold)('$eventId $field: spelled-out numbers are in the event data too', (r) => {
    const fact = eventsById.get(r.eventId)!;
    const data = dataOf(fact).toLowerCase();
    const known = dataNumbers(fact);
    const words = r.text.toLowerCase().match(/[a-z]+/g) ?? [];
    const problems: string[] = [];
    for (const word of words) {
      const digits = NUMBER_WORDS[word];
      if (digits && !known.has(digits) && !new RegExp(`\\b${word}\\b`).test(data)) {
        problems.push(word);
      }
      const scale = SCALE_WORDS[word];
      if (scale && !scale.test(data)) problems.push(word);
    }
    expect(problems, r.text).toEqual([]);
  });

  it('the number check catches a changed or added number', () => {
    const known = dataNumbers(eventsById.get('CL-2020-058')!);
    expect(numbersIn('A record 31 named storms formed.').filter((n) => !known.has(n))).toEqual([
      '31',
    ]);
    expect(known.has('30')).toBe(true);
  });

  it.each(quiz.map((q) => ({ id: q.id, q })))(
    '$id: the entry retelling still teaches the correct answer',
    ({ q }) => {
      const exhibit = exhibits.find((x) => x.id === q.exhibitId)!;
      const eventId = nodesById.get(exhibit.entries[q.entry - 1]!)!.eventId!;
      const r = retellings[eventId]!;
      const spoken = LAYER_FIELDS.slice(0, 3)
        .map((f) => r[f] ?? '')
        .join(' ');
      for (const n of numbersIn(q.options[q.correct])) {
        expect(spoken, `${q.id} needs ${n}`).toContain(n);
      }
    },
  );
});

describe('retellings keep the room rules (§11)', () => {
  it.each(retold)('$eventId $field: no cause claim the data does not make (D15)', (r) => {
    const fact = eventsById.get(r.eventId)!;
    if (fact.climateLink) return;
    const source = dataOf(fact).toLowerCase();
    const added = CAUSE_PHRASES.filter(
      (p) => r.text.toLowerCase().includes(p) && !source.includes(p),
    );
    expect(added).toEqual([]);
  });

  it.each(retold)('$eventId $field: short sentences (25 words at most)', (r) => {
    const long = r.text
      .split(/(?<=[.!?])\s+/)
      .filter((s) => s.split(/\s+/).filter(Boolean).length > 25);
    expect(long).toEqual([]);
  });

  it.each(retold.filter((r) => r.field === 'notes'))(
    '$eventId notes: a 2026 caveat in the data stays in the retelling',
    (r) => {
      const fact = eventsById.get(r.eventId)!;
      if (fact.notes!.includes(CAVEAT_2026)) expect(r.text).toContain(CAVEAT_2026);
    },
  );
});

describe('Poseidon talks, he does not cite (D29)', () => {
  const lines = [
    ...retold.map((r) => ({ where: `retellings ${r.eventId}.${r.field}`, text: r.text })),
    ...JSON.stringify(templates)
      .split('","')
      .map((text) => ({ where: 'templates.json', text })),
    ...nodes.map((n) => ({ where: `nodes ${n.id}`, text: JSON.stringify(n.text) })),
  ];

  it.each(CITING_LEAD_INS)('no line says "%s"', (phrase) => {
    const hits = lines.filter((l) => l.text.toLowerCase().includes(phrase)).map((l) => l.where);
    expect(hits).toEqual([]);
  });
});
