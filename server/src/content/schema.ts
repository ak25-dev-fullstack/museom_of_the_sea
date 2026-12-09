/**
 * @module content/schema
 *
 * TypeScript types and a hand-written checker for
 * server/src/data/the-changing-sea.json. The types match the real keys
 * in the JSON file. The checker throws a ContentError if a field is
 * missing, the wrong type, out of range, or an unknown key.
 */

/** Thrown when the content file is missing, broken or invalid. */
export class ContentError extends Error {
    constructor(message: string) {
      super(message);
      this.name = 'ContentError';
    }
  }
  
  /** Facts for Learning Mode (the prototype called this the "scholar" view). */
  export interface ScholarView {
    summary: string;
    habitat: string;
    citations: string[];
  }
  
  /** In-character lines for Immersion Mode (the prototype's "divine" view). */
  export interface DivineView {
    favoredTone: string;
    wrathfulTone: string;
  }
  
  /** One museum entry, e.g. a myth, a species, a habitat or an ocean threat. */
  export interface ContentEntry {
    id: string;
    name: string;
    /** Sum of the flags in metadata.bitmaskDefinitions (1, 2, 4, 8). */
    categoryBitmask: number;
    /** Whole number from -2 to 2. Its meaning is not defined yet (open question). */
    affinity: number;
    searchTokens: string[];
    scholarView: ScholarView;
    divineView: DivineView;
  }
  
  /** The metadata block at the top of the file. */
  export interface ContentMetadata {
    domain: string;
    version: string;
    timeWindow: string;
    bitmaskDefinitions: Record<string, string>;
    /** Mood-change lines. Loaded now, used later when mood is added. */
    transitionPrefixes: Record<string, string[]>;
  }
  
  /** The whole JSON file. */
  export interface ContentFile {
    metadata: ContentMetadata;
    entries: ContentEntry[];
  }
  
  const ENTRY_KEYS = [
    'id',
    'name',
    'categoryBitmask',
    'affinity',
    'searchTokens',
    'scholarView',
    'divineView',
  ] as const;
  
  const SCHOLAR_KEYS = ['summary', 'habitat', 'citations'] as const;
  const DIVINE_KEYS = ['favoredTone', 'wrathfulTone'] as const;
  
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
      throw new ContentError(
        `${label}: ${field} must be a non-empty list of non-empty strings`,
      );
    }
    return value;
  }
  
  function validateScholarView(value: unknown, label: string): ScholarView {
    if (!isPlainObject(value)) {
      throw new ContentError(`${label}: scholarView must be an object`);
    }
    rejectUnknownKeys(value, SCHOLAR_KEYS, `${label}: scholarView`);
    for (const key of SCHOLAR_KEYS) {
      if (!(key in value)) {
        throw new ContentError(`${label}: missing field "${key}" in scholarView`);
      }
    }
    return {
      summary: requireNonEmptyString(value.summary, label, 'scholarView.summary'),
      habitat: requireNonEmptyString(value.habitat, label, 'scholarView.habitat'),
      citations: requireStringArray(value.citations, label, 'scholarView.citations'),
    };
  }
  
  function validateDivineView(value: unknown, label: string): DivineView {
    if (!isPlainObject(value)) {
      throw new ContentError(`${label}: divineView must be an object`);
    }
    rejectUnknownKeys(value, DIVINE_KEYS, `${label}: divineView`);
    for (const key of DIVINE_KEYS) {
      if (!(key in value)) {
        throw new ContentError(`${label}: missing field "${key}" in divineView`);
      }
    }
    return {
      favoredTone: requireNonEmptyString(value.favoredTone, label, 'divineView.favoredTone'),
      wrathfulTone: requireNonEmptyString(value.wrathfulTone, label, 'divineView.wrathfulTone'),
    };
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
    rejectUnknownKeys(value, ENTRY_KEYS, label);
    for (const key of ENTRY_KEYS) {
      if (!(key in value)) {
        throw new ContentError(`${label}: missing field "${key}"`);
      }
    }
  
    const id = requireNonEmptyString(value.id, label, 'id');
    const named = entryLabel(index, id);
  
    if (
      typeof value.categoryBitmask !== 'number' ||
      !Number.isInteger(value.categoryBitmask) ||
      value.categoryBitmask < 1 ||
      value.categoryBitmask > 15
    ) {
      throw new ContentError(`${named}: categoryBitmask must be an integer from 1 to 15`);
    }
  
    if (
      typeof value.affinity !== 'number' ||
      !Number.isInteger(value.affinity) ||
      value.affinity < -2 ||
      value.affinity > 2
    ) {
      throw new ContentError(`${named}: affinity must be an integer from -2 to 2`);
    }
  
    return {
      id,
      name: requireNonEmptyString(value.name, named, 'name'),
      categoryBitmask: value.categoryBitmask,
      affinity: value.affinity,
      searchTokens: requireStringArray(value.searchTokens, named, 'searchTokens'),
      scholarView: validateScholarView(value.scholarView, named),
      divineView: validateDivineView(value.divineView, named),
    };
  }
  
  function requireStringRecord(
    value: unknown,
    label: string,
    field: string,
  ): Record<string, string> {
    if (!isPlainObject(value)) {
      throw new ContentError(`${label}: ${field} must be an object`);
    }
    const result: Record<string, string> = {};
    for (const [key, item] of Object.entries(value)) {
      if (typeof item !== 'string') {
        throw new ContentError(`${label}: ${field}.${key} must be a string`);
      }
      result[key] = item;
    }
    return result;
  }
  
  function requireStringArrayRecord(
    value: unknown,
    label: string,
    field: string,
  ): Record<string, string[]> {
    if (!isPlainObject(value)) {
      throw new ContentError(`${label}: ${field} must be an object`);
    }
    const result: Record<string, string[]> = {};
    for (const [key, item] of Object.entries(value)) {
      if (!Array.isArray(item) || item.some((entry) => typeof entry !== 'string')) {
        throw new ContentError(`${label}: ${field}.${key} must be a list of strings`);
      }
      result[key] = item;
    }
    return result;
  }
  
  function validateMetadata(value: unknown): ContentMetadata {
    if (!isPlainObject(value)) {
      throw new ContentError('metadata must be an object');
    }
    // Extra keys are allowed so the metadata block can grow later without breaking.
    for (const key of ['domain', 'version', 'timeWindow', 'bitmaskDefinitions', 'transitionPrefixes']) {
      if (!(key in value)) {
        throw new ContentError(`metadata: missing field "${key}"`);
      }
    }
    return {
      domain: requireNonEmptyString(value.domain, 'metadata', 'domain'),
      version: requireNonEmptyString(value.version, 'metadata', 'version'),
      timeWindow: requireNonEmptyString(value.timeWindow, 'metadata', 'timeWindow'),
      bitmaskDefinitions: requireStringRecord(value.bitmaskDefinitions, 'metadata', 'bitmaskDefinitions'),
      transitionPrefixes: requireStringArrayRecord(
        value.transitionPrefixes,
        'metadata',
        'transitionPrefixes',
      ),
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
  