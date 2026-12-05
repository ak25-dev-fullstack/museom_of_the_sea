/**
 * @module tests/content/support/referenceMatcher
 *
 * A **test-only** TypeScript port of the reference matcher
 * (`docs/rooms/changing-sea/examples/tools/matcher.py`), driven by the real `lexicon.json` and
 * events. The content checks use it to prove that every question in `templates.suggestions` gets
 * an `answer` or a `list` reply (spec §12.3), before the engine exists.
 *
 * It is NOT the engine. Phase 4 slice 2 builds the real matcher in `server/src/engine/`; when it
 * lands, `suggestions.test.ts` should call the engine instead and this file should be deleted.
 *
 * Rules followed (spec §6.1–6.6): normalise; strip count phrases; synonym phrases longest first;
 * years; topic words; known words from the name index; exact event names; pick and sort.
 */
import { containsTerm, normalise } from '../../../src/content/normalise.js';
import type { ChangingSeaContent } from '../../../src/content/loader.js';
import type { Fact } from '../../../src/content/schemas/fact.js';

/** What the matcher decided. `notClimate` means the text falls through to meta or off-topic. */
export type MatchResult =
  | { kind: 'answer' | 'alreadyTold'; eventId: string }
  | { kind: 'list'; total: number; eventIds: string[] }
  | { kind: 'noMatch' }
  | { kind: 'notClimate' };

/** Options for {@link match}. */
export interface MatchOptions {
  /** Event ids already told this visit. */
  told?: readonly string[];
  /** The exhibit the visitor is inside (exhibit context, §6.6). */
  exhibitId?: string;
}

interface Filters {
  years: number[];
  categories: Set<string>;
  topic: string[];
  known: string[];
}

/** Removes every whole-word occurrence of `term` from normalised text. */
function removeTerm(text: string, term: string, replacement = ' '): string {
  return ` ${text} `.split(` ${term} `).join(` ${replacement} `).replace(/\s+/g, ' ').trim();
}

/** A matcher bound to one set of content. */
export function createReferenceMatcher(content: ChangingSeaContent) {
  const { lexicon, events, exhibits } = content;
  const stop = new Set(lexicon.stop);
  const topic = new Set(lexicon.topic);
  const synonymPhrases = lexicon.synonyms
    .flatMap((s) => s.phrases.map((phrase) => ({ phrase, categories: s.categories })))
    .sort((a, b) => b.phrase.length - a.phrase.length);
  const synonymWords = new Set(synonymPhrases.map((s) => s.phrase));
  const countPhrases = [...lexicon.count].sort((a, b) => b.length - a.length);

  const nameText = new Map(
    events.map((e) => [e.eventId, normalise(`${e.event} ${e.location} ${e.region}`)]),
  );
  const nameIndex = new Set<string>();
  for (const text of nameText.values()) {
    for (const word of text.split(' ')) {
      if (
        word.length >= 4 &&
        !stop.has(word) &&
        !topic.has(word) &&
        !synonymWords.has(word) &&
        !/^\d+$/.test(word)
      ) {
        nameIndex.add(word);
      }
    }
  }

  const filtersOf = (text: string): Filters => {
    let rest = text;
    const categories = new Set<string>();
    for (const { phrase, categories: cats } of synonymPhrases) {
      if (containsTerm(rest, phrase)) {
        cats.forEach((c) => categories.add(c));
        rest = removeTerm(rest, phrase, '|');
      }
    }
    const years = [...text.matchAll(/\b(1[89]\d\d|20\d\d)\b/g)].map((m) => Number(m[1]));
    const words = rest.split(' ').filter((w) => w !== '' && w !== '|');
    return {
      years,
      categories,
      topic: words.filter((w) => topic.has(w)),
      known: words.filter((w) => nameIndex.has(w)),
    };
  };

  const isClimate = (f: Filters): boolean =>
    f.years.length > 0 || f.categories.size > 0 || f.topic.length > 0 || f.known.length > 0;

  const candidates = (f: Filters, exhibitId?: string): Fact[] => {
    const context = new Set<string>(exhibits.find((x) => x.id === exhibitId)?.categories ?? []);
    const found = events.filter(
      (e) =>
        (f.years.length === 0 || f.years.includes(e.year)) &&
        (f.categories.size === 0 || f.categories.has(e.category)) &&
        (f.known.length === 0 || f.known.some((w) => containsTerm(nameText.get(e.eventId)!, w))),
    );
    const key = (e: Fact): (number | string)[] => [
      context.has(e.category) ? 1 : 0,
      e.oceanLink ? 1 : 0,
      e.climateLink ? 1 : 0,
      e.year,
      e.eventId,
    ];
    return found.sort((a, b) => {
      const ka = key(a);
      const kb = key(b);
      for (let i = 0; i < ka.length; i++) {
        if (ka[i]! < kb[i]!) return 1;
        if (ka[i]! > kb[i]!) return -1;
      }
      return 0;
    });
  };

  const outOfRange = (f: Filters): boolean => f.years.some((y) => y < 2020 || y > 2026);

  /**
   * Classifies one typed question the way spec §6 does (list question, climate question or
   * neither) and picks the event or list.
   *
   * @param input - The text as typed.
   * @param options - Told events and exhibit context.
   * @returns The decision.
   */
  return function match(input: string, options: MatchOptions = {}): MatchResult {
    const told = options.told ?? [];
    const text = normalise(input);

    // List questions (§6.5): a count phrase plus a climate question once it is removed.
    let stripped = text;
    let isCount = false;
    for (const phrase of countPhrases) {
      if (containsTerm(stripped, phrase)) {
        isCount = true;
        stripped = removeTerm(stripped, phrase);
      }
    }
    if (isCount) {
      const f = filtersOf(stripped);
      if (!isClimate(f)) return { kind: 'notClimate' };
      if (outOfRange(f)) return { kind: 'noMatch' };
      const found = candidates(f, options.exhibitId);
      if (found.length === 0) return { kind: 'noMatch' };
      return {
        kind: 'list',
        total: found.length,
        eventIds: found.slice(0, 8).map((e) => e.eventId),
      };
    }

    const f = filtersOf(text);
    const exact = events
      .filter((e) => containsTerm(text, normalise(e.event)))
      .sort((a, b) => normalise(b.event).length - normalise(a.event).length)[0];
    if (!isClimate(f) && !exact) return { kind: 'notClimate' };
    if (outOfRange(f)) return { kind: 'noMatch' };
    if (exact) {
      return {
        kind: told.includes(exact.eventId) ? 'alreadyTold' : 'answer',
        eventId: exact.eventId,
      };
    }
    const found = candidates(f, options.exhibitId);
    if (found.length === 0) return { kind: 'noMatch' };
    const untold = found.find((e) => !told.includes(e.eventId));
    return untold
      ? { kind: 'answer', eventId: untold.eventId }
      : { kind: 'alreadyTold', eventId: found[0]!.eventId };
  };
}
