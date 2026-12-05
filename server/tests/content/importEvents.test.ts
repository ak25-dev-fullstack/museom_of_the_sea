/**
 * Tests for the events import (`npm run import:events`): every failure mode fails loudly, every
 * value is copied word for word, and the committed generated file is exactly what the script
 * would write today.
 */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { parseCsv } from '../../src/content/import/csv.js';
import {
  buildEventsFile,
  EVENT_COLUMNS,
  ImportError,
  rowsToFacts,
} from '../../src/content/import/events.js';
import { eventsFileSchema } from '../../src/content/schemas/fact.js';

const csvText = readFileSync(
  new URL('../../../docs/rooms/changing-sea/research/events.csv', import.meta.url),
  'utf8',
);
const generatedText = readFileSync(
  new URL('../../content/changing-sea/events.generated.json', import.meta.url),
  'utf8',
);

/** A valid row, as a column → value map, that each test can break in one way. */
const goodRow: Record<(typeof EVENT_COLUMNS)[number], string> = {
  ID: 'CL-2020-001',
  Year: '2020',
  Date: 'Jan 2020',
  Event: 'Test event',
  Category: 'Wildfire',
  Region: 'Europe',
  Location: 'Somewhere',
  'Ocean link': 'No',
  'What happened': 'Something happened.',
  'Human impact': '',
  'Climate link (as stated by source)': '',
  'Source 1 publisher': 'Publisher',
  'Source 1 URL': 'https://example.org/a',
  'Source 1 type': 'News media',
  'Source 2 publisher': '',
  'Source 2 URL': '',
  'Source 2 type': '',
  Notes: '',
};

/** Builds parsed CSV rows (header first) from partial rows. */
function table(...rows: Partial<typeof goodRow>[]): string[][] {
  return [
    [...EVENT_COLUMNS],
    ...rows.map((r) => EVENT_COLUMNS.map((c) => ({ ...goodRow, ...r })[c])),
  ];
}

/** Runs `rowsToFacts` and returns the problems it reports (or none). */
function problemsOf(rows: string[][]): string[] {
  try {
    rowsToFacts(rows);
    return [];
  } catch (error) {
    if (error instanceof ImportError) return error.problems;
    throw error;
  }
}

describe('rowsToFacts: conversions', () => {
  it('converts only Ocean link, Year and empty optional cells', () => {
    const [fact] = rowsToFacts(
      table({ 'Ocean link': 'Yes', 'Human impact': ' kept as is ', Notes: '' }),
    );
    expect(fact).toEqual({
      eventId: 'CL-2020-001',
      event: 'Test event',
      year: 2020,
      date: 'Jan 2020',
      category: 'Wildfire',
      region: 'Europe',
      location: 'Somewhere',
      oceanLink: true,
      whatHappened: 'Something happened.',
      humanImpact: ' kept as is ',
      climateLink: null,
      notes: null,
      sources: [{ publisher: 'Publisher', url: 'https://example.org/a', type: 'News media' }],
    });
  });

  it('adds Source 2 only when it is filled', () => {
    const [fact] = rowsToFacts(
      table({
        'Source 2 publisher': 'Second',
        'Source 2 URL': 'https://example.org/b',
        'Source 2 type': 'Scientific journal / study',
      }),
    );
    expect(fact?.sources).toHaveLength(2);
    expect(fact?.sources[1]).toEqual({
      publisher: 'Second',
      url: 'https://example.org/b',
      type: 'Scientific journal / study',
    });
  });
});

