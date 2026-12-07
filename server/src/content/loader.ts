/**
 * @module content/loader
 *
 * Loads and validates the changing sea room's content (spec §12) at startup. Every file is
 * checked with its Zod schema, then the files are checked against each other (node event ids
 * exist, exhibit entries are real nodes, every exhibit has three quiz questions…). Any problem
 * throws a {@link ContentError} that names the file and the field, so bad content stops the
 * server before it serves a visitor.
 *
 * `validateContent` is pure (it takes already-parsed JSON); `loadContent` adds the file reading.
 */
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import type { z } from 'zod';
import { eventsFileSchema, type Fact } from './schemas/fact.js';
import { nodesFileSchema, type DialogueNode } from './schemas/node.js';
import { RETOLD_FIELDS, retellingsFileSchema, type Retelling } from './schemas/retelling.js';
import {
  exhibitsFileSchema,
  guideFileSchema,
  lexiconFileSchema,
  quizFileSchema,
  templatesFileSchema,
  type Exhibit,
  type Guide,
  type Lexicon,
  type QuizQuestion,
  type Templates,
} from './schemas/room.js';

/** The room's content files, by key. */
export const CONTENT_FILES = {
  events: 'events.generated.json',
  nodes: 'nodes.json',
  exhibits: 'exhibits.json',
  quiz: 'quiz.json',
  templates: 'templates.json',
  lexicon: 'lexicon.json',
  guide: 'guide.json',
  retellings: 'retellings.json',
} as const;

/** A content file key. */
export type ContentFileKey = keyof typeof CONTENT_FILES;

/** Parsed JSON of every content file, before validation. */
export type RawContent = Record<ContentFileKey, unknown>;

/** The default content folder: `server/content/changing-sea/`. */
export const DEFAULT_CONTENT_DIR = fileURLToPath(
  new URL('../../content/changing-sea/', import.meta.url),
);

/** The id of the room's gallery, used in every node's `gallery`. */
export const GALLERY_ID = 'changing-sea';

/** All of the room's content, validated, with lookup maps. */
export interface ChangingSeaContent {
  guide: Guide;
  events: Fact[];
  eventsById: ReadonlyMap<string, Fact>;
  nodes: DialogueNode[];
  nodesById: ReadonlyMap<string, DialogueNode>;
  exhibits: Exhibit[];
  quiz: QuizQuestion[];
  templates: Templates;
  lexicon: Lexicon;
  /** Spoken retellings by event id (D29); events without one use the spoken templates. */
  retellings: Readonly<Record<string, Retelling>>;
}

/** One problem in one content file. */
export interface ContentProblem {
  file: string;
  /** Field path, e.g. `questions[4].correct`; empty for the whole file. */
  path: string;
  message: string;
}

/** Content failed validation. `problems` lists each one; the message shows them all. */
export class ContentError extends Error {
  /** @param problems - Every problem found. */
  constructor(public readonly problems: ContentProblem[]) {
    super(
      `Invalid changing-sea content (${problems.length} problem${problems.length === 1 ? '' : 's'}):\n` +
        problems
          .map((p) => `  - ${p.file}${p.path ? ` → ${p.path}` : ''}: ${p.message}`)
          .join('\n'),
    );
    this.name = 'ContentError';
  }
}

/**
 * Formats a Zod issue path the way people write it: `questions[4].options.a`.
 *
 * @param path - A Zod issue path.
 * @returns The path as text.
 */
export function formatPath(path: readonly PropertyKey[]): string {
  return path
    .map((part, i) =>
      typeof part === 'number' ? `[${part}]` : `${i === 0 ? '' : '.'}${String(part)}`,
    )
    .join('');
}

/**
 * Validates one file against its schema, collecting problems.
 *
 * @returns The parsed value, or `undefined` if it failed (problems were added).
 */
function check<S extends z.ZodType>(
  schema: S,
  key: ContentFileKey,
  value: unknown,
  problems: ContentProblem[],
): z.infer<S> | undefined {
  const result = schema.safeParse(value);
  if (result.success) return result.data;
  for (const issue of result.error.issues) {
    problems.push({
      file: CONTENT_FILES[key],
      path: formatPath(issue.path),
      message: issue.message,
    });
  }
  return undefined;
}

/**
 * Validates every content file and the links between them.
 *
 * @param raw - The parsed JSON of each file.
 * @returns The validated content with lookup maps.
 * @throws {ContentError} Listing every problem, each with its file and field.
 */
