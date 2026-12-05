/**
 * Content check (spec §12.3): every question in `templates.suggestions` gets an `answer` or a
 * `list` reply from the engine's matcher (`matchQuestion`). The matcher is first pinned to the
 * picks the spec and examples state, so a wrong matcher can't make this check pass by accident.
 */
import { describe, expect, it } from 'vitest';
import { loadContent } from '../../src/content/loader.js';
import { matchQuestion, type QuestionMatch } from '../../src/engine/classify.js';

const content = loadContent();

/** The matcher's decision reduced to ids, so expectations stay short. */
function match(
  text: string,
  options: { told?: string[]; exhibitId?: string } = {},
): Record<string, unknown> {
  const m: QuestionMatch = matchQuestion(content, text, {
    told: options.told ?? [],
    exhibitId: options.exhibitId ?? null,
  });
  switch (m.kind) {
    case 'answer':
    case 'alreadyTold':
      return { kind: m.kind, eventId: m.fact.eventId };
    case 'list':
      return { kind: 'list', total: m.total, eventIds: m.items.map((f) => f.eventId) };
    case 'noMatch':
      return { kind: 'noMatch' };
    case 'notQuestion':
      return { kind: 'notQuestion' };
  }
}

describe('the engine matcher agrees with the spec and examples', () => {
  it('"What hurricanes happened in 2020?" picks CL-2020-058, then CL-2020-015 (§6.3, ex. 05)', () => {
    expect(match('What hurricanes happened in 2020?')).toEqual({
      kind: 'answer',
      eventId: 'CL-2020-058',
    });
    expect(match('What hurricanes happened in 2020?', { told: ['CL-2020-058'] })).toEqual({
      kind: 'answer',
      eventId: 'CL-2020-015',
    });
  });

  it('"How many storms were there in 2020?" lists 13 (§6.5, ex. 14)', () => {
    expect(match('How many storms were there in 2020?')).toMatchObject({ kind: 'list', total: 13 });
  });

  it('"List the floods in 2022" lists exactly 8 (ex. 14)', () => {
    expect(match('List the floods in 2022')).toMatchObject({ kind: 'list', total: 8 });
  });

  it('exhibit context reorders "What happened in 2020?" (§6.6, ex. 15)', () => {
    expect(match('What happened in 2020?')).toEqual({ kind: 'answer', eventId: 'CL-2020-058' });
    expect(match('What happened in 2020?', { exhibitId: 'ice-poles' })).toEqual({
      kind: 'answer',
      eventId: 'CL-2020-043',
    });
  });

  it('an exact event name wins (ex. 02/03)', () => {
    expect(match('Tell me about Hurricane Helene')).toEqual({
      kind: 'answer',
      eventId: 'CL-2024-029',
    });
  });

  it('out-of-range years and empty results are noMatch; no climate words fall through (§6.3, §16)', () => {
    expect(match('Tell me about volcanoes in 2019')).toEqual({ kind: 'noMatch' });
    expect(match('Any El Niño news in 2020?')).toEqual({ kind: 'noMatch' });
    expect(match("What's for lunch?")).toEqual({ kind: 'notQuestion' });
    expect(match('how many?')).toEqual({ kind: 'notQuestion' });
  });
});

describe('templates.suggestions', () => {
  it('has at least 3 suggestions, with no duplicates', () => {
    const { suggestions } = content.templates;
    expect(suggestions.length).toBeGreaterThanOrEqual(3);
    expect(new Set(suggestions).size).toBe(suggestions.length);
  });

  it.each(content.templates.suggestions)('"%s" gets an answer or a list', (question) => {
    expect(['answer', 'list']).toContain(match(question).kind);
  });
});
