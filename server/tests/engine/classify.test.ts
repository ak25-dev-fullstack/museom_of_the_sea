/**
 * Tests for classifying typed text (spec §5) and pulling out filters (§6.2).
 */
import { describe, expect, it } from 'vitest';
import { loadContent } from '../../src/content/loader.js';
import { classifyText, extractFilters } from '../../src/engine/classify.js';

const content = loadContent();
const kind = (text: string) => classifyText(content, text).kind;

describe('classifyText: kinds in the spec order', () => {
  it.each([
    ['???', 'clarify'],
    ['You are useless', 'rude'],
    ['Shut up, you idiot', 'rude'],
    ['sorry, you idiot', 'rude'], // rude is checked before repent (§14)
    ["I'm sorry", 'repent'],
    ['I apologise', 'repent'],
    ['How many storms were there in 2020?', 'list'],
    ['List the floods in 2022', 'list'],
    ['What hurricanes happened in 2020?', 'climate'],
    ['What can you tell me about storms?', 'climate'], // climate wins over meta (§5)
    ['Tell me about Hurricane Helene', 'climate'],
    ['Tell me about volcanoes in 2019', 'climate'], // a year makes it a question (noMatch later)
    ['hello', 'meta'],
    ['Who are you?', 'meta'],
    ['how many?', 'offTopic'], // a count phrase alone is not a list question (§6.5)
    ["What's for lunch?", 'offTopic'],
    ['Tell me about volcanoes', 'offTopic'], // known limit (§16)
    ['a'.repeat(300), 'offTopic'],
  ])('%j → %s', (text, expected) => {
    expect(kind(text)).toBe(expected);
  });

  it('safe words are not rude (whole-word matching)', () => {
    expect(kind('What happened in Scunthorpe?')).not.toBe('rude');
    expect(kind('Assess the class of 2020')).not.toBe('rude');
  });
});

describe('extractFilters', () => {
  it('finds years, synonym categories and topic words', () => {
    const f = extractFilters(content, 'what hurricanes happened in the sea in 2020');
    expect(f.years).toEqual([2020]);
    expect(f.categories).toEqual(['Tropical cyclone (hurricane/typhoon/cyclone)']);
    expect(f.topic).toEqual(['sea']);
  });

  it('removes a longer synonym phrase before a shorter one ("tropical storm" ≠ "storm")', () => {
    expect(extractFilters(content, 'tropical storm news').categories).toEqual([
      'Tropical cyclone (hurricane/typhoon/cyclone)',
    ]);
  });

  it('maps "humans doing" to the three action categories (§6.2)', () => {
    expect(
      extractFilters(content, 'what are humans doing about the sea').categories.sort(),
    ).toEqual([
      'Courts & legal action',
      'Energy transition & finance',
      'Policy, diplomacy & COP summits',
    ]);
  });

  it('finds an exact event name, and known words from the name index', () => {
    expect(extractFilters(content, 'tell me about hurricane helene').exact?.eventId).toBe(
      'CL-2024-029',
    );
    expect(extractFilters(content, 'anything about pakistan').known).toEqual(['pakistan']);
  });
});
