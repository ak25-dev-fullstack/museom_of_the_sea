import { describe, expect, it } from 'vitest';
import { normalise, tokenize, trimPlural } from '../../src/services/text.js';

describe('normalise', () => {
  it('lowercases, removes accents and punctuation', () => {
    expect(normalise('Any El Niño news in 2020?')).toBe('any el nino news in 2020');
  });

  it('returns an empty string for punctuation only', () => {
    expect(normalise('?!…')).toBe('');
  });
});

describe('trimPlural', () => {
  it.each([
    ['corals', 'coral'],
    ['storms', 'storm'],
    ['fisheries', 'fishery'],
    ['polyphemus', 'polyphemus'],
    ['atlantis', 'atlantis'],
    ['glass', 'glass'],
    ['gas', 'gas'],
    ['1990s', '1990s'],
  ])('%s → %s', (word, expected) => {
    expect(trimPlural(word)).toBe(expected);
  });
});

describe('tokenize', () => {
  it('drops filler words and trims plurals', () => {
    expect(tokenize('What about the corals?')).toEqual(['coral']);
  });

  it('keeps topic words such as sea and poseidon', () => {
    expect(tokenize('Poseidon and the sea')).toEqual(['poseidon', 'sea']);
  });

  it('keeps repeats, because BM25 counts them in entries', () => {
    expect(tokenize('coral, coral')).toEqual(['coral', 'coral']);
  });

  it('returns nothing for a message made only of filler words', () => {
    expect(tokenize('how are you')).toEqual([]);
    expect(tokenize('   ')).toEqual([]);
  });
});
