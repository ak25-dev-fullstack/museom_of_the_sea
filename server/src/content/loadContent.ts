/**
 * @module content/loadContent
 *
 * Reads the museum content JSON from disk, checks every field with the
 * hand-written validators and returns typed data. If anything is wrong
 * it throws a ContentError with a clear message, so the server fails
 * fast at start-up instead of answering badly.
 */
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import {
  ContentError,
  validateContentFile,
  type ContentEntry,
  type ContentFile,
  type ContentMetadata,
} from './schema.js';

export { ContentError };

/** Turns a file name in server/src/data into an absolute path. */
function toDataPath(fileName: string): string {
  return fileURLToPath(new URL(`../data/${fileName}`, import.meta.url));
}

/** Where the default single content file lives (server/src/data/the-changing-sea.json). */
export const DEFAULT_CONTENT_PATH = toDataPath('the-changing-sea.json');

/** Every content file the museum serves, from server/src/data. */
export const CONTENT_FILES: readonly string[] = [
  'the-changing-sea.json',
  'gods.json',
  'mythological-creatures.json',
].map(toDataPath);

/** All museum content, merged from every content file. */
export interface MuseumContent {
  /** One metadata block per file, in file order (their timeWindow values differ). */
  sources: ContentMetadata[];
  /** Every entry from every file. */
  entries: ContentEntry[];
}

/**
 * Loads and validates a content file.
 *
 * @param filePath - Path to the JSON file. Tests pass their own small files.
 * @returns The validated content.
 * @throws {ContentError} If the file cannot be read, is not JSON, or fails a check.
 */
export function loadContent(filePath: string = DEFAULT_CONTENT_PATH): ContentFile {
  let raw: string;
  try {
    raw = readFileSync(filePath, 'utf8');
  } catch {
    throw new ContentError(`Could not read content file: ${filePath}`);
  }

  let data: unknown;
  try {
    data = JSON.parse(raw);
  } catch {
    throw new ContentError(`Content file is not valid JSON: ${filePath}`);
  }

  let content: ContentFile;
  try {
    content = validateContentFile(data);
  } catch (error) {
    if (error instanceof ContentError) {
      throw new ContentError(`${error.message} in ${filePath}`);
    }
    throw error;
  }

  const seenIds = new Set<string>();
  for (const entry of content.entries) {
    if (seenIds.has(entry.id)) {
      throw new ContentError(`Duplicate entry id "${entry.id}" in ${filePath}`);
    }
    seenIds.add(entry.id);
  }

  return content;
}

/**
 * Loads and checks several content files, then merges their entries.
 *
 * @param filePaths - Paths to the JSON files. Defaults to every real content file.
 * @returns The metadata of each file and all their entries.
 * @throws {ContentError} If any file fails to load, or two files share an entry id.
 */
export function loadAllContent(filePaths: readonly string[] = CONTENT_FILES): MuseumContent {
  const sources: ContentMetadata[] = [];
  const entries: ContentEntry[] = [];
  const fileById = new Map<string, string>();

  for (const filePath of filePaths) {
    const content = loadContent(filePath);
    sources.push(content.metadata);
    for (const entry of content.entries) {
      const otherFile = fileById.get(entry.id);
      if (otherFile !== undefined) {
        throw new ContentError(`Duplicate entry id "${entry.id}" in ${filePath} and ${otherFile}`);
      }
      fileById.set(entry.id, filePath);
      entries.push(entry);
    }
  }

  return { sources, entries };
}

let cachedContent: MuseumContent | null = null;

/**
 * Returns all the real museum content, loading it the first time only.
 * Use this in the app. Use loadContent(path) or loadAllContent(paths) in tests.
 */
export function getContent(): MuseumContent {
  if (cachedContent === null) {
    cachedContent = loadAllContent();
  }
  return cachedContent;
}
