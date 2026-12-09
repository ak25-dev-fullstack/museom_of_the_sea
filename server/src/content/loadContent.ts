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
  type ContentFile,
} from './schema.js';

export { ContentError };

/** Where the real content file lives (server/src/data/the-changing-sea.json). */
export const DEFAULT_CONTENT_PATH = fileURLToPath(
  new URL('../data/the-changing-sea.json', import.meta.url),
);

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

let cachedContent: ContentFile | null = null;

/**
 * Returns the real museum content, loading it the first time only.
 * Use this in the app. Use loadContent(path) in tests.
 */
export function getContent(): ContentFile {
  if (cachedContent === null) {
    cachedContent = loadContent();
  }
  return cachedContent;
}
