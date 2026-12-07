/**
 * @module content/schemas/room
 *
 * Zod schemas for the changing sea room's hand-written content files (spec §12): `guide.json`,
 * `exhibits.json`, `quiz.json`, `templates.json` and `lexicon.json`. (`nodes.json` uses the
 * shared node schema in `./node.ts`; `events.generated.json` uses `./fact.ts`.)
 *
 * Every object is strict, so a misspelt key is an error rather than silently ignored.
 */
import { z } from 'zod';
import { CATEGORIES, categorySchema } from '../categories.js';
import { isNormalised } from '../../engine/normalise.js';
import { lineSchema, linesSchema } from './line.js';

const slug = z
  .string()
  .regex(/^[a-z0-9]+(-[a-z0-9]+)*$/, 'must be a lowercase slug like ice-poles');

// ---- guide.json ----

/** `guide.json`: who the guide is. The only place the figure is named (spec §12). */
export const guideFileSchema = z.strictObject({
  /** Sent as `reply.speaker`, e.g. `poseidon`. */
  id: slug,
  /** Display name, filled into `{guideName}`. */
  name: z.string().min(1),
});

// ---- exhibits.json ----

/** One exhibit: three curated entries and the categories used for exhibit context (§6.6). */
export const exhibitSchema = z.strictObject({
  id: slug,
  title: z.string().min(1),
  /** Entry node ids, in order: `cs.<id>.1`, `.2`, `.3`. */
  entries: z.tuple([z.string(), z.string(), z.string()]),
  categories: z.array(categorySchema).min(1),
});

/** `exhibits.json`. */
export const exhibitsFileSchema = z.strictObject({ exhibits: z.array(exhibitSchema).min(1) });

// ---- quiz.json ----

/** One quiz question (spec §9.1). Option ids are `<id>.a`, `<id>.b`, `<id>.c`. */
export const quizQuestionSchema = z.strictObject({
  /** e.g. `q.warming-waters.1` */
  id: z.string().regex(/^q\.[a-z0-9-]+\.[1-3]$/, 'must look like q.<exhibit>.<1-3>'),
  exhibitId: slug,
  /** Which entry (1–3) the question is about; its fact is shown after a wrong answer. */
  entry: z.union([z.literal(1), z.literal(2), z.literal(3)]),
  question: z.string().min(1),
  options: z.strictObject({ a: z.string().min(1), b: z.string().min(1), c: z.string().min(1) }),
  correct: z.enum(['a', 'b', 'c']),
});

/** `quiz.json`. */
export const quizFileSchema = z.strictObject({ questions: z.array(quizQuestionSchema).min(1) });

// ---- templates.json ----

/** Guide lines by reply kind. Each list holds equivalent lines; the seed picks one (§12.4). */
export const repliesSchema = z.strictObject({
  alreadyTold: linesSchema(),
  noMatch: linesSchema(),
  clarify: linesSchema(),
  meta: linesSchema(['guideName']),
  offTopic: linesSchema(),
  rude: linesSchema(),
  /** The turn the flood starts. */
  flood: linesSchema(),
  /** Any further input while flooded. */
  stillFlooded: linesSchema(),
  repent: linesSchema(),
  noNeed: linesSchema(),
  /** List reply opening; `{total}` is the count, `{items}` the names joined with "; ". */
  list: linesSchema(['total', 'items']),
  /** Added when more than 8 match; `{more}` is total − 8. */
  listMore: linesSchema(['more']),
  quizStart: linesSchema(),
  quizCorrect: linesSchema(),
  quizWrong: linesSchema(),
  quizPass: linesSchema(),
  quizFail: linesSchema(),
  quizStop: linesSchema(),
  /** Small talk (D28), one list per `lexicon.smallTalk` group. Sent as reply kind `meta`. */
  smallTalk: z.strictObject({
    greeting: linesSchema(['guideName']),
    howAreYou: linesSchema(['guideName']),
    thanks: linesSchema(['guideName']),
    bye: linesSchema(['guideName']),
    ack: linesSchema(['guideName']),
  }),
});