describe('rowsToFacts: fails loudly', () => {
  it.each([
    ['a missing ID', { ID: '' }, /"ID" is empty/],
    ['a malformed ID', { ID: 'CL-20-1' }, /does not look like/],
    ['a non-numeric year', { Year: '20x0' }, /not a whole year/],
    ['a year out of range', { ID: 'CL-2019-001', Year: '2019' }, /not a whole year/],
    ['a year that disagrees with the ID', { Year: '2021' }, /does not match the year in ID/],
    ['an unknown category', { Category: 'Volcano' }, /unknown Category "Volcano"/],
    ['a bad Ocean link', { 'Ocean link': 'yes' }, /must be "Yes" or "No"/],
    ['an empty What happened', { 'What happened': '' }, /"What happened" is empty/],
    [
      'an event with no source',
      { 'Source 1 publisher': '', 'Source 1 URL': '', 'Source 1 type': '' },
      /has no source/,
    ],
    ['a half-filled Source 1', { 'Source 1 URL': '' }, /Source 1 is missing its URL/],
    [
      'a half-filled Source 2',
      { 'Source 2 publisher': 'X' },
      /Source 2 is missing its URL and type/,
    ],
    ['a URL that is not http(s)', { 'Source 1 URL': 'example.org' }, /http\(s\) URL/],
  ])('rejects %s', (_name, change, message) => {
    const problems = problemsOf(table(change));
    expect(problems.join('\n')).toMatch(message);
    expect(problems[0]).toMatch(/^row 2/);
  });

  it('rejects a duplicate ID and names both rows', () => {
    expect(problemsOf(table({}, {}))).toEqual([
      'row 3 (CL-2020-001): duplicate ID CL-2020-001 (first seen on row 2)',
    ]);
  });

  it('rejects an unknown column and a missing one', () => {
    const rows = table({});
    rows[0] = rows[0]!.map((c) => (c === 'Notes' ? 'Comments' : c));
    expect(problemsOf(rows)).toEqual(['unknown column "Comments"', 'missing column "Notes"']);
  });

  it('rejects columns in the wrong order', () => {
    const rows = table({});
    rows[0] = [rows[0]![1]!, rows[0]![0]!, ...rows[0]!.slice(2)];
    expect(problemsOf(rows).join()).toMatch(/out of order/);
  });

  it('rejects a row with the wrong number of cells', () => {
    const rows = table({});
    rows[1] = rows[1]!.slice(0, 5);
    expect(problemsOf(rows)).toEqual(['row 2 (CL-2020-001): has 5 cells, expected 18']);
  });

  it('rejects an empty file and a header with no events', () => {
    expect(problemsOf([])).toEqual(['the file is empty (no header row)']);
    expect(problemsOf([[...EVENT_COLUMNS]])).toEqual(['the file has a header but no events']);
  });

  it('reports every problem at once, not just the first', () => {
    expect(problemsOf(table({ Year: 'x' }, { ID: 'CL-2020-002', Category: 'Nope' }))).toHaveLength(
      2,
    );
  });
});

describe('the real events.csv', () => {
  const facts = rowsToFacts(parseCsv(csvText));
  const lines = csvText.split('\n');

  it('imports all 366 events with unique IDs', () => {
    expect(facts).toHaveLength(366);
    expect(new Set(facts.map((f) => f.eventId)).size).toBe(366);
  });

  it('copies every text field word for word (checked against the raw CSV line)', () => {
    // An independent check that doesn't go through the parser: the CSV has no line breaks or
    // double quotes inside cells, so each value must appear verbatim on its event's own line.
    expect(lines).toHaveLength(368); // header + 366 rows + the empty string after the last \n
    facts.forEach((fact, i) => {
      const line = lines[i + 1] as string;
      expect(line.startsWith(`${fact.eventId},${fact.year},`)).toBe(true);
      const texts = [
        fact.date,
        fact.event,
        fact.category,
        fact.region,
        fact.location,
        fact.whatHappened,
        fact.humanImpact,
        fact.climateLink,
        fact.notes,
        ...fact.sources.flatMap((s) => [s.publisher, s.url, s.type]),
      ];
      for (const text of texts) {
        if (text !== null) expect(line, fact.eventId).toContain(text);
      }
      expect(line).toContain(fact.oceanLink ? ',Yes,' : ',No,');
    });
  });
});

describe('events.generated.json', () => {
  it('is exactly what the import script writes today (re-run gives no diff)', () => {
    expect(generatedText).toBe(buildEventsFile(csvText));
  });

  it('is the same on every build (deterministic)', () => {
    expect(buildEventsFile(csvText)).toBe(buildEventsFile(csvText));
  });

  it('says it is generated and passes the events file schema', () => {
    const file = eventsFileSchema.parse(JSON.parse(generatedText));
    expect(file._generated).toMatch(/Do not edit by hand/);
    expect(file.count).toBe(366);
  });
});
