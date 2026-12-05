/**
 * @module scripts/importEvents
 *
 * `npm run import:events`: reads `docs/rooms/changing-sea/research/events.csv` and writes
 * `server/content/changing-sea/events.generated.json` (spec §12). Run it again after the
 * spreadsheet's CSV export changes. The output is deterministic, so an unchanged CSV gives no
 * diff.
 *
 * On any problem (a missing or duplicate ID, a bad year, an event with no source, an unknown
 * column…) it prints every problem and exits with code 1, writing nothing.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { CsvError } from '../src/content/import/csv.js';
import { buildEventsFile, EVENTS_CSV_PATH, ImportError } from '../src/content/import/events.js';

const repoRoot = fileURLToPath(new URL('../../', import.meta.url));
const csvPath = `${repoRoot}${EVENTS_CSV_PATH}`;
const outPath = fileURLToPath(
  new URL('../content/changing-sea/events.generated.json', import.meta.url),
);

try {
  const output = buildEventsFile(readFileSync(csvPath, 'utf8'));
  writeFileSync(outPath, output, 'utf8');
  const count = (JSON.parse(output) as { count: number }).count;
  console.info(`Imported ${count} events into server/content/changing-sea/events.generated.json`);
} catch (error) {
  if (error instanceof ImportError || error instanceof CsvError) {
    console.error(error.message);
  } else {
    console.error('Import failed:', error);
  }
  process.exitCode = 1;
}
