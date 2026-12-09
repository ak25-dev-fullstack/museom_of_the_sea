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
 
/** One entry, prepared for searching. */
export interface IndexedEntry {
  entry: ContentEntry;
  /** Weighted count of each word in this entry. */
  termCounts: Map<string, number>;
  /** Total weighted words in this entry. */
  length: number;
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
    indexed.push({ entry, termCounts, length });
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
 * Searches the index. Returns hits above the relevance floor, best first.
 * Equal scores are sorted by entry id (A to Z) so results never change order.
 *
 * @param limit - The most results to return (default 3).
 */
export function search(index: SearchIndex, query: string, limit = 3): SearchResult[] {
  const queryTerms = [...new Set(tokenise(query))];
  if (queryTerms.length === 0) return [];
 
  const results: SearchResult[] = [];
  for (const item of index.entries) {
    const score = scoreEntry(index, item, queryTerms);
    if (score >= RELEVANCE_FLOOR) {
      results.push({ entry: item.entry, score });
    }
  }
 
  results.sort((a, b) => b.score - a.score || a.entry.id.localeCompare(b.entry.id));
  return results.slice(0, limit);
}

