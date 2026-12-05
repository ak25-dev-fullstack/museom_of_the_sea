/**
 * Tests for the engine's text normalising and whole-word matching (spec §6.1), and for removing
 * a term (§6.2 steps 0–1).
 */
import { describe, expect, it } from 'vitest';
import { containsTerm, isNormalised, normalise, removeTerm } from '../../src/engine/normalise.js';

describe('normalise (§6.1)', () => {
  it.each([
    // The spec's worked examples.
    ["What's for lunch?", 'what s for lunch'],
    ['Any El Niño news in 2020?', 'any el nino news in 2020'],
    // Accents: NFD, then combining marks dropped.
    ['Petrópolis floods', 'petropolis floods'],
    ['ÉTÉ Crème brûlée', 'ete creme brulee'],
    ['La Niña', 'la nina'],
    // Punctuation and symbols become one space; runs collapse; ends trimmed.
    ['  storms!!!   in   2020??  ', 'storms in 2020'],
    ['sea-level, coasts; & reefs', 'sea level coasts reefs'],
    ['18.3 °C', '18 3 c'],
    ['A-68', 'a 68'],
    ['tab\tand\nnewline', 'tab and newline'],
    // Nothing left.
    ['???', ''],
    ['   ', ''],
    ['🌊🌊', ''],
  ])('%j → %j', (input, expected) => {
    expect(normalise(input)).toBe(expected);
  });

  it('is idempotent', () => {
    for (const text of ['Any El Niño news in 2020?', "What's for lunch?", 'CO₂ – rising']) {
      expect(normalise(normalise(text))).toBe(normalise(text));
    }
  });

  it('isNormalised is true only for non-empty normalised text', () => {
    expect(isNormalised('el nino')).toBe(true);
    expect(isNormalised('El Niño')).toBe(false);
    expect(isNormalised('')).toBe(false);
  });
});

describe('containsTerm: whole word or whole phrase (§6.1)', () => {
  it.each([
    ['hello there', 'hell', false],
    ['hello there', 'hello', true],
    ['shell shock', 'hell', false],
    ['go to hell', 'hell', true],
    ['assess the class', 'ass', false],
    ['sea ice news', 'sea ice', true],
    ['sea icebergs', 'sea ice', false],
    ['the seas', 'sea', false],
    ['storms in 2020', '2020', true],
    ['storms in 20200', '2020', false],
    ['anything', '', false],
  ])('%j contains %j → %s', (text, term, expected) => {
    expect(containsTerm(text, term)).toBe(expected);
  });
});

describe('removeTerm', () => {
  it('removes every whole-word occurrence, including back-to-back ones', () => {
    expect(removeTerm('how many storms', 'how many')).toBe('storms');
    expect(removeTerm('storms storms storms', 'storms')).toBe('');
    expect(removeTerm('list list floods', 'list')).toBe('floods');
  });

  it('leaves parts of other words alone', () => {
    expect(removeTerm('listen to the list', 'list')).toBe('listen to the');
  });

  it('can leave a marker so the words either side do not join up', () => {
    expect(removeTerm('sea tropical storm ice', 'tropical storm', '|')).toBe('sea | ice');
  });

  it('does nothing for an empty term', () => {
    expect(removeTerm('sea ice', '')).toBe('sea ice');
  });
});
