/**
 * @module engine/bm25
 *
 * A small, hand-written BM25 search over the museum entries.
 *
 * BM25 gives each entry a score for a question:
 * - words that appear in few entries (rare words) count more (IDF),
 * - a word appearing more often in an entry counts more, but with
 *   diminishing returns (k1),
 * - long entries are not unfairly favoured (b).
 *
 * Field weights (from the Backend Test Plan): a word in the entry title
 * counts 3 times, a word in keywords counts 2 times, and a word in
 * historicalContext counts once.
 *
 * Name bonus: a word like "poseidon" is in most entries, so BM25 treats it as
 * common and unimportant. To make "Tell me about Poseidon" find Poseidon, an
 * entry gets up to {@link NAME_BONUS} extra points for how much of its name
 * (its title without any bracketed part) is in the question.
 *
 * Plurals: a plural question word the museum only has as a singular is
 * swapped for that singular ("tsunamis" -> "tsunami"), see
 * {@link indexedForm}. The entries themselves are never changed.
 *
 * Anchor rule: an entry is only a match when the question has one of its
 * anchors: a word of its title, or a whole keyword ("boxing day tsunami"
 * needs all three words, so "day" alone is not enough). A word that is only
 * in the long historicalContext never makes a match on its own, and neither
 * does a broad word like "sea" or "god" ({@link BROAD_WORDS}).
 */
import type { ContentEntry } from '../content/schema.js';
import { tokenise } from './tokenise.js';

export const K1 = 1.2;
export const B = 0.75;
export const NAME_WEIGHT = 3;
export const TOKEN_WEIGHT = 2;
export const SUMMARY_WEIGHT = 1;
/** Results scoring below this are treated as "no match" (Backend Test Plan). */
export const RELEVANCE_FLOOR = 0.75;
/** The most extra points an entry can get for its name being in the question. */
export const NAME_BONUS = 2;

/** One entry, prepared for searching. */
export interface IndexedEntry {
  entry: ContentEntry;
  /** Weighted count of each word in this entry. */
  termCounts: Map<string, number>;
  /** Total weighted words in this entry. */
  length: number;
  /** Words in the entry's name: its title without any bracketed part. */
  nameTerms: string[];
  /**
   * What a question must contain for this entry to match: each title word on
   * its own, and each keyword as a whole (all its words).
   */
  anchors: string[][];
}

/** Everything BM25 needs, built once at start-up. */
export interface SearchIndex {
  entries: IndexedEntry[];
  /** How many entries contain each word. */
  docFrequency: Map<string, number>;
  averageLength: number;
}

/** One search hit. */
export interface SearchResult {
  entry: ContentEntry;
  score: number;
}

function addWords(termCounts: Map<string, number>, text: string, weight: number): number {
  let added = 0;
  for (const token of tokenise(text)) {
    termCounts.set(token, (termCounts.get(token) ?? 0) + weight);
    added += weight;
  }
  return added;
}

/**
 * The name words of a title, without any bracketed part.
 * "Poseidon (Neptune)" gives ['poseidon'].
 */
export function nameTermsOf(title: string): string[] {
  return [...new Set(tokenise(title.replace(/\([^)]*\)/g, ' ')))];
}

/**
 * The anchors of an entry: each title word, and each keyword's words.
 * "The Exxon Valdez Oil Spill (1989)" with the keyword "prince william sound"
 * gives ['exxon'], ['valdez'], ['oil'], ['spill'], ['1989'] and
 * ['prince', 'william', 'sound'], among others.
 */
export function anchorsOf(entry: ContentEntry): string[][] {
  const titleWords = tokenise(entry.title).map((term) => [term]);
  const keywords = entry.keywords.map((keyword) => tokenise(keyword)).filter((w) => w.length > 0);
  return [...titleWords, ...keywords];
}

/** Builds the search index for a list of entries. */
export function buildIndex(entries: ContentEntry[]): SearchIndex {
  const indexed: IndexedEntry[] = [];
  const docFrequency = new Map<string, number>();
  let totalLength = 0;

  for (const entry of entries) {
    const termCounts = new Map<string, number>();
    let length = 0;
    length += addWords(termCounts, entry.title, NAME_WEIGHT);
    length += addWords(termCounts, entry.keywords.join(' '), TOKEN_WEIGHT);
    length += addWords(termCounts, entry.historicalContext, SUMMARY_WEIGHT);

    for (const term of termCounts.keys()) {
      docFrequency.set(term, (docFrequency.get(term) ?? 0) + 1);
    }
    indexed.push({
      entry,
      termCounts,
      length,
      nameTerms: nameTermsOf(entry.title),
      anchors: anchorsOf(entry),
    });
    totalLength += length;
  }

  const averageLength = indexed.length > 0 ? totalLength / indexed.length : 0;
  return { entries: indexed, docFrequency, averageLength };
}

/**
 * Inverse document frequency: high for rare words, low for common ones,
 * and 0 for words that are in no entry (including stop words).
 */
