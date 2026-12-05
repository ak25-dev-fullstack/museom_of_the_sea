/**
 * Unit tests for the small CSV parser used by the import script.
 */
import { describe, expect, it } from 'vitest';
import { CsvError, parseCsv } from '../../src/content/import/csv.js';

describe('parseCsv', () => {
  it('splits plain rows and cells', () => {
    expect(parseCsv('a,b,c\n1,2,3\n')).toEqual([
      ['a', 'b', 'c'],
      ['1', '2', '3'],
    ]);
  });

  it('keeps empty cells, including a trailing one', () => {
    expect(parseCsv('a,,c,\n')).toEqual([['a', '', 'c', '']]);
  });

  it('handles quoted commas, escaped quotes and line breaks inside quotes', () => {
    expect(parseCsv('"x, y","say ""hi""","two\nlines"\n')).toEqual([
      ['x, y', 'say "hi"', 'two\nlines'],
    ]);
  });

  it('accepts CRLF line endings and a missing final line break', () => {
    expect(parseCsv('a,b\r\n1,2')).toEqual([
      ['a', 'b'],
      ['1', '2'],
    ]);
  });

  it('strips a byte-order mark', () => {
    expect(parseCsv('﻿ID,Year\n')).toEqual([['ID', 'Year']]);
  });

  it('never trims spaces or changes characters', () => {
    expect(parseCsv(' a ,"b ",Niño – 1.5 °C\n')).toEqual([[' a ', 'b ', 'Niño – 1.5 °C']]);
  });

  it('keeps an empty quoted last cell', () => {
    expect(parseCsv('a,""')).toEqual([['a', '']]);
  });

  it('returns no rows for empty input', () => {
    expect(parseCsv('')).toEqual([]);
  });

  it('throws with the position of an unclosed quote', () => {
    const error = (() => {
      try {
        parseCsv('a,b\n1,"never closed\n');
      } catch (e) {
        return e;
      }
    })();
    expect(error).toBeInstanceOf(CsvError);
    expect(error).toMatchObject({ line: 2, column: 3 });
  });

  it('throws on a quote in the middle of an unquoted field', () => {
    expect(() => parseCsv('ab"c\n')).toThrow(/quote inside an unquoted field/);
  });

  it('throws on text straight after a closing quote', () => {
    expect(() => parseCsv('"ab"c\n')).toThrow(/after a closing quote/);
  });
});
