import { describe, it, expect } from 'vitest';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { loadContent, ContentError } from '../../src/content/loadContent.js';

/** Writes text to a new temporary file and returns its path. */
function writeTempFile(text: string): string {
  const folder = mkdtempSync(join(tmpdir(), 'museum-content-'));
  const filePath = join(folder, 'content.json');
  writeFileSync(filePath, text);
  return filePath;
}

/** A small valid file with one entry. Tests break one thing at a time. */
function validFile() {
  return {
    metadata: {
      domain: 'test',
      version: '1.0.0',
      timeWindow: '2020-2026',
      bitmaskDefinitions: { '1': 'CLASSICAL_LORE' },
      transitionPrefixes: { CALM_TO_WRATHFUL: ['Enough.'] },
    },
    entries: [
      {
        id: 'test_entry',
        name: 'Test Entry',
        categoryBitmask: 1,
        affinity: 0,
        searchTokens: ['test'],
        scholarView: { summary: 'A summary.', habitat: 'Somewhere', citations: ['A source'] },
        divineView: { favoredTone: 'Calm words.', wrathfulTone: 'Angry words.' },
      },
    ],
  };
}

describe('loadContent', () => {
  it('loads the real the-changing-sea.json with all 31 entries', () => {
    const content = loadContent();
    expect(content.entries).toHaveLength(31);
    expect(content.metadata.bitmaskDefinitions['1']).toBe('CLASSICAL_LORE');
  });

  it('gives every real entry a summary, at least one citation and a favoured tone', () => {
    for (const entry of loadContent().entries) {
      expect(entry.scholarView.summary.length).toBeGreaterThan(0);
      expect(entry.scholarView.citations.length).toBeGreaterThan(0);
      expect(entry.divineView.favoredTone.length).toBeGreaterThan(0);
    }
  });

  it('loads a small valid file', () => {
    const content = loadContent(writeTempFile(JSON.stringify(validFile())));
    expect(content.entries[0]?.id).toBe('test_entry');
  });

  it('throws a ContentError when the file does not exist', () => {
    expect(() => loadContent('/no/such/file.json')).toThrow(ContentError);
  });

  it('throws a clear error when the file is not valid JSON', () => {
    const filePath = writeTempFile('{ "entries": [ ');
    expect(() => loadContent(filePath)).toThrow(ContentError);
    expect(() => loadContent(filePath)).toThrow(/not valid JSON/);
  });

  it('throws when an entry is missing a field', () => {
    const file = validFile();
    const broken = { ...file.entries[0], scholarView: { summary: 'x', habitat: 'y' } };
    const filePath = writeTempFile(JSON.stringify({ ...file, entries: [broken] }));
    expect(() => loadContent(filePath)).toThrow(ContentError);
    expect(() => loadContent(filePath)).toThrow(/missing field "citations"/);
  });

  it('throws when affinity is outside -2 to 2', () => {
    const file = validFile();
    const broken = { ...file.entries[0], affinity: 5 };
    const filePath = writeTempFile(JSON.stringify({ ...file, entries: [broken] }));
    expect(() => loadContent(filePath)).toThrow(ContentError);
    expect(() => loadContent(filePath)).toThrow(/affinity must be an integer from -2 to 2/);
  });

  it('throws when an entry has a misspelt extra key', () => {
    const file = validFile();
    const broken = { ...file.entries[0], scholarVeiw: {} };
    const filePath = writeTempFile(JSON.stringify({ ...file, entries: [broken] }));
    expect(() => loadContent(filePath)).toThrow(ContentError);
    expect(() => loadContent(filePath)).toThrow(/unknown key "scholarVeiw"/);
  });

  it('throws when two entries share an id', () => {
    const file = validFile();
    const first = file.entries[0];
    const filePath = writeTempFile(JSON.stringify({ ...file, entries: [first, first] }));
    expect(() => loadContent(filePath)).toThrow(ContentError);
    expect(() => loadContent(filePath)).toThrow(/Duplicate entry id "test_entry"/);
  });
});
