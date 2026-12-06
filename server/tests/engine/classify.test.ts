/**
 * Tests for classifying typed text (spec §5) and pulling out filters (§6.2).
 */
import { describe, expect, it } from 'vitest';
import { loadContent } from '../../src/content/loader.js';
import { classifyText, extractFilters, matchQuestion } from '../../src/engine/classify.js';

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
    ['hello', 'smallTalk'],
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

describe('follow-ups, domain words and unknown words (§5, §6.2; D25, D26)', () => {
  it.each([
    ['Tell me more', 'followUp'],
    ['why?', 'followUp'],
    ['Why did that happen?', 'followUp'],
    ['explain please', 'followUp'],
    ['What happened next?', 'followUp'],
    ['another one', 'another'],
    ['Something else?', 'another'],
    ['Tell me more about hurricanes', 'climate'],
    ['Are sharks endangered?', 'domain'],
    ['What about overfishing?', 'domain'],
    ['hello, what about whales?', 'domain'], // a sea question wins over a greeting
  ])('%j → %s', (text, expected) => {
    expect(kind(text)).toBe(expected);
  });

  it('collects words it does not recognise', () => {
    expect(extractFilters(content, 'why is the sea salty').unknown).toEqual(['salty']);
    expect(extractFilters(content, 'tell me about the ocean').unknown).toEqual([]);
  });

  it('a topic word with only unrecognised words is noMatch, not the top-ranked event', () => {
    const context = { told: [], exhibitId: null };
    expect(matchQuestion(content, 'Why is the sea salty?', context).kind).toBe('noMatch');
    expect(matchQuestion(content, 'How deep is the ocean?', context).kind).toBe('noMatch');
    expect(matchQuestion(content, 'How many fish live in the sea?', context).kind).toBe('list');
    expect(matchQuestion(content, 'Tell me about the ocean', context).kind).toBe('answer');
  });

  it('a sea or climate question with no keyword match is noMatch, not offTopic', () => {
    const context = { told: [], exhibitId: null };
    expect(matchQuestion(content, 'Are sharks endangered?', context).kind).toBe('noMatch');
  });
});

describe('small talk (§5; D28)', () => {
  it.each([
    ['hello', 'greeting'],
    ['Hi there!', 'greeting'],
    ['Good morning', 'greeting'],
    ["what's up?", 'greeting'],
    ['How are you?', 'howAreYou'],
    ['hi, how are you doing?', 'howAreYou'],
    ['thanks!', 'thanks'],
    ['Thank you so much', 'thanks'],
    ['great, thanks', 'thanks'],
    ['bye', 'bye'],
    ['Goodbye!', 'bye'],
    ['ok', 'ack'],
    ['wow, interesting', 'ack'],
    ['I see', 'ack'],
    ['great', 'ack'], // "great" is in the name index, but small talk is checked first
  ])('%j → smallTalk (%s)', (text, group) => {
    const analysis = classifyText(content, text);
    expect(analysis.kind).toBe('smallTalk');
    expect(analysis.smallTalk).toBe(group);
  });

  it.each([
    ['thanks, tell me more', 'followUp'],
    ['ok, another one', 'another'],
    ['hello, tell me about hurricanes', 'climate'],
    ['hello, what about whales?', 'domain'],
    ['Who are you?', 'meta'],
    ['help', 'meta'],
  ])('%j is not small talk → %s', (text, kind) => {
    expect(classifyText(content, text).kind).toBe(kind);
  });

  it('small-talk words are never unknown words (D26)', () => {
    const context = { told: [], exhibitId: null };
    expect(matchQuestion(content, 'thanks, tell me about the ocean', context).kind).toBe('answer');
  });
});

describe('small talk: names and common extras (D28)', () => {
  it.each([
    [`Good evening, ${content.guide.name}`, 'greeting'],
    [`thanks ${content.guide.name}!`, 'thanks'],
    ['see you later', 'bye'],
    ['lol', 'ack'],
    ['haha', 'ack'],
    ['nice one', 'ack'],
  ])('%j → smallTalk (%s)', (text, group) => {
    expect(classifyText(content, text).smallTalk).toBe(group);
  });

  it(`the guide's name alone is not small talk`, () => {
    expect(classifyText(content, content.guide.name).kind).not.toBe('smallTalk');
  });
});
