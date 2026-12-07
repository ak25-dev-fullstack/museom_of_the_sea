import { describe, expect, it } from 'vitest';
import type { LoreEntry } from '../../src/models/loreSchema.js';
import { loadLore } from '../../src/models/storage.js';
import { buildIndex, MIN_SCORE, search } from '../../src/services/bm25Service.js';

/** A small entry; tests set only the text that matters to them. */
function entry(id: string, text: string, overrides: Partial<LoreEntry> = {}): LoreEntry {
  return {
    id,
    title: id,
    topic: 'Tests',
    kind: 'myth',
    mood: 'calm',
    keywords: [id],
    historicalContext: text,
    poseidonDialogue: 'I speak.',
    followUps: [],
    semanticConcepts: [],
    citations: [{ publisher: 'Homer', title: 'Iliad 1.1' }],
    related: [],
    ...overrides,
  };
}

/**
 * Builds an index from a few test entries plus 20 unrelated ones. MIN_SCORE is set for the real
 * lore (114 entries); in an index of 2 or 3 entries no word can be rare, so nothing would pass.
 */
function indexOf(entries: LoreEntry[]) {
  const background = Array.from({ length: 20 }, (_, i) =>
    entry(`background_${String(i).padStart(2, '0')}`, `Unrelated text number ${i}.`),
  );
  return buildIndex([...entries, ...background]);
}

/** Scores of every hit, by entry id. */
function scores(hits: ReturnType<typeof search>): Record<string, number> {
  return Object.fromEntries(hits.map((hit) => [hit.entry.id, hit.score]));
}

describe('search: scoring', () => {
  it('weights a rare word above a common one', () => {
    // "ocean" is in every entry, "polyphemus" only in the first.
    const index = buildIndex([
      entry('cyclops', 'Polyphemus lived by the ocean.'),
      ...['a', 'b', 'c', 'd', 'e', 'f'].map((id) => entry(`filler_${id}`, `The ocean ${id}.`)),
    ]);

    const rare = scores(search(index, 'polyphemus')).cyclops ?? 0;
    const common = search(index, 'ocean').find((hit) => hit.entry.id === 'cyclops')?.score ?? 0;
    expect(rare).toBeGreaterThan(MIN_SCORE);
    expect(rare).toBeGreaterThan(common * 3);
  });

  it('ranks a short, focused entry above a long, loosely related one', () => {
    const padding = 'waves tides currents harbours ships sailors '.repeat(3);
    const index = indexOf([
      entry('long', `The trident ${padding}`),
      entry('short', 'The trident.'),
      entry('other', 'Nothing here.'),
    ]);

    expect(search(index, 'trident').map((hit) => hit.entry.id)).toEqual(['short', 'long']);
  });

  it('counts keywords and the title above words in passing', () => {
    const index = indexOf([
      entry('in_text', 'Coral grows here.'),
      entry('in_keywords', 'Reefs grow here.', { keywords: ['coral'] }),
      entry('other', 'Nothing here.'),
    ]);

    expect(search(index, 'coral')[0]?.entry.id).toBe('in_keywords');
  });

  it('matches plurals to singulars', () => {
    const index = indexOf([entry('reef', 'A coral reef.'), entry('other', 'Nothing here.')]);
    expect(search(index, 'corals?')[0]?.entry.id).toBe('reef');
  });

  it('counts a question word once, however often it is typed', () => {
    const index = indexOf([entry('reef', 'A coral reef.'), entry('other', 'Nothing here.')]);
    expect(search(index, 'coral coral coral')).toEqual(search(index, 'coral'));
  });
});

describe('search: no match', () => {
  const index = indexOf([entry('reef', 'A coral reef.'), entry('other', 'Nothing here.')]);

  it.each([
    ['an off-topic question', 'how to bake a cake'],
    ['filler words only', 'how are you'],
    ['punctuation only', '?!'],
  ])('returns no hits for %s', (_label, query) => {
    expect(search(index, query)).toEqual([]);
  });

  it('returns no hits on an empty index', () => {
    expect(search(buildIndex([]), 'coral')).toEqual([]);
  });
});

describe('search: ordering', () => {
  it('returns every hit at or above MIN_SCORE, best first', () => {
    const { entries } = loadLore();
    const hits = search(buildIndex(entries), 'marine heatwaves and coral bleaching');

    expect(hits.length).toBeGreaterThan(1);
    for (const hit of hits) expect(hit.score).toBeGreaterThanOrEqual(MIN_SCORE);
    for (let i = 1; i < hits.length; i += 1) {
      expect(hits[i - 1]!.score).toBeGreaterThanOrEqual(hits[i]!.score);
    }
  });

  it('orders equal scores by id, whatever order the entries came in', () => {
    const twins = [entry('b_twin', 'The kraken.'), entry('a_twin', 'The kraken.')];
    const other = entry('other', 'Nothing here.');

    const forward = search(indexOf([...twins, other]), 'kraken');
    const backward = search(indexOf([other, ...twins].reverse()), 'kraken');
    expect(forward.map((hit) => hit.entry.id)).toEqual(['a_twin', 'b_twin']);
    expect(backward).toEqual(forward);
  });
});

describe('search: the real lore', () => {
  const index = buildIndex(loadLore().entries);

  it.each([
    ['Who is Polyphemus?', 'creature_polyphemus'],
    ['Tell me about the Mariana Trench', 'trieste_mariana_trench_1960'],
    ['Medusa', 'creature_medusa'],
    ['plastic in the ocean', 'great_pacific_garbage_patch'],
    ['marine heatwaves', 'record_ocean_heatwaves_2023'],
  ])('"%s" finds %s first', (query, id) => {
    expect(search(index, query)[0]?.entry.id).toBe(id);
  });

  it('finds nothing for "how to bake a cake"', () => {
    expect(search(index, 'how to bake a cake')).toEqual([]);
  });

  it('gives the same ranking every time', () => {
    expect(search(index, 'coral')).toEqual(search(index, 'coral'));
  });
});
