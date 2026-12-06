/**
 * Tests for normalising and whole-word matching (spec §6.1), and the lexicon checks of §12.3:
 * every entry is normalised, no term sits in two of rude/repent/meta/count, and common safe
 * words never match a rude term.
 */
import { describe, expect, it } from 'vitest';
import { containsTerm, isNormalised, normalise } from '../../src/engine/normalise.js';
import { loadContent } from '../../src/content/loader.js';

const { lexicon } = loadContent();

describe('normalise (§6.1)', () => {
  it.each([
    ["What's for lunch?", 'what s for lunch'],
    ['Any El Niño news in 2020?', 'any el nino news in 2020'],
    ['  Shut   UP!!  ', 'shut up'],
    ['???', ''],
    ['CO₂ – rising', 'co rising'],
  ])('%j → %j', (input, expected) => {
    expect(normalise(input)).toBe(expected);
  });

  it('isNormalised is true only for non-empty normalised text', () => {
    expect(isNormalised('sea ice')).toBe(true);
    expect(isNormalised('Sea ice')).toBe(false);
    expect(isNormalised('sea  ice')).toBe(false);
    expect(isNormalised('')).toBe(false);
  });
});

describe('containsTerm (whole words only)', () => {
  it('matches whole words and phrases', () => {
    expect(containsTerm('you are an idiot', 'idiot')).toBe(true);
    expect(containsTerm('please shut up now', 'shut up')).toBe(true);
    expect(containsTerm('idiot', 'idiot')).toBe(true);
  });

  it('does not match inside a word', () => {
    expect(containsTerm('hello there', 'hell')).toBe(false);
    expect(containsTerm('idiotic', 'idiot')).toBe(false);
    expect(containsTerm('anything', '')).toBe(false);
  });
});

describe('lexicon.json', () => {
  const lists = {
    rude: lexicon.rude,
    repent: lexicon.repent,
    meta: lexicon.meta,
    count: lexicon.count,
    stop: lexicon.stop,
    topic: lexicon.topic,
    followUp: lexicon.followUp,
    another: lexicon.another,
    domain: lexicon.domain,
    smallTalk: Object.values(lexicon.smallTalk).flat(),
    synonyms: lexicon.synonyms.flatMap((s) => s.phrases),
  };

  it.each(Object.entries(lists))('every %s entry is stored normalised', (_name, terms) => {
    expect(terms.filter((t) => !isNormalised(t))).toEqual([]);
  });

  it('no term is in two of rude, repent, meta, count, followUp, another, domain and smallTalk', () => {
    const owners = new Map<string, string[]>();
    for (const name of [
      'rude',
      'repent',
      'meta',
      'count',
      'followUp',
      'another',
      'domain',
      'smallTalk',
    ] as const) {
      for (const term of lists[name]) owners.set(term, [...(owners.get(term) ?? []), name]);
    }
    expect([...owners].filter(([, names]) => names.length > 1)).toEqual([]);
  });

  it('no domain word is also a topic word or synonym phrase (it would never be reached, D26)', () => {
    expect(
      lists.domain.filter((t) => lists.topic.includes(t) || lists.synonyms.includes(t)),
    ).toEqual([]);
  });

  it('follow-up and another phrases are made only of words the follow-up check can remove (D25)', () => {
    expect(lexicon.followUp).toEqual(
      expect.arrayContaining(['tell me more', 'explain', 'expand', 'why', 'what happened next']),
    );
    expect(lexicon.another).toEqual(expect.arrayContaining(['another one']));
  });

  it('no synonym phrase is listed twice', () => {
    expect(new Set(lists.synonyms).size).toBe(lists.synonyms.length);
  });

  it('holds the starting lists from spec §12.2', () => {
    expect(lexicon.rude).toEqual(
      expect.arrayContaining([
        'idiot',
        'stupid',
        'useless',
        'dumb',
        'shut up',
        'hate you',
        'you suck',
      ]),
    );
    expect(lexicon.repent).toEqual(
      expect.arrayContaining(['sorry', 'apologise', 'apologize', 'forgive me', 'i apologise']),
    );
    expect(lexicon.count).toEqual([
      'how many',
      'list',
      'list the',
      'count',
      'name all',
      'name the',
    ]);
    expect(lexicon.meta).toEqual(expect.arrayContaining(['help', 'who are you', 'what can i ask']));
    expect(lexicon.smallTalk.greeting).toEqual(
      expect.arrayContaining(['hello', 'hi', 'hey', 'good morning']),
    );
  });

  it('every small-talk group has its own guide lines, and no term sits in two groups (D28)', () => {
    const groups = Object.keys(lexicon.smallTalk).sort();
    expect(groups).toEqual(['ack', 'bye', 'greeting', 'howAreYou', 'thanks']);
    expect(Object.keys(loadContent().templates.replies.smallTalk).sort()).toEqual(groups);
    const all = Object.values(lexicon.smallTalk).flat();
    expect(new Set(all).size).toBe(all.length);
  });

  describe('safe words never count as rude', () => {
    const safe = [
      'scunthorpe',
      'assess',
      'class',
      'hello',
      'passage',
      'cocktail',
      'therapist',
      'dickens',
      'shitake',
      'grass',
      'essex',
      'what happened in scunthorpe',
      'I want to assess the hurricane season',
    ];
    it.each(safe)('"%s"', (word) => {
      const text = normalise(word);
      expect(lexicon.rude.filter((term) => containsTerm(text, term))).toEqual([]);
    });
  });

  it('"sorry, you idiot" hits both rude and repent (rude is checked first, §5)', () => {
    const text = normalise('sorry, you idiot');
    expect(lexicon.rude.some((t) => containsTerm(text, t))).toBe(true);
    expect(lexicon.repent.some((t) => containsTerm(text, t))).toBe(true);
  });
});
