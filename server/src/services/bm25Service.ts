/**
 * @module services/bm25Service
 *
 * BM25 keyword search over the lore entries. Pure functions: no Express, no I/O, no clock and
 * no randomness, so the same index and question always give the same ranking.
 *
 * - {@link buildIndex} runs once at startup and counts the words in every entry.
 * - {@link search} scores every entry against a question and returns all hits above
 *   {@link MIN_SCORE}, best first. The full list lets the conversation layer skip entries the
 *   visitor has already seen.
 *
 * How a score works, in short: each question word adds points to an entry that contains it.
 * Rare words (in few entries) add many points and common ones ("sea", "poseidon") add few; saying
 * a word again adds less each time; and a long entry needs more matches than a short one to
 * score the same.
 */
import type { LoreEntry } from '../models/loreSchema.js';
import { tokenize } from './text.js';

/** How quickly repeats of a word stop adding points. 1.2 is the usual BM25 value. */
export const K1 = 1.2;

/** How much a long entry is held back (0 = not at all, 1 = fully). 0.75 is the usual value. */
export const B = 0.75;

/**
 * The lowest score that counts as an answer. Below it, the question is out of scope. Set from
 * the real lore (114 entries): a word in most entries ("sea", "poseidon") scores under 1.5 on its
 * own, "ocean" (in about a quarter) about 2, and a rare word ("coral", "medusa", "plastic") 4–7.
 * So a question needs at least one word that says what it is about.
 */
export const MIN_SCORE = 1.5;

/**
 * How many times each field's words are counted. Keywords and the title say what an entry is
 * about, so they count more than words that only appear in passing in the text.
 */
export const FIELD_WEIGHTS = {
  keywords: 3,
  title: 2,
  topic: 1,
  semanticConcepts: 1,
  historicalContext: 1,
  poseidonDialogue: 1,
} as const;

interface IndexedEntry {
  entry: LoreEntry;
  /** How many times each word appears, field weights included. */
  termCounts: ReadonlyMap<string, number>;
  /** Total words, field weights included. */
  length: number;
}

/** The counted words of every entry. Build it once with {@link buildIndex}. */
export interface Bm25Index {
  docs: readonly IndexedEntry[];
  /** For each word, how many entries contain it. */
  docFrequency: ReadonlyMap<string, number>;
  averageLength: number;
}

/** One entry that matched a question. */
export interface SearchHit {
  entry: LoreEntry;
  score: number;
}

/** The words of one entry, each field repeated by its weight. */
function entryTokens(entry: LoreEntry): string[] {
  const fields: Record<keyof typeof FIELD_WEIGHTS, string> = {
    keywords: entry.keywords.join(' '),
    title: entry.title,
    topic: entry.topic,
    semanticConcepts: entry.semanticConcepts.join(' '),
    historicalContext: entry.historicalContext,
    poseidonDialogue: entry.poseidonDialogue,
  };
  const tokens: string[] = [];
  for (const [field, weight] of Object.entries(FIELD_WEIGHTS)) {
    const words = tokenize(fields[field as keyof typeof FIELD_WEIGHTS]);
    for (let i = 0; i < weight; i += 1) tokens.push(...words);
  }
  return tokens;
}

/**
 * Counts the words of every entry.
 *
 * @param entries - The checked lore entries, e.g. `loadLore().entries`.
 * @returns The index to pass to {@link search}.
 */
export function buildIndex(entries: readonly LoreEntry[]): Bm25Index {
  const docFrequency = new Map<string, number>();
  const docs = entries.map((entry): IndexedEntry => {
    const tokens = entryTokens(entry);
    const termCounts = new Map<string, number>();
    for (const token of tokens) termCounts.set(token, (termCounts.get(token) ?? 0) + 1);
    for (const term of termCounts.keys()) {
      docFrequency.set(term, (docFrequency.get(term) ?? 0) + 1);
    }
    return { entry, termCounts, length: tokens.length };
  });

  const totalLength = docs.reduce((sum, doc) => sum + doc.length, 0);
  return { docs, docFrequency, averageLength: docs.length > 0 ? totalLength / docs.length : 0 };
}

/**
 * How much a word is worth: high for words in few entries, near 0 for words in almost all.
 * This form never goes below 0, so a common word can't lower a score.
 */
function inverseDocFrequency(index: Bm25Index, term: string): number {
  const n = index.docFrequency.get(term) ?? 0;
  return Math.log(1 + (index.docs.length - n + 0.5) / (n + 0.5));
}

/**
 * Scores every entry against a question.
 *
 * @param index - From {@link buildIndex}.
 * @param query - What the visitor typed.
 * @returns Every entry scoring at least {@link MIN_SCORE}, best first; equal scores are ordered
 *   by id so the order never changes between runs. Empty when nothing matches.
 */
export function search(index: Bm25Index, query: string): SearchHit[] {
  // Each question word counts once: "coral coral coral" asks the same as "coral".
  const terms = [...new Set(tokenize(query))].filter((term) => index.docFrequency.has(term));
  if (terms.length === 0) return [];

  const hits: SearchHit[] = [];
  for (const doc of index.docs) {
    const lengthRatio = doc.length / index.averageLength;
    let score = 0;
    for (const term of terms) {
      const count = doc.termCounts.get(term) ?? 0;
      if (count === 0) continue;
      score +=
        (inverseDocFrequency(index, term) * (count * (K1 + 1))) /
        (count + K1 * (1 - B + B * lengthRatio));
    }
    if (score >= MIN_SCORE) hits.push({ entry: doc.entry, score });
  }

  return hits.sort((a, b) => b.score - a.score || a.entry.id.localeCompare(b.entry.id));
}
