/**
 * @module models/storage
 *
 * Reads the lore data files and checks them before the server starts. If anything is wrong,
 * {@link loadLore} throws one {@link LoreDataError} that lists every problem with its file and
 * entry, so the content can be fixed in one go.
 *
 * Checks: each file is valid JSON and matches `loreFileSchema`; ids are unique across files;
 * every `related` id exists and isn't the entry itself.
 *
 * Sessions live in `./sessionStore.ts` and are re-exported here, so the rest of the server
 * imports all storage from this one module.
 */
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { loreFileSchema, type LoreEntry } from './loreSchema.js';

export * from './sessionStore.js';

/** The lore files the server loads, in `src/data/`. */
export const LORE_FILES = [
  'gods.json',
  'mythological-creatures.json',
  'the-changing-sea.json',
  'the-changing-sea-events.generated.json',
] as const;

const DEFAULT_DATA_DIR = fileURLToPath(new URL('../data/', import.meta.url));

/** Thrown when a lore data file is missing, isn't JSON, or breaks the schema. */
export class LoreDataError extends Error {
  constructor(public readonly problems: readonly string[]) {
    super(`Lore data is invalid (${problems.length} problem(s)):\n- ${problems.join('\n- ')}`);
    this.name = 'LoreDataError';
  }
}

/** All lore entries, checked, with a lookup by id. */
export interface LoreStore {
  entries: readonly LoreEntry[];
  byId: ReadonlyMap<string, LoreEntry>;
}

/** Reads one file and returns its entries, or adds what's wrong to `problems`. */
function readLoreFile(dataDir: string, file: string, problems: string[]): LoreEntry[] {
  let raw: unknown;
  try {
    raw = JSON.parse(readFileSync(path.join(dataDir, file), 'utf8'));
  } catch (error) {
    const reason = error instanceof Error ? error.message : String(error);
    problems.push(`${file}: cannot be read as JSON (${reason})`);
    return [];
  }

  const result = loreFileSchema.safeParse(raw);
  if (result.success) {
    return result.data.entries;
  }

  for (const issue of result.error.issues) {
    problems.push(`${file}: ${describeIssuePath(raw, issue.path)}: ${issue.message}`);
  }
  return [];
}

/** Turns `['entries', 3, 'citations', 0, 'url']` into `entry "god_zeus" › citations.0.url`. */
function describeIssuePath(raw: unknown, issuePath: readonly PropertyKey[]): string {
  const [first, index, ...rest] = issuePath;
  if (first === 'entries' && typeof index === 'number') {
    const entries = (raw as { entries?: unknown[] }).entries;
    const id = (entries?.[index] as { id?: unknown } | undefined)?.id;
    const name = typeof id === 'string' ? `entry "${id}"` : `entries[${index}]`;
    return rest.length > 0 ? `${name} › ${rest.map(String).join('.')}` : name;
  }
  return issuePath.length > 0 ? issuePath.map(String).join('.') : '(file)';
}

/**
 * Loads and checks every lore file.
 *
 * @param dataDir - Folder holding the files. Defaults to `src/data/`.
 * @param files - File names to load. Defaults to {@link LORE_FILES}.
 * @returns The checked entries.
 * @throws {LoreDataError} Listing every problem found, if there are any.
 */
export function loadLore(
  dataDir: string = DEFAULT_DATA_DIR,
  files: readonly string[] = LORE_FILES,
): LoreStore {
  const problems: string[] = [];
  const byId = new Map<string, LoreEntry>();
  const fileOf = new Map<string, string>();

  for (const file of files) {
    for (const entry of readLoreFile(dataDir, file, problems)) {
      const firstFile = fileOf.get(entry.id);
      if (firstFile !== undefined) {
        problems.push(`${file}: entry "${entry.id}" › id is already used in ${firstFile}`);
        continue;
      }
      byId.set(entry.id, entry);
      fileOf.set(entry.id, file);
    }
  }

  // A file that failed to load would make every link into it look broken, so check links only
  // once every file has loaded.
  const relatedChecked = problems.length === 0 ? byId.values() : [];
  for (const entry of relatedChecked) {
    for (const relatedId of entry.related) {
      if (relatedId === entry.id) {
        problems.push(`${fileOf.get(entry.id)}: entry "${entry.id}" › related lists itself`);
      } else if (!byId.has(relatedId)) {
        problems.push(
          `${fileOf.get(entry.id)}: entry "${entry.id}" › related id "${relatedId}" does not exist`,
        );
      }
    }
  }

  if (problems.length > 0) {
    throw new LoreDataError(problems);
  }
  return { entries: [...byId.values()], byId };
}