/** An ending's title and its closing lines. */
const endingSchema = z.strictObject({ title: z.string().min(1), text: linesSchema() });

/** `templates.json`. */
export const templatesFileSchema = z.strictObject({
  replies: repliesSchema,
  /** Button labels for the fixed choices (exhibit choices use the exhibit titles). */
  labels: z.strictObject({
    next: lineSchema(),
    hub: lineSchema(),
    leave: lineSchema(),
    quizStart: lineSchema(),
    quizStop: lineSchema(),
    apologise: lineSchema(),
  }),
  /** Answer openers, by event category: every one of the 17 categories needs lines. */
  openers: z.record(categorySchema, linesSchema()),
  /**
   * Layer 1 of an event with no retelling (D29): `{event}` is its name, `{when}` its date said as
   * speech, `{whatHappened}` the source's text, exactly. Every line must use all three.
   */
  layer1: linesSchema(['event', 'when', 'whatHappened']).refine(
    (lines) =>
      lines.every((l) => ['{event}', '{when}', '{whatHappened}'].every((p) => l.includes(p))),
    { message: 'every layer1 line must use {event}, {when} and {whatHappened}' },
  ),
  /** Put before Human impact (§11.1); spoken, never a citation (D29). */
  impactLead: linesSchema(),
  /** Put before Climate link, used only when it is filled (§11.1); spoken, never a citation. */
  causeLead: linesSchema(),
  /** Put before an event's Notes, in the fourth follow-up layer (§6.7). */
  notesLead: linesSchema(),
  /** Offers the related event in the fourth follow-up layer; `{event}` is its name (§6.7). */
  relatedLead: linesSchema(['event']),
  /** Farewell on leaving, by favour band (the visitor can't leave while stormy). */
  farewell: z.strictObject({ warm: linesSchema(), neutral: linesSchema(), cold: linesSchema() }),
  endings: z.strictObject({
    'keeper-of-the-tides': endingSchema,
    'student-of-the-sea': endingSchema,
    landlubber: endingSchema,
  }),
  /** Example questions for meta, offTopic and noMatch replies. Each must get an answer or list. */
  suggestions: z.array(lineSchema()).min(3),
});

// ---- lexicon.json ----

const term = z.string().refine(isNormalised, {
  message: 'must be stored normalised (lowercase a–z, 0–9, single spaces; spec §6.1)',
});

/** A list of distinct normalised terms. */
const terms = z
  .array(term)
  .min(1)
  .refine((list) => new Set(list).size === list.length, { message: 'has a duplicate term' });

/** `lexicon.json`: the word lists of spec §12.2. */
export const lexiconFileSchema = z.strictObject({
  rude: terms,
  repent: terms,
  meta: terms,
  count: terms,
  stop: terms,
  topic: terms,
  /** Follow-up phrases: "tell me more", "why"… (§6.7, D25). */
  followUp: terms,
  /** "Another one" phrases: tell the related event (§6.7, D25). */
  another: terms,
  /** Sea and climate words the records don't filter on: a hit is `noMatch`, not off-topic (D26). */
  domain: terms,
  /**
   * Small talk (D28): text made only of these phrases and stop words gets a short `meta` reply
   * from the matching group's lines, at no favour cost.
   */
  smallTalk: z.strictObject({
    greeting: terms,
    howAreYou: terms,
    thanks: terms,
    bye: terms,
    ack: terms,
  }),
  synonyms: z
    .array(
      z.strictObject({
        phrases: terms,
        categories: z.array(categorySchema).min(1),
      }),
    )
    .min(1),
});

/** The guide. */
export type Guide = z.infer<typeof guideFileSchema>;
/** One exhibit. */
export type Exhibit = z.infer<typeof exhibitSchema>;
/** One quiz question. */
export type QuizQuestion = z.infer<typeof quizQuestionSchema>;
/** The templates file. */
export type Templates = z.infer<typeof templatesFileSchema>;
/** The lexicon file. */
export type Lexicon = z.infer<typeof lexiconFileSchema>;

/** Re-exported so content checks can list every category. */
export { CATEGORIES };
