/**
 * @module content/import/csv
 *
 * A small CSV parser (RFC 4180) for the research exports, so the import script needs no
 * package. It handles quoted fields, `""` escapes, commas and line breaks inside quotes, LF or
 * CRLF line endings, and a leading byte-order mark. It never trims or changes a value.
 */

/** A CSV syntax problem, with the 1-based line and column where it was found. */
export class CsvError extends Error {
  /**
   * @param message - What is wrong.
   * @param line - 1-based line number in the input.
   * @param column - 1-based column (character) number on that line.
   */
  constructor(
    message: string,
    public readonly line: number,
    public readonly column: number,
  ) {
    super(`CSV line ${line}, column ${column}: ${message}`);
    this.name = 'CsvError';
  }
}

/**
 * Parses CSV text into rows of raw string cells.
 *
 * A final line break does not create an empty last row. Rows may have different lengths; the
 * caller decides whether that is an error.
 *
 * @param text - The whole CSV file as a string.
 * @returns One array of cells per row, in file order.
 * @throws {CsvError} On an unterminated quoted field, or a quote in the middle of an unquoted
 *   field or straight after a closing quote.
 */
export function parseCsv(text: string): string[][] {
  const input = text.startsWith('﻿') ? text.slice(1) : text;
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let inQuotes = false;
  let afterClosingQuote = false;
  let line = 1;
  let column = 0;
  let quoteLine = 0;
  let quoteColumn = 0;

  const endRow = (): void => {
    row.push(cell);
    rows.push(row);
    row = [];
    cell = '';
  };

  for (let i = 0; i < input.length; i++) {
    const ch = input[i] as string;
    column++;

    if (inQuotes) {
      if (ch === '"') {
        if (input[i + 1] === '"') {
          cell += '"';
          i++;
          column++;
        } else {
          inQuotes = false;
          afterClosingQuote = true;
        }
      } else {
        cell += ch;
        if (ch === '\n') {
          line++;
          column = 0;
        }
      }
      continue;
    }

    if (ch === ',') {
      row.push(cell);
      cell = '';
      afterClosingQuote = false;
    } else if (ch === '\n' || (ch === '\r' && input[i + 1] === '\n')) {
      if (ch === '\r') i++;
      endRow();
      afterClosingQuote = false;
      line++;
      column = 0;
    } else if (afterClosingQuote) {
      throw new CsvError('unexpected character after a closing quote', line, column);
    } else if (ch === '"') {
      if (cell !== '') throw new CsvError('quote inside an unquoted field', line, column);
      inQuotes = true;
      quoteLine = line;
      quoteColumn = column;
    } else {
      cell += ch;
    }
  }

  if (inQuotes) throw new CsvError('quoted field is never closed', quoteLine, quoteColumn);
  // Last row without a trailing line break.
  if (cell !== '' || row.length > 0 || afterClosingQuote) endRow();
  return rows;
}
