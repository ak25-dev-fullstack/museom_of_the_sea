/**
 * @module engine/tell
 *
 * How the guide speaks an event (spec §11.1, D29): **exact in the fact card, retold in speech**.
 * The reply text is what the guide says; the source's exact wording and links travel separately
 * in `facts[]`.
 *
 * - A curated event with a retelling (`retellings.json`) is spoken in those hand-written,
 *   hand-reviewed sentences, one per layer (D25).
 * - Any other event is spoken through a seeded `layer1` template ("This was {event}, {when}.
 *   {whatHappened}") with its date said as speech, and short spoken lead-ins before the exact
 *   Human impact, Climate link and Notes.
 *
 * Nothing here invents a fact: a retelling is checked against its event's numbers by the content
 * tests, a template only adds the guide's own words around exact source text, and `spokenDate`
 * never changes a digit. Pure: no I/O, wording comes from the turn's seeded picker.
 */
import type { Fact } from '../content/schemas/fact.js';
import type { Layer } from './replies.js';
import type { Picker } from './random.js';
import type { EngineContent } from './types.js';
import { CAVEAT_2026, fill } from './view.js';

/** Month abbreviations used in the Date field, and how they are said. */
const MONTHS: Readonly<Record<string, string>> = {
  Jan: 'January',
  Feb: 'February',
  Mar: 'March',
  Apr: 'April',
  May: 'May',
  Jun: 'June',
  Jul: 'July',
  Aug: 'August',
  Sep: 'September',
  Oct: 'October',
  Nov: 'November',
  Dec: 'December',
};

/**
 * A day of the month said as an ordinal.
 *
 * @example ordinal('22') === '22nd'; ordinal('11') === '11th'
 * @param day - The day, as digits.
 * @returns The digits with `st`, `nd`, `rd` or `th`.
 */
export function ordinal(day: string): string {
  const n = Number(day);
  const teen = n % 100 >= 11 && n % 100 <= 13;
  const suffix = teen ? 'th' : ({ 1: 'st', 2: 'nd', 3: 'rd' } as Record<number, string>)[n % 10];
  return `${day}${suffix ?? 'th'}`;
}

const D = String.raw`(\d{1,2})`;
const M = String.raw`([A-Z][a-z]{2})`;
const Y = String.raw`(\d{4})`;
const TO = String.raw`\s*–\s*`;

/** Date shapes and how each is said; the first match wins. `m` turns an abbreviation into a month. */
const DATE_SHAPES: readonly {
  re: RegExp;
  say: (g: string[], m: (abbr: string) => string) => string;
}[] = [
  {
    re: new RegExp(`^${D} ${M} ${Y}$`),
    say: ([d, mo, y], m) => `on the ${ordinal(d!)} of ${m(mo!)} ${y}`,
  },
  { re: new RegExp(`^${M} ${Y}$`), say: ([mo, y], m) => `in ${m(mo!)} ${y}` },
  { re: new RegExp(`^${Y}$`), say: ([y]) => `in ${y}` },
  {
    re: new RegExp(`^${D}${TO}${D} ${M} ${Y}$`),
    say: ([d1, d2, mo, y], m) =>
      `from the ${ordinal(d1!)} to the ${ordinal(d2!)} of ${m(mo!)} ${y}`,
  },
  {
    re: new RegExp(`^${M}${TO}${M} ${Y}$`),
    say: ([m1, m2, y], m) => `from ${m(m1!)} to ${m(m2!)} ${y}`,
  },
  {
    re: new RegExp(`^${D} ${M}${TO}${D} ${M} ${Y}$`),
    say: ([d1, m1, d2, m2, y], m) =>
      `from the ${ordinal(d1!)} of ${m(m1!)} to the ${ordinal(d2!)} of ${m(m2!)} ${y}`,
  },
  {
    re: new RegExp(`^${D} ${M}${TO}${M} ${Y}$`),
    say: ([d1, m1, m2, y], m) => `from the ${ordinal(d1!)} of ${m(m1!)} to ${m(m2!)} ${y}`,
  },
  {
    re: new RegExp(`^${M} ${Y}${TO}${M} ${Y}$`),
    say: ([m1, y1, m2, y2], m) => `from ${m(m1!)} ${y1} to ${m(m2!)} ${y2}`,
  },
  {
    re: new RegExp(`^${D} ${M} ${Y}${TO}${D} ${M} ${Y}$`),
    say: ([d1, m1, y1, d2, m2, y2], m) =>
      `from the ${ordinal(d1!)} of ${m(m1!)} ${y1} to the ${ordinal(d2!)} of ${m(m2!)} ${y2}`,
  },
];