export function idf(index: SearchIndex, term: string): number {
  const df = index.docFrequency.get(term) ?? 0;
  if (df === 0) return 0;
  const n = index.entries.length;
  return Math.log(1 + (n - df + 0.5) / (df + 0.5));
}

/**
 * The singular forms a plural question word may have, most likely first:
 * "stories" -> "story", "beaches" -> "beach", "tsunamis" -> "tsunami".
 * Empty for a word that doesn't end in "s".
 */
export function singularForms(term: string): string[] {
  const forms: string[] = [];
  if (term.length > 4 && term.endsWith('ies')) forms.push(`${term.slice(0, -3)}y`);
  if (term.length > 3 && term.endsWith('es')) forms.push(term.slice(0, -2));
  if (term.length > 3 && term.endsWith('s') && !term.endsWith('ss')) forms.push(term.slice(0, -1));
  return forms;
}

/**
 * The form of a question word that the museum uses. A word the index
 * already has is kept, so "Charybdis" and "Thetis" never lose their "s".
 * A plural the museum only has as a singular becomes that singular, and the
 * other way round ("shark" -> "sharks").
 */
export function indexedForm(index: SearchIndex, term: string): string {
  if (index.docFrequency.has(term)) return term;
  if (term.length > 3 && index.docFrequency.has(`${term}s`)) return `${term}s`;
  return singularForms(term).find((form) => index.docFrequency.has(form)) ?? term;
}

/** BM25 score of one entry for a list of query words. */
export function scoreEntry(index: SearchIndex, item: IndexedEntry, queryTerms: string[]): number {
  let score = 0;
  for (const term of queryTerms) {
    const tf = item.termCounts.get(term) ?? 0;
    if (tf === 0) continue;
    const lengthRatio = index.averageLength > 0 ? item.length / index.averageLength : 1;
    const top = tf * (K1 + 1);
    const bottom = tf + K1 * (1 - B + B * lengthRatio);
    score += idf(index, term) * (top / bottom);
  }
  return score;
}

/**
 * Extra points for an entry whose name is in the question: NAME_BONUS times
 * the share of its name words found in the question. "Poseidon" gets 2;
 * "Delphin, the Dolphin of Poseidon" gets 2 x 1/3 for the same question.
 */
export function nameBonus(item: IndexedEntry, queryTerms: string[]): number {
  if (item.nameTerms.length === 0) return 0;
  const asked = new Set(queryTerms);
  const found = item.nameTerms.filter((term) => asked.has(term)).length;
  return NAME_BONUS * (found / item.nameTerms.length);
}

/**
 * Words too broad to make a match on their own: most entries are about the
 * sea, a god or a creature. They still count towards the score.
 */
export const BROAD_WORDS: ReadonlySet<string> = new Set([
  'sea',
  'seas',
  'ocean',
  'oceans',
  'water',
  'god',
  'gods',
  'goddess',
  'greek',
  'myth',
  'myths',
  'creature',
  'creatures',
  'monster',
  'monsters',
]);

/**
 * Everyday words that happen to be in a title or keyword ("The FIRST Horse",
 * "Three-Bodied Giant"). They never make a match on their own.
 */
export const EVERYDAY_WORDS: ReadonlySet<string> = new Set([
  'first', 'old', 'man', 'life', 'one', 'three', 'six', 'fifty', 'order', 'boxing', 'waves', 'large',
  'fine', 'net', 'mast', 'present', 'record', 'turned', 'stone', 'cave',
]); // prettier-ignore

/**
 * True when the question has all the words of one of the entry's anchors.
 * An anchor of only broad words, or a single everyday word, doesn't count.
 * "Old man of the sea" does: it takes all its words.
 */
export function hasAnchor(item: IndexedEntry, queryTerms: string[]): boolean {
  const asked = new Set(queryTerms);
  return item.anchors.some(
    (words) =>
      words.every((word) => asked.has(word)) &&
      words.some((w) => !BROAD_WORDS.has(w)) &&
      !(words.length === 1 && EVERYDAY_WORDS.has(words[0]!)),
  );
}

/**
 * Searches the index. Returns hits above the relevance floor that have an
 * anchor in the question, best first.
 * Equal scores are sorted by entry id (A to Z) so results never change order.
 *
 * @param limit - The most results to return (default 3).
 */
export function search(index: SearchIndex, query: string, limit = 3): SearchResult[] {
  const queryTerms = [...new Set(tokenise(query).map((term) => indexedForm(index, term)))];
  if (queryTerms.length === 0) return [];

  const results: SearchResult[] = [];
  for (const item of index.entries) {
    if (!hasAnchor(item, queryTerms)) continue;
    const score = scoreEntry(index, item, queryTerms) + nameBonus(item, queryTerms);
    if (score >= RELEVANCE_FLOOR) {
      results.push({ entry: item.entry, score });
    }
  }

  results.sort((a, b) => b.score - a.score || a.entry.id.localeCompare(b.entry.id));
  return results.slice(0, limit);
}
