/**
 * @module engine/filters
 *
 * Pulls the filters out of a typed question (spec §6.2): count phrases, synonym phrases (longest
 * first), years, topic words, known words from the name index, and an exact event name. Also
 * decides whether the text is a climate question at all.
 *
 * The lookups (synonyms sorted longest first, the name index, normalised event names) are built
 * once per content object and cached in a `WeakMap`, so the content itself is never changed.
 */
import type { Fact } from '../content/schemas/fact.js';
import { containsTerm, normalise, removeTerm } from './normalise.js';
import type { EngineContent } from './types.js';

/** Filters pulled from a question (§6.2). */
export interface Filters {
  /** Every 4-digit year 1800–2099 in the text, in order, without repeats. */
  years: number[];
  /** Categories from synonym phrases, in the order first found, without repeats. */
  categories: string[];
  /** Topic words (they mark a climate question but filter nothing). */
  topic: string[];
  /** Remaining words found in the name index. */
  known: string[];
  /** An event whose whole normalised name is in the text (longest wins). Not used for lists. */
  exact: Fact | null;
}

/** Lookups built once per content object. */
export interface MatchIndex {
  /** Every synonym phrase with its categories, longest phrase first. */
  synonyms: { phrase: string; categories: string[] }[];
  /** Count phrases, longest first ("list the" before "list"). */
  count: string[];
  stop: ReadonlySet<string>;
  topic: ReadonlySet<string>;
  /** The name index: known words from every event's Event, Location and Region. */
  names: ReadonlySet<string>;
  /** Normalised `Event Location Region` per event id. */
  nameText: ReadonlyMap<string, string>;
  /** Events with their normalised name, longest name first. */
  exactNames: { fact: Fact; name: string }[];
}

const indexes = new WeakMap<EngineContent, MatchIndex>();

/** Matches a 4-digit year from 1800 to 2099 as a whole word (§6.2 step 2). */
const YEAR = /\b(1[89]\d\d|20\d\d)\b/g;

/**
 * The lookups used for matching, built once per content object.
 *
 * The name index (§6.2 step 4) follows the reference matcher (`examples/tools/matcher.py`): words
 * of 4+ letters from any event's Event, Location or Region that are not stop words, topic words,
 * single-word synonym phrases or only digits. (The spec text doesn't list the last two; the
 * reference does, see HANDOVER "Spec questions".)
 *
 * @param content - The room content.
 * @returns The cached lookups.
 */
export function matchIndex(content: EngineContent): MatchIndex {
  const cached = indexes.get(content);
  if (cached) return cached;
  const { lexicon, events } = content;
  const synonyms = lexicon.synonyms
    .flatMap((s) => s.phrases.map((phrase) => ({ phrase, categories: [...s.categories] })))
    .sort((a, b) => b.phrase.length - a.phrase.length);
  const synonymPhrases = new Set(synonyms.map((s) => s.phrase));
  const stop = new Set(lexicon.stop);
  const topic = new Set(lexicon.topic);
  const nameText = new Map(
    events.map((e) => [e.eventId, normalise(`${e.event} ${e.location} ${e.region}`)]),
  );
  const names = new Set<string>();
  for (const text of nameText.values()) {
    for (const word of text.split(' ')) {
      if (
        word.length >= 4 &&
        !stop.has(word) &&
        !topic.has(word) &&
        !synonymPhrases.has(word) &&
        !/^\d+$/.test(word)
      ) {
        names.add(word);
      }
    }
  }
  const index: MatchIndex = {
    synonyms,
    count: [...lexicon.count].sort((a, b) => b.length - a.length),
    stop,
    topic,
    names,
    nameText,
    exactNames: events
      .map((fact) => ({ fact, name: normalise(fact.event) }))
      .sort((a, b) => b.name.length - a.name.length),
  };
  indexes.set(content, index);
  return index;
}

/**
 * Finds and removes count phrases (§6.2 step 0), longest first.
 *
 * @example stripCountPhrases(content, 'how many storms in 2020') → { counted: true, rest: 'storms in 2020' }
 * @param content - The room content.
 * @param text - Normalised text.
 * @returns Whether a count phrase was found, and the text without any.
 */
export function stripCountPhrases(
  content: EngineContent,
  text: string,
): { counted: boolean; rest: string } {
  let rest = text;
  let counted = false;
  for (const phrase of matchIndex(content).count) {
    if (containsTerm(rest, phrase)) {
      counted = true;
      rest = removeTerm(rest, phrase);
    }
  }
  return { counted, rest };
}

/**
 * Pulls the filters out of normalised text (§6.2 steps 1–5).
 *
 * @example extractFilters(content, 'what hurricanes happened in 2020')
 *   → { years: [2020], categories: ['Tropical cyclone (hurricane/typhoon/cyclone)'], … }
 * @param content - The room content.
 * @param text - Normalised text (with any count phrase already removed).
 * @param withExact - Whether to look for an exact event name (not for list questions, §6.5).
 * @returns The filters.
 */
export function extractFilters(content: EngineContent, text: string, withExact = true): Filters {
  const index = matchIndex(content);
  let rest = text;
  const categories: string[] = [];
  for (const { phrase, categories: cats } of index.synonyms) {
    if (containsTerm(rest, phrase)) {
      for (const c of cats) if (!categories.includes(c)) categories.push(c);
      // "|" keeps the words either side from joining into a new phrase once this one is gone.
      rest = removeTerm(rest, phrase, '|');
    }
  }
  const years: number[] = [];
  for (const m of text.matchAll(YEAR)) {
    const year = Number(m[1]);
    if (!years.includes(year)) years.push(year);
  }
  const words = rest.split(' ').filter((w) => w !== '' && w !== '|');
  const exact = withExact
    ? (index.exactNames.find(({ name }) => containsTerm(text, name))?.fact ?? null)
    : null;
  return {
    years,
    categories,
    topic: words.filter((w) => index.topic.has(w)),
    known: words.filter((w) => index.names.has(w)),
    exact,
  };
}

/**
 * Whether filters make a climate question (§6.2 rule): any year, category, topic word, known
 * word or exact name.
 *
 * @param filters - Output of {@link extractFilters}.
 * @returns `true` if the text is a climate question.
 */
export function isClimateQuestion(filters: Filters): boolean {
  return (
    filters.years.length > 0 ||
    filters.categories.length > 0 ||
    filters.topic.length > 0 ||
    filters.known.length > 0 ||
    filters.exact !== null
  );
}

/**
 * The normalised name text (`Event Location Region`) of an event, for known-word filtering.
 *
 * @param content - The room content.
 * @param eventId - An event id.
 * @returns Normalised text, or `''` for an unknown id.
 */
export function nameTextOf(content: EngineContent, eventId: string): string {
  return matchIndex(content).nameText.get(eventId) ?? '';
}
