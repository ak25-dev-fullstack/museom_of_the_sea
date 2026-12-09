import { describe, it, expect } from 'vitest';
import type { ContentEntry } from '../../../src/content/schema.js';
import { loadContent } from '../../../src/content/loadContent.js';
import { buildIndex, idf, scoreEntry, search, RELEVANCE_FLOOR } from '../../src/engine/bm25.js';

/** Makes a small fake entry. Only the searched fields matter here. */
function makeEntry(
  id: string,
  name: string,
  searchTokens: string[],
  summary: string,
): ContentEntry {
  return {
    id,
    name,
    categoryBitmask: 1,
    affinity: 0,
    searchTokens,
    scholarView: { summary, habitat: 'Test sea', citations: ['Test source'] },
    divineView: { favoredTone: 'Calm.', wrathfulTone: 'Angry.' },
  };
}

const realIndex = buildIndex(loadContent().entries);

describe('BM25 search', () => {
  it('gives rare words a higher IDF than common words, and stop words 0', () => {
    expect(idf(realIndex, 'trident')).toBeGreaterThan(1.5);
    expect(idf(realIndex, 'trident')).toBeGreaterThan(idf(realIndex, 'sea'));
    expect(idf(realIndex, 'the')).toBe(0);
  });

  it('finds the Cretan Bull entry first', () => {
    const results = search(realIndex, 'Tell me about the Cretan Bull');
    expect(results[0]?.entry.id).toBe('sacred_bulls_cretan_bull');
  });

  it('finds the Darth Vader isopod by its nickname', () => {
    const results = search(realIndex, 'darth vader isopod');
    expect(results[0]?.entry.id).toBe('species_darth_vader_isopod');
  });

  it('returns nothing for an off-topic question (below the relevance floor)', () => {
    expect(search(realIndex, 'How do I bake a cake?')).toEqual([]);
  });

  it('returns nothing for empty, blank or punctuation-only questions', () => {
    expect(search(realIndex, '')).toEqual([]);
    expect(search(realIndex, '   ')).toEqual([]);
    expect(search(realIndex, '!???')).toEqual([]);
  });

  it('only returns scores at or above the floor, best first, never NaN', () => {
    const results = search(realIndex, 'ocean', 10);
    for (let i = 0; i < results.length; i++) {
      const result = results[i]!;
      expect(Number.isNaN(result.score)).toBe(false);
      expect(result.score).toBeGreaterThanOrEqual(RELEVANCE_FLOOR);
      if (i > 0) expect(results[i - 1]!.score).toBeGreaterThanOrEqual(result.score);
    }
  });

  it('ranks a name match above a summary-only match (field weights)', () => {
    const index = buildIndex([
      makeEntry('in_summary', 'Coral Reefs', ['coral'], 'Reefs near Atlantis are warm.'),
      makeEntry('in_name', 'Atlantis', ['legend'], 'A sunken city.'),
      makeEntry('other', 'Kelp Forest', ['kelp'], 'Tall seaweed.'),
    ]);
    const nameScore = scoreEntry(index, index.entries[1]!, ['atlantis']);
    const summaryScore = scoreEntry(index, index.entries[0]!, ['atlantis']);
    expect(nameScore).toBeGreaterThan(summaryScore);
    expect(search(index, 'atlantis')[0]?.entry.id).toBe('in_name');
  });

  it('breaks equal scores by entry id, A to Z', () => {
    const index = buildIndex([
      makeEntry('b_entry', 'Storm Two', ['storm'], 'Storm.'),
      makeEntry('a_entry', 'Storm One', ['storm'], 'Storm.'),
      makeEntry('c_entry', 'Kelp', ['kelp'], 'Seaweed.'),
      makeEntry('d_entry', 'Sand', ['sand'], 'Beach.'),
    ]);
    const results = search(index, 'storm');
    expect(results[0]!.score).toBe(results[1]!.score);
    expect(results.map((r) => r.entry.id)).toEqual(['a_entry', 'b_entry']);
  });

  it('respects the limit', () => {
    expect(search(realIndex, 'species 2025', 2).length).toBeLessThanOrEqual(2);
  });
});
