/**
 * Tests for picking events (spec §6.3), lists (§6.5) and exhibit context (§6.6), against the
 * spec's worked examples, plus edge cases: years outside 2020–2026, empty results, everything
 * told, and an exact name inside an exhibit.
 */
import { describe, expect, it } from 'vitest';
import { loadContent } from '../../src/content/loader.js';
import { extractFilters } from '../../src/engine/filters.js';
import { normalise } from '../../src/engine/normalise.js';
import {
  candidates,
  exhibitContext,
  LIST_LIMIT,
  listEvents,
  pickEvent,
  yearOutOfRange,
} from '../../src/engine/pick.js';

const content = loadContent();
const f = (text: string, withExact = true) => extractFilters(content, normalise(text), withExact);
const idsOf = (facts: { eventId: string }[]) => facts.map((e) => e.eventId);
const pick = (text: string, told: string[] = [], exhibitId: string | null = null) => {
  const p = pickEvent(content, f(text), { told, exhibitId });
  return p.kind === 'noMatch' ? p : { kind: p.kind, eventId: p.fact.eventId };
};

describe('exhibitContext (§6.6)', () => {
  it.each([
    ['cs.intro', null],
    ['cs.hub', null],
    ['cs.ice-poles.1', 'ice-poles'],
    ['cs.ice-poles.3', 'ice-poles'],
    ['cs.mortals.2', 'mortals'],
    ['cs.nowhere.1', null],
  ])('%s → %s', (node, exhibit) => {
    expect(exhibitContext(content, node)).toBe(exhibit);
  });
});

describe('yearOutOfRange (§6.3 step 1)', () => {
  it.each([
    ['in 2020', false],
    ['in 2026', false],
    ['in 2019', true],
    ['in 2027', true],
    ['in 1850', true],
    ['2020 to 2030', true], // any year outside → noMatch
    ['no year', false],
  ])('%j → %s', (text, expected) => {
    expect(yearOutOfRange(f(text))).toBe(expected);
  });
});

describe('candidates: filters and sort order (§6.3 steps 3 and 5)', () => {
  it('hurricanes in 2020: 10 candidates, CL-2020-058 then CL-2020-015 first', () => {
    const found = candidates(content, f('What hurricanes happened in 2020?'), null);
    expect(found).toHaveLength(10);
    expect(idsOf(found.slice(0, 2))).toEqual(['CL-2020-058', 'CL-2020-015']);
    expect(found.every((e) => e.year === 2020 && e.category.startsWith('Tropical'))).toBe(true);
  });

  it('sorts by Ocean link, Climate link, Year, then ID, all descending', () => {
    const found = candidates(content, f('What happened?'), null);
    expect(found).toHaveLength(content.events.length);
    const key = (e: (typeof found)[number]) =>
      `${e.oceanLink ? 1 : 0}|${e.climateLink ? 1 : 0}|${e.year}|${e.eventId}`;
    // Every key has the same shape, so comparing them as strings compares them field by field.
    for (let i = 1; i < found.length; i++) {
      expect(key(found[i - 1]!) > key(found[i]!)).toBe(true);
    }
  });

  it('known words filter on Event, Location or Region as whole words', () => {
    expect(idsOf(candidates(content, f('Kentucky'), null))).toEqual(['CL-2022-030', 'CL-2021-059']);
  });

  it('"humans doing" gives 62 candidates, CL-2026-059 first (example 04)', () => {
    const found = candidates(content, f('What are humans doing about the sea?'), null);
    expect(found).toHaveLength(62);
    expect(found[0]?.eventId).toBe('CL-2026-059');
  });

  it('exhibit context is the first key: it reorders but never removes (example 15)', () => {
    const atHub = candidates(content, f('What happened in 2020?'), null);
    const atIce = candidates(content, f('What happened in 2020?'), 'ice-poles');
    expect(atHub).toHaveLength(59);
    expect(atIce).toHaveLength(59);
    expect(new Set(idsOf(atIce))).toEqual(new Set(idsOf(atHub)));
    expect(idsOf(atIce.slice(0, 4))).toEqual([
      'CL-2020-043',
      'CL-2020-042',
      'CL-2020-034',
      'CL-2020-009',
    ]);
    expect(atHub[0]?.eventId).toBe('CL-2020-058');
  });

  it('context changes nothing when the question names a category outside the exhibit', () => {
    const plain = candidates(content, f('storms in 2020'), null);
    const inWarming = candidates(content, f('storms in 2020'), 'warming-waters');
    expect(idsOf(inWarming)).toEqual(idsOf(plain));
  });

  it('returns an empty array when nothing matches', () => {
    expect(candidates(content, f('El Niño in 2020'), null)).toEqual([]);
  });
});

