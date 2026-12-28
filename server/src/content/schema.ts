/**
 * @module content/schema
 *
 * TypeScript types and a hand-written checker for the three content files
 * in server/src/data: the-changing-sea.json, gods.json and
 * mythological-creatures.json. The types match the real keys in the JSON
 * files. The checker throws a ContentError if a field is missing, the wrong
 * type, an invalid value, or an unknown key.
 */

/** Thrown when the content file is missing, broken or invalid. */
export class ContentError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'ContentError';
  }
}

/** Poseidon's mood for an entry. */
export const MOODS = ['calm', 'wrathful'] as const;
export type Mood = (typeof MOODS)[number];

/** One museum entry, e.g. a historical event, a habitat or an ocean threat. */
export interface ContentEntry {
  id: string;
  title: string;
  /** Exhibit group, e.g. "Ancient Sea" or "Climate & Warming Ocean". */
  topic: string;
  mood: Mood;
  keywords: string[];
  /** Facts for Learning Mode. */
  historicalContext: string;
  /** In-character lines for Immersion Mode. */
  poseidonDialogue: string;
  /** More lines for Immersion Mode, for visitors who ask. Never searched. */
  poseidonMore?: string;
  semanticConcepts: string[];
  citations: string[];
}

/** The metadata block at the top of the file. */
export interface ContentMetadata {
  domain: string;
  version: string;
  timeWindow: string;
}

/** The whole JSON file. */
export interface ContentFile {
  metadata: ContentMetadata;
  entries: ContentEntry[];
}

const ENTRY_KEYS = [
  'id',
  'title',
  'topic',
  'mood',
  'keywords',
  'historicalContext',
  'poseidonDialogue',
  'semanticConcepts',
  'citations',
] as const;

/** Fields an entry may leave out. */
const OPTIONAL_ENTRY_KEYS = ['poseidonMore'] as const;

const METADATA_KEYS = ['domain', 'version', 'timeWindow'] as const;

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function entryLabel(index: number, id?: string): string {
  return id ? `Entry ${index} (id "${id}")` : `Entry ${index}`;
}

function rejectUnknownKeys(
  value: Record<string, unknown>,
  allowed: readonly string[],
  label: string,
): void {
  for (const key of Object.keys(value)) {
    if (!allowed.includes(key)) {
      throw new ContentError(`${label}: unknown key "${key}"`);
    }
  }
}

function requireFields(
  value: Record<string, unknown>,
  required: readonly string[],
  label: string,
): void {
  for (const key of required) {
    if (!(key in value)) {
      throw new ContentError(`${label}: missing field "${key}"`);
    }
  }
}

function requireNonEmptyString(value: unknown, label: string, field: string): string {
  if (typeof value !== 'string' || value.length < 1) {
    throw new ContentError(`${label}: ${field} must be a non-empty string`);
  }
  return value;
}

function requireStringArray(value: unknown, label: string, field: string): string[] {
  if (
    !Array.isArray(value) ||
    value.length < 1 ||
    value.some((item) => typeof item !== 'string' || item.length < 1)
  ) {
    throw new ContentError(`${label}: ${field} must be a non-empty list of non-empty strings`);
  }
  return value;
}

function requireMood(value: unknown, label: string): Mood {
  if (typeof value !== 'string' || !(MOODS as readonly string[]).includes(value)) {
    throw new ContentError(`${label}: mood must be "calm" or "wrathful"`);
  }
  return value as Mood;
}

/**
 * Checks one museum entry and returns it as a ContentEntry.
 * The message names the entry (id or index) and the field that failed.
 */
export function validateEntry(value: unknown, index: number): ContentEntry {
  const maybeId =
    isPlainObject(value) && typeof value.id === 'string' && value.id.length > 0
      ? value.id
      : undefined;
  const label = entryLabel(index, maybeId);

  if (!isPlainObject(value)) {
    throw new ContentError(`${label}: must be an object`);
  }
  rejectUnknownKeys(value, [...ENTRY_KEYS, ...OPTIONAL_ENTRY_KEYS], label);
  requireFields(value, ENTRY_KEYS, label);

  const id = requireNonEmptyString(value.id, label, 'id');
  const named = entryLabel(index, id);

  return {
    id,
    title: requireNonEmptyString(value.title, named, 'title'),
    topic: requireNonEmptyString(value.topic, named, 'topic'),
    mood: requireMood(value.mood, named),
    keywords: requireStringArray(value.keywords, named, 'keywords'),
    historicalContext: requireNonEmptyString(value.historicalContext, named, 'historicalContext'),
    poseidonDialogue: requireNonEmptyString(value.poseidonDialogue, named, 'poseidonDialogue'),
    ...('poseidonMore' in value && {
      poseidonMore: requireNonEmptyString(value.poseidonMore, named, 'poseidonMore'),
    }),
    semanticConcepts: requireStringArray(value.semanticConcepts, named, 'semanticConcepts'),
    citations: requireStringArray(value.citations, named, 'citations'),
  };
}

function validateMetadata(value: unknown): ContentMetadata {
  if (!isPlainObject(value)) {
    throw new ContentError('metadata must be an object');
  }
  // Extra keys are allowed so the metadata block can grow later without breaking.
  requireFields(value, METADATA_KEYS, 'metadata');
  return {
    domain: requireNonEmptyString(value.domain, 'metadata', 'domain'),
    version: requireNonEmptyString(value.version, 'metadata', 'version'),
    timeWindow: requireNonEmptyString(value.timeWindow, 'metadata', 'timeWindow'),
  };
}

/**
 * Checks the whole content file (metadata plus the list of entries).
 * The real file is an object, not a bare array.
 */
export function validateContentFile(value: unknown): ContentFile {
  if (!isPlainObject(value)) {
    throw new ContentError('Content file must be an object with metadata and entries');
  }
  if (!('metadata' in value)) {
    throw new ContentError('Content file: missing field "metadata"');
  }
  if (!('entries' in value)) {
    throw new ContentError('Content file: missing field "entries"');
  }
  if (!Array.isArray(value.entries) || value.entries.length < 1) {
    throw new ContentError('Content file: entries must be a non-empty list');
  }

  return {
    metadata: validateMetadata(value.metadata),
    entries: value.entries.map((entry, index) => validateEntry(entry, index)),
  };
}
