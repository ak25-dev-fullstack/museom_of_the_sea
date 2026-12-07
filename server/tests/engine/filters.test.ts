/**
 * Tests for pulling filters out of a question (spec §6.2): count phrases, synonyms longest first,
 * years, topic words, known words from the name index and exact event names.
 */
import { describe, expect, it } from 'vitest';
import { loadContent } from '../../src/content/loader.js';
import {
  extractFilters,
  isClimateQuestion,
  matchIndex,
  nameTextOf,
  stripCountPhrases,
} from '../../src/engine/filters.js';
import { normalise } from '../../src/engine/normalise.js';

const content = loadContent();
const filters = (text: string, withExact = true) =>
  extractFilters(content, normalise(text), withExact);

const TROPICAL = 'Tropical cyclone (hurricane/typhoon/cyclone)';
const STORM = 'Storm, cold & winter weather';

describe('stripCountPhrases (§6.2 step 0)', () => {
  it.each([
    ['how many storms were there in 2020', true, 'storms were there in 2020'],
    ['list the floods in 2022', true, 'floods in 2022'], // "list the" before "list"
    ['list what happened in 2020', true, 'what happened in 2020'],
    ['name all the hurricanes', true, 'the hurricanes'],
    ['how many', true, ''],
    ['what hurricanes happened in 2020', false, 'what hurricanes happened in 2020'],
    ['listen to the sea', false, 'listen to the sea'], // whole words only
  ])('%j → counted %s, rest %j', (text, counted, rest) => {
    expect(stripCountPhrases(content, text)).toEqual({ counted, rest });
  });
});

describe('extractFilters (§6.2)', () => {
  it('worked example: "What hurricanes happened in 2020?"', () => {
    expect(filters('What hurricanes happened in 2020?')).toEqual({
      years: [2020],
      categories: [TROPICAL],
      phrases: ['hurricanes'],
      topic: [],
      known: [],
      exact: null,
      unknown: [],
    });
  });

  it('"storms" maps to two categories', () => {
    expect(filters('storms').categories.sort()).toEqual([STORM, TROPICAL].sort());
  });

  it('takes synonyms longest first, so "tropical storm" is not also "storm"', () => {
    expect(filters('tropical storm').categories).toEqual([TROPICAL]);
    expect(filters('sea ice in 2024').categories).toEqual(['Sea ice, glaciers & polar']);
    expect(filters('sea ice in 2024').topic).toEqual([]); // "sea" went with "sea ice"
  });

  it('accents are removed before synonyms match ("El Niño" → el nino)', () => {
    expect(filters('Any El Niño news?').categories).toEqual(['El Niño / La Niña']);
  });

  it('"humans doing" maps to the three action categories; "sea" is a topic word', () => {
    const f = filters('What are humans doing about the sea?');
    expect(f.categories.sort()).toEqual([
      'Courts & legal action',
      'Energy transition & finance',
      'Policy, diplomacy & COP summits',
    ]);
    expect(f.topic).toEqual(['sea']);
  });

  it('finds every 4-digit year 1800–2099, once each, including ones outside 2020–2026', () => {
    expect(filters('2020 and 2021 and 2020').years).toEqual([2020, 2021]);
    expect(filters('volcanoes in 2019').years).toEqual([2019]);
    expect(filters('back in 1850 or 2099').years).toEqual([1850, 2099]);
    expect(filters('in 1799, 2100 or 20201').years).toEqual([]);
  });

  it('known words come from the name index; stop and unknown words are ignored', () => {
    expect(filters('anything about Pakistan').known).toEqual(['pakistan']);
    expect(filters('anything about Kentucky').known).toEqual(['kentucky']);
    expect(filters('what about volcanoes').known).toEqual([]);
    expect(filters('tell me about it').known).toEqual([]);
  });

  it('the name index skips short words, stop and topic words, synonyms and digits', () => {
    const { names } = matchIndex(content);
    expect(names.has('pakistan')).toBe(true);
    for (const word of ['sea', 'about', 'ocean', 'floods', 'hurricane', '2020']) {
      expect(names.has(word)).toBe(false);
    }
    expect(nameTextOf(content, 'CL-2022-030')).toContain('kentucky');
    expect(nameTextOf(content, 'CL-9999-999')).toBe('');
  });

  it('finds an exact event name (longest wins), and not for lists', () => {
    expect(filters('Tell me about Hurricane Helene').exact?.eventId).toBe('CL-2024-029');
    expect(filters('Tell me about Super Cyclone Amphan').exact?.eventId).toBe('CL-2020-015');
    expect(filters('Tell me about Hurricane Helene', false).exact).toBeNull();
  });

  it('the cache is per content object and never changes the content', () => {
    const before = JSON.stringify(content.lexicon);
    expect(matchIndex(content)).toBe(matchIndex(content));
    expect(JSON.stringify(content.lexicon)).toBe(before);
  });
});

describe('isClimateQuestion (§6.2 rule)', () => {
  it.each([
    ['in 2020', true], // a year
    ['in 2019', true], // even out of range (noMatch later, not off-topic)
    ['hurricanes', true], // a category
    ['the ocean', true], // a topic word
    ['pakistan', true], // a known word
    ['hurricane helene', true], // an exact name
    ['what s for lunch', false],
    ['hello', false],
    ['tell me about volcanoes', false], // known limit (§16)
  ])('%j → %s', (text, expected) => {
    expect(isClimateQuestion(filters(text))).toBe(expected);
  });
});
