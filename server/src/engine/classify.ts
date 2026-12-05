/**
 * @module engine/classify
 *
 * Classifies typed text into one input kind (spec §5) and pulls out the filters a climate
 * question is matched with (§6.2). Text only; choices are handled in `engine/turn.ts`.
 *
 * Order (§5): rude → repent → list question → climate question → meta → off-topic, with
 * `clarify` for text that is empty after normalising. (Quiz answers and choices are never text.)
 */
import { containsTerm, normalise } from '../content/normalise.js';
import type { Fact } from '../content/schemas/fact.js';
import type { EngineContent } from './types.js';

/** The kind of a typed input. */
export type TextKind = 'clarify' | 'rude' | 'repent' | 'list' | 'climate' | 'meta' | 'offTopic';

/** Filters pulled from a question (§6.2). */
export interface Filters {
  /** Every 4-digit year 1800–2099 in the text. */
  years: number[];
  /** Categories from synonym phrases. */
  categories: string[];
  /** Topic words (mark a climate question; filter nothing). */
  topic: string[];
  /** Remaining words found in the name index. */
  known: string[];
  /** An event whose whole normalised name is in the text (longest wins). Not used for lists. */
  exact: Fact | null;
}

/** What {@link classifyText} found. */
export interface TextAnalysis {
  kind: TextKind;
  /** The normalised text. */
  text: string;
  /** Filters, for `list` (count phrase removed) and `climate` questions. */
  filters: Filters | null;
}

/** Lookups built once per content object. */
interface Index {
  synonyms: { phrase: string; categories: string[] }[];
  count: string[];
  stop: Set<string>;
  topic: Set<string>;
  names: Set<string>;
  /** Normalised `Event Location Region` per event id. */
  nameText: Map<string, string>;
  /** Events with their normalised name, longest first. */
  exactNames: { fact: Fact; name: string }[];
}

const indexes = new WeakMap<EngineContent, Index>();

/**
 * Builds (once per content object) the lookups used for matching. The name index follows the
 * reference matcher (`examples/tools/matcher.py`): words of 4+ letters from any event's Event,
 * Location or Region that are not stop words, topic words, synonym phrases or only digits.
 */
function indexOf(content: EngineContent): Index {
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
  const index: Index = {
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

/** Removes every whole-word occurrence of `term`, putting `replacement` in its place. */
function removeTerm(text: string, term: string, replacement = ' '): string {
  return ` ${text} `.split(` ${term} `).join(` ${replacement} `).replace(/\s+/g, ' ').trim();
}

/**
 * Pulls the filters out of normalised text (§6.2 steps 1–5).
 *
 * @param content - The room content.
 * @param text - Normalised text (with any count phrase already removed).
 * @param withExact - Whether to look for an exact event name (not for list questions).
 * @returns The filters.
 */
export function extractFilters(content: EngineContent, text: string, withExact = true): Filters {
  const index = indexOf(content);
  let rest = text;
  const categories: string[] = [];
  for (const { phrase, categories: cats } of index.synonyms) {
    if (containsTerm(rest, phrase)) {
      for (const c of cats) if (!categories.includes(c)) categories.push(c);
      rest = removeTerm(rest, phrase, '|');
    }
  }
  const years = [...text.matchAll(/\b(1[89]\d\d|20\d\d)\b/g)].map((m) => Number(m[1]));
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
  return indexOf(content).nameText.get(eventId) ?? '';
}

/**
 * Classifies typed text into exactly one kind (§5).
 *
 * @param content - The room content (lexicon and events).
 * @param raw - The text as typed (already validated: 1–300 characters).
 * @returns The kind, the normalised text and, for list and climate questions, the filters.
 */
export function classifyText(content: EngineContent, raw: string): TextAnalysis {
  const { lexicon } = content;
  const text = normalise(raw);
  if (text === '') return { kind: 'clarify', text, filters: null };

  const has = (terms: readonly string[]): boolean => terms.some((t) => containsTerm(text, t));
  if (has(lexicon.rude)) return { kind: 'rude', text, filters: null };
  if (has(lexicon.repent)) return { kind: 'repent', text, filters: null };

  let stripped = text;
  let counted = false;
  for (const phrase of indexOf(content).count) {
    if (containsTerm(stripped, phrase)) {
      counted = true;
      stripped = removeTerm(stripped, phrase);
    }
  }
  if (counted) {
    const filters = extractFilters(content, stripped, false);
    if (isClimateQuestion(filters)) return { kind: 'list', text, filters };
  }

  const filters = extractFilters(content, text);
  if (isClimateQuestion(filters)) return { kind: 'climate', text, filters };
  if (has(lexicon.meta)) return { kind: 'meta', text, filters: null };
  return { kind: 'offTopic', text, filters: null };
}