export function validateContent(raw: RawContent): ChangingSeaContent {
  const problems: ContentProblem[] = [];
  const eventsFile = check(eventsFileSchema, 'events', raw.events, problems);
  const nodesFile = check(nodesFileSchema, 'nodes', raw.nodes, problems);
  const exhibitsFile = check(exhibitsFileSchema, 'exhibits', raw.exhibits, problems);
  const quizFile = check(quizFileSchema, 'quiz', raw.quiz, problems);
  const templates = check(templatesFileSchema, 'templates', raw.templates, problems);
  const lexicon = check(lexiconFileSchema, 'lexicon', raw.lexicon, problems);
  const guide = check(guideFileSchema, 'guide', raw.guide, problems);
  const retellingsFile = check(retellingsFileSchema, 'retellings', raw.retellings, problems);

  if (
    !eventsFile ||
    !nodesFile ||
    !exhibitsFile ||
    !quizFile ||
    !templates ||
    !lexicon ||
    !guide ||
    !retellingsFile
  ) {
    throw new ContentError(problems);
  }

  const add = (key: ContentFileKey, path: string, message: string): void => {
    problems.push({ file: CONTENT_FILES[key], path, message });
  };

  const eventsById = new Map<string, Fact>();
  eventsFile.events.forEach((event, i) => {
    if (eventsById.has(event.eventId))
      add('events', `events[${i}].eventId`, `duplicate id ${event.eventId}`);
    eventsById.set(event.eventId, event);
  });

  const nodesById = new Map<string, DialogueNode>();
  nodesFile.nodes.forEach((node, i) => {
    const at = `nodes[${i}]`;
    if (nodesById.has(node.id)) add('nodes', `${at}.id`, `duplicate node id ${node.id}`);
    nodesById.set(node.id, node);
    if (node.speaker !== guide.id) {
      add('nodes', `${at}.speaker`, `is "${node.speaker}" but guide.json id is "${guide.id}"`);
    }
    if (node.gallery !== GALLERY_ID) {
      add('nodes', `${at}.gallery`, `must be "${GALLERY_ID}", got "${node.gallery}"`);
    }
    if (node.eventId && !eventsById.has(node.eventId)) {
      add('nodes', `${at}.eventId`, `no event with id ${node.eventId} in events.generated.json`);
    }
  });
  for (const id of ['cs.intro', 'cs.hub']) {
    if (!nodesById.has(id)) add('nodes', 'nodes', `missing the ${id} node`);
  }

  const exhibitIds = new Set<string>();
  exhibitsFile.exhibits.forEach((exhibit, i) => {
    const at = `exhibits[${i}]`;
    if (exhibitIds.has(exhibit.id))
      add('exhibits', `${at}.id`, `duplicate exhibit id ${exhibit.id}`);
    exhibitIds.add(exhibit.id);
    exhibit.entries.forEach((nodeId, n) => {
      const expected = `cs.${exhibit.id}.${n + 1}`;
      if (nodeId !== expected) add('exhibits', `${at}.entries[${n}]`, `must be "${expected}"`);
      const node = nodesById.get(nodeId);
      if (!node) add('exhibits', `${at}.entries[${n}]`, `no node with id ${nodeId} in nodes.json`);
      else if (!node.eventId)
        add('exhibits', `${at}.entries[${n}]`, `node ${nodeId} has no eventId`);
    });
  });

  const questionIds = new Set<string>();
  quizFile.questions.forEach((q, i) => {
    const at = `questions[${i}]`;
    if (questionIds.has(q.id)) add('quiz', `${at}.id`, `duplicate question id ${q.id}`);
    questionIds.add(q.id);
    if (!exhibitIds.has(q.exhibitId)) add('quiz', `${at}.exhibitId`, `no exhibit ${q.exhibitId}`);
    if (q.id !== `q.${q.exhibitId}.${q.entry}`) {
      add('quiz', `${at}.id`, `must be "q.${q.exhibitId}.${q.entry}" to match exhibitId and entry`);
    }
  });
  for (const id of exhibitIds) {
    for (const n of [1, 2, 3]) {
      if (!questionIds.has(`q.${id}.${n}`))
        add('quiz', 'questions', `missing question q.${id}.${n}`);
    }
  }

  // A retelling must match its event layer for layer, so a follow-up never speaks a layer the
  // records don't have, and never skips one they do (D29).
  for (const [eventId, retelling] of Object.entries(retellingsFile.retellings)) {
    const at = `retellings.${eventId}`;
    const fact = eventsById.get(eventId);
    if (!fact) {
      add('retellings', at, `no event with id ${eventId} in events.generated.json`);
      continue;
    }
    for (const field of RETOLD_FIELDS) {
      const has = fact[field] !== null;
      const told = retelling[field] !== undefined;
      if (told && !has) add('retellings', `${at}.${field}`, `the event has no ${field}`);
      if (has && !told) add('retellings', `${at}.${field}`, `missing (the event has a ${field})`);
    }
  }

  if (problems.length > 0) throw new ContentError(problems);

  return {
    guide,
    events: eventsFile.events,
    eventsById,
    nodes: nodesFile.nodes,
    nodesById,
    exhibits: exhibitsFile.exhibits,
    quiz: quizFile.questions,
    templates,
    lexicon,
    retellings: retellingsFile.retellings,
  };
}

/**
 * Reads every content file as JSON.
 *
 * @param dir - The content folder.
 * @returns The parsed JSON of each file.
 * @throws {ContentError} If a file is missing or isn't valid JSON.
 */
export function readRawContent(dir: string = DEFAULT_CONTENT_DIR): RawContent {
  const problems: ContentProblem[] = [];
  const raw: Partial<RawContent> = {};
  for (const [key, file] of Object.entries(CONTENT_FILES) as [ContentFileKey, string][]) {
    try {
      raw[key] = JSON.parse(readFileSync(`${dir.replace(/\/?$/, '/')}${file}`, 'utf8'));
    } catch (error) {
      const message =
        error instanceof SyntaxError
          ? `is not valid JSON: ${error.message}`
          : `could not be read: ${(error as Error).message}`;
      problems.push({ file, path: '', message });
    }
  }
  if (problems.length > 0) throw new ContentError(problems);
  return raw as RawContent;
}

/**
 * Reads and validates the room's content. Call once at startup.
 *
 * @param dir - The content folder (default `server/content/changing-sea/`).
 * @returns The validated content.
 * @throws {ContentError} Naming the file and field of every problem.
 */
export function loadContent(dir: string = DEFAULT_CONTENT_DIR): ChangingSeaContent {
  return validateContent(readRawContent(dir));
}
