import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { loadLore, LoreDataError } from '../src/models/storage.js';

/** A valid entry; tests override single fields to break it. */
function entry(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    id: 'god_test',
    title: 'Test God',
    topic: 'Tests',
    kind: 'myth',
    mood: 'calm',
    keywords: ['test'],
    historicalContext: 'A fact with 3 numbers.',
    poseidonDialogue: 'I speak of 3 things.',
    followUps: [],
    semanticConcepts: [],
    citations: [{ publisher: 'Homer', title: 'Iliad 1.1', url: 'https://example.org/iliad' }],
    related: [],
    ...overrides,
  };
}

function file(entries: unknown[]): string {
  return JSON.stringify({
    metadata: { domain: 'test', version: '1', timeWindow: 'now' },
    entries,
  });
}

let dir: string;

beforeEach(() => {
  dir = mkdtempSync(path.join(tmpdir(), 'lore-'));
});

afterEach(() => {
  rmSync(dir, { recursive: true, force: true });
});

/** Writes the files, loads them, and returns the problems (empty if the load worked). */
function problemsFor(files: Record<string, string>): readonly string[] {
  for (const [name, content] of Object.entries(files)) {
    writeFileSync(path.join(dir, name), content);
  }
  try {
    loadLore(dir, Object.keys(files));
    return [];
  } catch (error) {
    if (error instanceof LoreDataError) return error.problems;
    throw error;
  }
}

describe('loadLore', () => {
  it('loads the real data files', () => {
    const lore = loadLore();

    expect(lore.entries.length).toBeGreaterThan(0);
    expect(lore.byId.get('god_poseidon')?.kind).toBe('myth');
  });

  it('accepts a valid file and indexes entries by id', () => {
    writeFileSync(path.join(dir, 'a.json'), file([entry()]));

    const lore = loadLore(dir, ['a.json']);

    expect(lore.byId.get('god_test')?.title).toBe('Test God');
  });

  it('names a file that is missing', () => {
    expect(() => loadLore(dir, ['nope.json'])).toThrow(/nope\.json: cannot be read as JSON/);
  });

  it('names a file that is not valid JSON', () => {
    expect(problemsFor({ 'bad.json': '{"entries": [' })).toEqual([
      expect.stringMatching(/^bad\.json: cannot be read as JSON/),
    ]);
  });

  it('names the file, entry and field that break the schema', () => {
    const problems = problemsFor({
      'a.json': file([entry({ kind: 'legend' })]),
    });

    expect(problems).toEqual([expect.stringMatching(/^a\.json: entry "god_test" › kind: /)]);
  });

  it.each([
    [
      'a citation URL that is not http(s)',
      { citations: [{ publisher: 'X', title: 'Y', url: 'ftp://x.org' }] },
    ],
    ['no citations', { citations: [] }],
    ['more than 2 follow-ups', { followUps: ['a', 'b', 'c'] }],
    ['more than 3 related ids', { related: ['a', 'b', 'c', 'd'] }],
    ['an unknown field', { mythOrFact: 'myth' }],
    ['an empty spoken line', { poseidonDialogue: '  ' }],
    ['an id with capitals', { id: 'God_Test' }],
  ])('rejects %s', (_label, overrides) => {
    expect(problemsFor({ 'a.json': file([entry(overrides)]) })).toHaveLength(1);
  });

  it('accepts a citation without a URL (listed in the content test instead)', () => {
    const problems = problemsFor({
      'a.json': file([entry({ citations: [{ publisher: 'Homer', title: 'Iliad 1.1' }] })]),
    });

    expect(problems).toEqual([]);
  });

  it('rejects an id used twice, even across files', () => {
    const problems = problemsFor({
      'a.json': file([entry()]),
      'b.json': file([entry()]),
    });

    expect(problems).toEqual(['b.json: entry "god_test" › id is already used in a.json']);
  });

  it('rejects related ids that do not exist or point at the entry itself', () => {
    const problems = problemsFor({
      'a.json': file([entry({ related: ['god_test', 'god_missing'] })]),
    });

    expect(problems).toEqual([
      'a.json: entry "god_test" › related lists itself',
      'a.json: entry "god_test" › related id "god_missing" does not exist',
    ]);
  });

  it('reports every problem at once, not just the first', () => {
    const problems = problemsFor({
      'a.json': file([entry({ kind: 'legend', mood: 'sleepy' })]),
      'b.json': 'not json',
    });

    expect(problems).toHaveLength(3);
  });
});