describe('pickEvent (§6.3, §6.4)', () => {
  it('worked example and repeats (examples 03 and 05)', () => {
    expect(pick('What hurricanes happened in 2020?')).toEqual({
      kind: 'answer',
      eventId: 'CL-2020-058',
    });
    expect(pick('What hurricanes happened in 2020?', ['CL-2020-058'])).toEqual({
      kind: 'answer',
      eventId: 'CL-2020-015',
    });
  });

  it('all candidates told → alreadyTold with the first candidate', () => {
    expect(pick('What happened with sea level in 2021?', ['CL-2021-020'])).toEqual({
      kind: 'alreadyTold',
      eventId: 'CL-2021-020',
    });
    const all = idsOf(candidates(content, f('hurricanes in 2020'), null)).reverse();
    expect(pick('hurricanes in 2020', all)).toEqual({
      kind: 'alreadyTold',
      eventId: 'CL-2020-058',
    });
  });

  it('an exact name wins over context, and is alreadyTold once told', () => {
    expect(pick('Tell me about Hurricane Helene', [], 'ice-poles')).toEqual({
      kind: 'answer',
      eventId: 'CL-2024-029',
    });
    expect(pick('Tell me about Hurricane Helene', ['CL-2024-029'])).toEqual({
      kind: 'alreadyTold',
      eventId: 'CL-2024-029',
    });
  });

  it("inside an exhibit, the exhibit's categories come first (example 15)", () => {
    expect(pick('What happened in 2020?', ['CL-2020-009'], 'ice-poles')).toEqual({
      kind: 'answer',
      eventId: 'CL-2020-043',
    });
  });

  it.each([
    'Tell me about volcanoes in 2019',
    'What happened in 2027?',
    'hurricanes in 1999',
    'Tell me about Hurricane Helene in 2019', // even an exact name
    'Any El Niño news in 2020?', // in range, but empty
  ])('%j → noMatch', (text) => {
    expect(pick(text)).toEqual({ kind: 'noMatch' });
  });
  it('ranks events whose name has the typed topic word first (D30)', () => {
    expect(pick('what about coral?', [], 'warming-waters')).toEqual({
      kind: 'answer',
      eventId: 'CL-2025-001',
    });
    expect(pick('what about coral?', ['CL-2025-001'], 'warming-waters')).toEqual({
      kind: 'answer',
      eventId: 'CL-2025-043',
    });
    expect(pick('What can you tell me about storms?')).toEqual({
      kind: 'answer',
      eventId: 'CL-2020-058',
    });
  });
});

describe('listEvents (§6.5)', () => {
  /** A list question's text with the count phrase already removed. */
  const list = (rest: string, exhibitId: string | null = null) =>
    listEvents(content, f(rest, false), exhibitId);

  it('storms in 2020: total 13, first 8 in pick order (example 14)', () => {
    const result = list('storms were there in 2020');
    if (result.kind !== 'list') throw new Error('expected a list');
    expect(result.total).toBe(13);
    expect(result.items).toHaveLength(LIST_LIMIT);
    expect(idsOf(result.items)).toEqual([
      'CL-2020-058',
      'CL-2020-015',
      'CL-2020-008',
      'CL-2020-041',
      'CL-2020-040',
      'CL-2020-039',
      'CL-2020-037',
      'CL-2020-035',
    ]);
  });

  it('floods in 2022: exactly 8; El Niño in 2023: exactly 1 (examples 14, 16)', () => {
    expect(list('floods in 2022')).toMatchObject({ kind: 'list', total: 8 });
    const one = list('el nino events were there in 2023');
    expect(one).toMatchObject({ kind: 'list', total: 1 });
    if (one.kind === 'list') expect(idsOf(one.items)).toEqual(['CL-2023-021']);
  });

  it('uses exhibit context for the order (example 15)', () => {
    const result = list('what happened in 2020', 'ice-poles');
    if (result.kind !== 'list') throw new Error('expected a list');
    expect(result.total).toBe(59);
    expect(result.items[0]?.eventId).toBe('CL-2020-043');
  });

  it('ignores exact names (a list is about a group)', () => {
    expect(list('hurricane helene')).toMatchObject({ kind: 'list', total: 1 });
    expect(list('hurricanes in 2024')).toMatchObject({ kind: 'list' });
  });

  it('a year outside 2020–2026, or no candidates → noMatch', () => {
    expect(list('storms in 2019')).toEqual({ kind: 'noMatch' });
    expect(list('el nino events in 2020')).toEqual({ kind: 'noMatch' });
  });
});
