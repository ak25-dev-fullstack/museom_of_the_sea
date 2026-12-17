import { describe, it, expect } from 'vitest';
import type { ContentEntry } from '../../src/content/schema.js';
import { loadAllContent, loadContent } from '../../src/content/loadContent.js';
import {
  anchorsOf,
  buildIndex,
  hasAnchor,
  idf,
  indexedForm,
  nameBonus,
  nameTermsOf,
  scoreEntry,
  search,
  singularForms,
  NAME_BONUS,
  RELEVANCE_FLOOR,
} from '../../src/engine/bm25.js';

/** Makes a small fake entry. Only the searched fields matter here. */
function makeEntry(
  id: string,
  title: string,
  keywords: string[],
  historicalContext: string,
): ContentEntry {
  return {
    id,
    title,
    topic: 'Test topic',
    mood: 'calm',
    keywords,
    historicalContext,
    poseidonDialogue: 'Test line.',
    semanticConcepts: [],
    citations: ['Test source'],
  };
}

const realIndex = buildIndex(loadContent().entries);

describe('BM25 search', () => {
  it('gives rare words a higher IDF than common words, and stop words 0', () => {
    expect(idf(realIndex, 'titanic')).toBeGreaterThan(1.5);
    expect(idf(realIndex, 'titanic')).toBeGreaterThan(idf(realIndex, 'sea'));
    expect(idf(realIndex, 'the')).toBe(0);
  });

  it('finds the Titanic entry first', () => {
    const results = search(realIndex, 'Tell me about the Titanic');
    expect(results[0]?.entry.id).toBe('rms_titanic_solas_1912');
  });

  it('finds the Thera eruption by a keyword (santorini)', () => {
    const results = search(realIndex, 'what happened at santorini');
    expect(results[0]?.entry.id).toBe('thera_eruption_minoan_tsunami');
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

  it('ranks a title match above a historicalContext-only match (field weights)', () => {
    const index = buildIndex([
      makeEntry('in_context', 'Coral Reefs', ['coral'], 'Reefs near Atlantis are warm.'),
      makeEntry('in_title', 'Atlantis', ['legend'], 'A sunken city.'),
      makeEntry('other', 'Kelp Forest', ['kelp'], 'Tall seaweed.'),
    ]);
    const titleScore = scoreEntry(index, index.entries[1]!, ['atlantis']);
    const contextScore = scoreEntry(index, index.entries[0]!, ['atlantis']);
    expect(titleScore).toBeGreaterThan(contextScore);
    expect(search(index, 'atlantis')[0]?.entry.id).toBe('in_title');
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
    expect(search(realIndex, 'oil spill 1989', 2).length).toBeLessThanOrEqual(2);
  });
});

describe('BM25 name bonus', () => {
  // All three content files, so the gods and creatures are in.
  const allIndex = buildIndex(loadAllContent().entries);

  it('takes name words from the title without the bracketed part', () => {
    expect(nameTermsOf('Poseidon (Neptune)')).toEqual(['poseidon']);
    expect(nameTermsOf('Delphin, the Dolphin of Poseidon')).toEqual([
      'delphin',
      'dolphin',
      'poseidon',
    ]);
  });

  it('gives the full bonus for a whole name and a share for part of one', () => {
    const poseidon = allIndex.entries.find((item) => item.entry.id === 'god_poseidon')!;
    const delphin = allIndex.entries.find((item) => item.entry.id === 'creature_delphin')!;
    expect(nameBonus(poseidon, ['poseidon'])).toBe(NAME_BONUS);
    expect(nameBonus(delphin, ['poseidon'])).toBeCloseTo(NAME_BONUS / 3);
    expect(nameBonus(poseidon, ['titanic'])).toBe(0);
  });

  it('finds Poseidon first when asked about Poseidon', () => {
    expect(search(allIndex, 'Tell me about Poseidon')[0]?.entry.id).toBe('god_poseidon');
    expect(search(allIndex, 'Who is Poseidon?')[0]?.entry.id).toBe('god_poseidon');
  });

  it('still finds other entries by name (Titanic guard)', () => {
    const results = search(allIndex, 'Tell me about the Titanic');
    expect(results[0]?.entry.id).toBe('rms_titanic_solas_1912');
  });

  it('gives no bonus to an off-topic question (cake guard)', () => {
    expect(search(allIndex, 'How do I bake a cake?')).toEqual([]);
  });
});

describe('BM25 plurals', () => {
  const allIndex = buildIndex(loadAllContent().entries);
  const TSUNAMIS = [
    'indian_ocean_tsunami_2004',
    'tohoku_tsunami_2011',
    'lisbon_earthquake_tsunami_1755',
    'thera_eruption_minoan_tsunami',
  ];

  it('lists the singular forms of a plural, most likely first', () => {
    expect(singularForms('tsunamis')).toEqual(['tsunami']);
    expect(singularForms('stories')).toEqual(['story', 'stori', 'storie']);
    expect(singularForms('glass')).toEqual([]);
    expect(singularForms('sea')).toEqual([]);
  });

  it('swaps a plural for the singular the museum uses', () => {
    expect(indexedForm(allIndex, 'tsunamis')).toBe('tsunami');
    expect(indexedForm(allIndex, 'hippocamps')).toBe('hippocamp');
  });

  it('keeps words the museum already has, and unknown words (Charybdis guard)', () => {
    expect(indexedForm(allIndex, 'charybdis')).toBe('charybdis');
    expect(indexedForm(allIndex, 'sirens')).toBe('sirens');
    expect(indexedForm(allIndex, 'cakes')).toBe('cakes');
  });

  it('finds entries asked about in the plural', () => {
    expect(search(allIndex, 'What are hippocamps?')[0]?.entry.id).toBe('creature_hippocampus');
    expect(TSUNAMIS).toContain(search(allIndex, 'Tell me about tsunamis')[0]?.entry.id);
  });

  it('still finds Charybdis and the Titanic by name (guard)', () => {
    expect(search(allIndex, 'Tell me about Charybdis')[0]?.entry.id).toBe('creature_charybdis');
    expect(search(allIndex, 'Tell me about the Titanic')[0]?.entry.id).toBe(
      'rms_titanic_solas_1912',
    );
  });
});

describe('BM25 anchor rule', () => {
  const allIndex = buildIndex(loadAllContent().entries);
  const tsunami = allIndex.entries.find((item) => item.entry.id === 'indian_ocean_tsunami_2004')!;

  it('makes an anchor of each title word and each whole keyword', () => {
    const anchors = anchorsOf(tsunami.entry);
    expect(anchors).toContainEqual(['tsunami']);
    expect(anchors).toContainEqual(['boxing', 'day', 'tsunami']);
    expect(anchors).not.toContainEqual(['day']);
  });

  it('needs every word of a keyword, and more than a broad word', () => {
    expect(hasAnchor(tsunami, ['sumatra'])).toBe(true);
    expect(hasAnchor(tsunami, ['warning', 'system'])).toBe(true);
    expect(hasAnchor(tsunami, ['system'])).toBe(false);
    expect(hasAnchor(tsunami, ['day'])).toBe(false);
    expect(hasAnchor(tsunami, ['ocean'])).toBe(false);
  });

  it.each([
    'What time is it?',
    'What is the hottest day of 2020?',
    'Who won the football world cup?',
    'Tell me about the Odyssey',
    'Why do ocean tides happen?',
    'sea',
  ])('finds nothing for "%s"', (question) => {
    expect(search(allIndex, question)).toEqual([]);
  });

  it('still finds entries by title, keyword and description (guard)', () => {
    expect(search(allIndex, 'Tell me about the Titanic')[0]?.entry.id).toBe(
      'rms_titanic_solas_1912',
    );
    expect(search(allIndex, 'The winged horse')[0]?.entry.id).toBe('creature_pegasus');
    expect(search(allIndex, 'Who is the god of the underworld?')[0]?.entry.id).toBe('god_hades');
    expect(search(allIndex, 'What caused the 2004 tsunami?')[0]?.entry.id).toBe(
      'indian_ocean_tsunami_2004',
    );
  });
});