/**
 * An event's Date said as speech, ready to follow the event's name: "on the 22nd of August
 * 2026", "in August 2023", "from the 16th to the 21st of May 2020". Every digit is kept as it is.
 * A date in any other shape (a bracketed note, "Season ended …") is kept word for word, in
 * brackets.
 *
 * @param date - The event's Date field.
 * @returns The spoken date.
 */
export function spokenDate(date: string): string {
  for (const { re, say } of DATE_SHAPES) {
    const match = re.exec(date.trim());
    if (!match) continue;
    const groups = match.slice(1);
    // A capitalised word that isn't a month (e.g. "Q1") falls through to the next shape.
    const months = groups.filter((g) => /^[A-Z][a-z]{2}$/.test(g));
    if (months.some((g) => !(g in MONTHS))) continue;
    return say(groups, (abbr) => MONTHS[abbr]!);
  }
  return `(${date})`;
}

const CITATION = /Wikipedia entr(?:y|ies) cites? [^.]*\.|Primary source:.*$/g;

export function spokenNotes(fact: Fact): string | null {
  if (fact.notes === null) return null;
  const rest = fact.notes
    .replace(CAVEAT_2026, '')
    .replace(CITATION, '')
    .replace(/\s+/g, ' ')
    .trim();
  return rest === '' ? null : rest;
}

/** The fact field each layer speaks (D25). */
const LAYER_FIELD = {
  1: 'whatHappened',
  2: 'humanImpact',
  3: 'climateLink',
  4: 'notes',
} as const satisfies Record<Layer, keyof Fact>;

/**
 * What the guide says for one layer of an event (D25, D29), without an opener.
 *
 * - With a retelling: its sentence for that layer.
 * - Otherwise: layer 1 is a seeded `layer1` line around the exact What happened, with the name
 *   and the spoken date; layers 2–4 are a spoken lead-in and the exact field.
 * - Layer 1 of a 2026 event ends with "2026 figures may be revised." (§11), once.
 * - The Climate link lead-in is only ever used when the Climate link is filled (D15).
 *
 * @param content - The room content.
 * @param fact - The event.
 * @param layer - The layer (1 what happened, 2 human impact, 3 climate link, 4 notes).
 * @param picker - The turn's seeded picker.
 * @returns The spoken text, or `null` when the event has nothing for that layer.
 */
export function spokenLayer(
  content: EngineContent,
  fact: Fact,
  layer: Layer,
  picker: Picker,
): string | null {
  const field = LAYER_FIELD[layer];
  const source = layer === 4 ? spokenNotes(fact) : fact[field];
  if (source === null) return null;
  const retold = content.retellings[fact.eventId]?.[field];
  const { templates } = content;
  let text: string;
  if (retold !== undefined) {
    text = retold;
  } else if (layer === 1) {
    const when = spokenDate(fact.date);
    let line = picker.pick(templates.layer1);
    // A date kept in brackets reads "Name (date)", not "Name, (date)".
    if (when.startsWith('(')) line = line.replace(', {when}', ' {when}');
    text = fill(line, { event: fact.event, when, whatHappened: source });
  } else {
    const lead = { 2: templates.impactLead, 3: templates.causeLead, 4: templates.notesLead }[layer];
    text = `${picker.pick(lead)} ${source}`;
  }
  if (layer === 1 && fact.year === 2026 && !text.includes(CAVEAT_2026)) {
    text += ` ${CAVEAT_2026}`;
  }
  return text;
}

/**
 * The first layer of an event, after an opener (§11.1, D25): what a typed answer, a `hear.*`
 * choice and `alreadyTold` say. Human impact and the climate link come with follow-ups.
 *
 * @param content - The room content.
 * @param fact - The event.
 * @param opener - The guide's line before the event, or `null` for none.
 * @param picker - The turn's seeded picker.
 * @returns The reply text.
 */
export function firstLayerText(
  content: EngineContent,
  fact: Fact,
  opener: string | null,
  picker: Picker,
): string {
  const layer = spokenLayer(content, fact, 1, picker);
  return opener === null ? (layer ?? '') : `${opener} ${layer}`;
}

/**
 * The text of a reply that tells an event in full (§11.1): the opener, then layers 1–3 as far as
 * the event has them. Used by exhibit entries and a wrong quiz answer (D25).
 *
 * @param content - The room content.
 * @param fact - The event.
 * @param opener - The guide's line before the event (an entry's node text or a quiz line).
 * @param picker - The turn's seeded picker.
 * @returns The reply text.
 */
export function factText(
  content: EngineContent,
  fact: Fact,
  opener: string,
  picker: Picker,
): string {
  const layers = ([1, 2, 3] as const)
    .map((layer) => spokenLayer(content, fact, layer, picker))
    .filter((text): text is string => text !== null);
  return [opener, ...layers].join(' ');
}
