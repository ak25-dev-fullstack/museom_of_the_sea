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
  phrases: string[];
  /** Topic words (they mark a climate question but filter nothing). */
  topic: string[];
  /** Remaining words found in the name index. */
  known: string[];
  /** An event whose whole normalised name is in the text (longest wins). Not used for lists. */
  exact: Fact | null;
  /**
   * Words nothing recognises: not a stop, topic, known, follow-up or meta word, a year or part of
   * a synonym phrase (§6.2 step 6). Only used to turn a topic-word-only question into `noMatch`
   * (D26): "why is the sea salty" has `["salty"]`.
   */
  unknown: string[];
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
  /** Follow-up phrases, longest first (§6.7). */
  followUp: string[];
  /** "Another one" phrases, longest first (§6.7). */
  another: string[];
  /** Phrases that are never unknown words (meta, follow-up, another, small talk), longest first. */
  familiar: string[];
  /** Every small-talk phrase with its group, longest first (D28). */
  smallTalk: { phrase: string; group: SmallTalkGroup }[];
  /** The guide's name, normalised: small talk may address the guide ("thanks, <name>"). */
  guideName: string;
}

/** The small-talk groups, in the order that decides which one answers (D28). */
export const SMALL_TALK_GROUPS = ['howAreYou', 'thanks', 'bye', 'greeting', 'ack'] as const;

/** A small-talk group: which kind of line the guide answers with. */
export type SmallTalkGroup = (typeof SMALL_TALK_GROUPS)[number];

const indexes = new WeakMap<EngineContent, MatchIndex>();

/** A copy of `terms`, longest first, so a longer phrase is removed before a shorter one. */
function longestFirst(terms: readonly string[]): string[] {
  return [...terms].sort((a, b) => b.length - a.length);
}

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
    followUp: longestFirst(lexicon.followUp),
    another: longestFirst(lexicon.another),
    familiar: longestFirst([
      ...lexicon.meta,
      ...lexicon.followUp,
      ...lexicon.another,
      ...Object.values(lexicon.smallTalk).flat(),
    ]),
    guideName: normalise(content.guide.name),
    smallTalk: SMALL_TALK_GROUPS.flatMap((group) =>
      lexicon.smallTalk[group].map((phrase) => ({ phrase, group })),
    ).sort((a, b) => b.phrase.length - a.phrase.length),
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
  const phrases: string[] = [];
  for (const { phrase, categories: cats } of index.synonyms) {
    if (containsTerm(rest, phrase)) {
      phrases.push(phrase);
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
  let plain = rest;
  for (const phrase of index.familiar) plain = removeTerm(plain, phrase, '|');
  const unknown = plain
    .split(' ')
    .filter(
      (w) =>
        w !== '' &&
        w !== '|' &&
        !index.stop.has(w) &&
        !index.topic.has(w) &&
        !index.names.has(w) &&
        !years.includes(Number(w)),
    );
  return {
    years,
    categories,
    phrases,
    topic: words.filter((w) => index.topic.has(w)),
    known: words.filter((w) => index.names.has(w)),
    exact,
    unknown,
  };
}

/**
 * Whether filters are only topic words plus words nothing recognises (D26), as in "why is the sea
 * salty?". Such a question is about the sea, but not about anything in the records, so it gets
 * `noMatch` instead of the top-ranked event of all of them.
 *
 * @param filters - Output of {@link extractFilters}.
 * @returns `true` if the question has topic words, unknown words and no other filter.
 */
export function onlyTopicAndUnknown(filters: Filters): boolean {
  return (
    filters.topic.length > 0 &&
    filters.unknown.length > 0 &&
    filters.years.length === 0 &&
    filters.categories.length === 0 &&
    filters.known.length === 0 &&
    filters.exact === null
  );
}

/** Removes every small-talk phrase from normalised text (longest first). */
function withoutSmallTalk(index: MatchIndex, text: string): string {
  let rest = text;
  for (const { phrase } of index.smallTalk) rest = removeTerm(rest, phrase);
  return rest;
}

/** Whether normalised text holds nothing but stop words. */
function onlyStopWords(index: MatchIndex, text: string): boolean {
  return text.split(' ').every((w) => w === '' || index.stop.has(w));
}

/**
 * Whether the text is only one of the given phrases plus stop words and small talk (§6.7, D28):
 * "why did that happen?" and "thanks, tell me more" are follow-ups, "why is the sea salty?" is
 * not ("sea" and "salty" are left).
 *
 * @param index - The cached lookups.
 * @param text - Normalised text.
 * @param phrases - Follow-up or "another" phrases, longest first.
 * @returns `true` if a phrase is found and nothing but stop words and small talk is left once it
 *   is removed.
 */
function onlyPhrase(index: MatchIndex, text: string, phrases: readonly string[]): boolean {
  let rest = text;
  let found = false;
  for (const phrase of phrases) {
    if (containsTerm(rest, phrase)) {
      found = true;
      rest = removeTerm(rest, phrase);
    }
  }
  return found && onlyStopWords(index, withoutSmallTalk(index, rest));
}

/**
 * The small-talk group of typed text (D28): the text must be only small-talk phrases and stop
 * words ("hi, how are you?", "great, thanks"). When phrases from several groups are found, the
 * first group in {@link SMALL_TALK_GROUPS} wins, so "hi, how are you" is answered as
 * `howAreYou`. Anything else ("hello, tell me about hurricanes") returns `null` and goes on to
 * the other checks.
 *
 * @example smallTalkGroup(content, 'great thanks') === 'thanks'
 * @param content - The room content.
 * @param text - Normalised text.
 * @returns The group, or `null` if the text isn't small talk alone.
 */
export function smallTalkGroup(content: EngineContent, text: string): SmallTalkGroup | null {
  const index = matchIndex(content);
  let rest = text;
  const found = new Set<SmallTalkGroup>();
  for (const { phrase, group } of index.smallTalk) {
    if (containsTerm(rest, phrase)) {
      found.add(group);
      rest = removeTerm(rest, phrase);
    }
  }
  // The visitor may address the guide by name: "good evening, <name>".
  rest = removeTerm(rest, index.guideName);
  if (found.size === 0 || !onlyStopWords(index, rest)) return null;
  return SMALL_TALK_GROUPS.find((g) => found.has(g)) ?? null;
}

/**
 * Whether typed text is a follow-up about the last event told (§6.7, D25): a `lexicon.followUp`
 * phrase ("tell me more", "why", "explain"…) and nothing else but stop words.
 *
 * @example isFollowUp(content, 'why did that happen') === true
 * @example isFollowUp(content, 'tell me more about hurricanes') === false
 * @param content - The room content.
 * @param text - Normalised text.
 * @returns `true` for a follow-up.
 */
export function isFollowUp(content: EngineContent, text: string): boolean {
  const index = matchIndex(content);
  return onlyPhrase(index, text, index.followUp);
}

/**
 * Whether typed text asks for another event like the last one told (§6.7, D25): a
 * `lexicon.another` phrase ("another one", "something else"…) and nothing else but stop words.
 *
 * @param content - The room content.
 * @param text - Normalised text.
 * @returns `true` for an "another one" request.
 */
export function isAnother(content: EngineContent, text: string): boolean {
  const index = matchIndex(content);
  return onlyPhrase(index, text, index.another);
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
