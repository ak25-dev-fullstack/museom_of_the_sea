/**
 * @module engine/classify
 *
 * Classifies typed text into exactly one input kind (spec §5), and turns a list or climate
 * question into a decision about which events to tell (§6). Text only; choices are handled in
 * `engine/turn.ts`.
 *
 * Order (§5): rude → repent → follow-up → another → small talk → list question → climate
 * question → domain → meta → off-topic, with `clarify` for text that is empty after normalising. A typed quiz answer
 * (D27) is checked by `takeTurn` between repent and follow-up, because only it knows whether a
 * quiz is in progress.
 */
import type { Fact } from '../content/schemas/fact.js';
import {
  extractFilters,
  isAnother,
  isClimateQuestion,
  isFollowUp,
  smallTalkGroup,
  stripCountPhrases,
  type Filters,
  type SmallTalkGroup,
} from './filters.js';
import { containsTerm, normalise } from './normalise.js';
import { listEvents, pickEvent, type PickContext } from './pick.js';
import type { EngineContent } from './types.js';

export {
  extractFilters,
  isClimateQuestion,
  nameTextOf,
  onlyTopicAndUnknown,
  type Filters,
} from './filters.js';

/** The kind of a typed input. */
export type TextKind =
  | 'clarify'
  | 'rude'
  | 'repent'
  /** "tell me more", "why?"… about the last event told (§6.7). */
  | 'followUp'
  /** "another one": the event related to the last one told (§6.7). */
  | 'another'
  /** Greetings, "how are you", thanks, goodbye, "ok" alone: a short `meta` reply (D28). */
  | 'smallTalk'
  | 'list'
  | 'climate'
  /** A sea or climate word the records don't cover ("sharks"): `noMatch`, not off-topic (D26). */
  | 'domain'
  | 'meta'
  | 'offTopic';

/** What {@link classifyText} found. */
export interface TextAnalysis {
  kind: TextKind;
  /** The normalised text. */
  text: string;
  /** Filters, for `list` (count phrase removed, no exact name) and `climate` questions. */
  filters: Filters | null;
  /** The small-talk group, for `smallTalk` only (D28). */
  smallTalk?: SmallTalkGroup;
}

/**
 * Classifies typed text into exactly one kind (§5).
 *
 * @example classifyText(content, 'How many storms were there in 2020?').kind === 'list'
 * @example classifyText(content, 'What can you tell me about storms?').kind === 'climate'
 * @param content - The room content (lexicon and events).
 * @param raw - The text as typed (already validated: 1–300 characters).
 * @returns The kind, the normalised text and, for list and climate questions, the filters.
 */
export function classifyText(content: EngineContent, raw: string): TextAnalysis {
  const { lexicon } = content;
  const text = normalise(raw);
  if (text === '') return { kind: 'clarify', text, filters: null };

  const has = (terms: readonly string[]): boolean => terms.some((t) => containsTerm(text, t));
  if (has(lexicon.rude)) return { kind: 'rude', text, filters: null };
  if (has(lexicon.repent)) return { kind: 'repent', text, filters: null };
  if (isFollowUp(content, text)) return { kind: 'followUp', text, filters: null };
  if (isAnother(content, text)) return { kind: 'another', text, filters: null };
  // Before list and climate questions, so a word like "great" is never taken for a known word.
  const group = smallTalkGroup(content, text);
  if (group) return { kind: 'smallTalk', text, filters: null, smallTalk: group };

  // A list question: a count phrase, and a climate question once it is removed (§6.5 rule 1).
  const { counted, rest } = stripCountPhrases(content, text);
  if (counted) {
    const filters = extractFilters(content, rest, false);
    if (isClimateQuestion(filters)) return { kind: 'list', text, filters };
  }

  const filters = extractFilters(content, text);
  if (isClimateQuestion(filters)) return { kind: 'climate', text, filters };
  if (has(lexicon.domain)) return { kind: 'domain', text, filters: null };
  if (has(lexicon.meta)) return { kind: 'meta', text, filters: null };
  return { kind: 'offTopic', text, filters: null };
}

/** What a typed question leads to (§6.3–6.5), before any wording is chosen. */
export type QuestionMatch =
  | { kind: 'answer' | 'alreadyTold'; fact: Fact }
  | { kind: 'list'; total: number; items: Fact[] }
  | { kind: 'noMatch' }
  /** Not a list or climate question: the text is one of the other kinds. */
  | {
      kind: 'notQuestion';
      textKind: Exclude<TextKind, 'list' | 'climate' | 'domain'>;
      /** The small-talk group, when `textKind` is `smallTalk`. */
      smallTalk?: SmallTalkGroup;
    };

/**
 * Classifies typed text and, for a list or climate question, picks the events (§5, §6). This is
 * the engine's matcher: `takeTurn` and the §12.3 suggestions check both use it.
 *
 * @example matchQuestion(content, 'What hurricanes happened in 2020?', { told: [], exhibitId: null })
 *   → { kind: 'answer', fact: CL-2020-058 }
 * @param content - The room content.
 * @param raw - The text as typed.
 * @param context - Told events and exhibit context.
 * @returns The decision.
 */
export function matchQuestion(
  content: EngineContent,
  raw: string,
  context: PickContext,
): QuestionMatch {
  const analysis = classifyText(content, raw);
  if (analysis.kind === 'list' && analysis.filters) {
    return listEvents(content, analysis.filters, context.exhibitId);
  }
  if (analysis.kind === 'climate' && analysis.filters) {
    return pickEvent(content, analysis.filters, context);
  }
  // A sea or climate word with nothing in the records to match it (D26).
  if (analysis.kind === 'domain') return { kind: 'noMatch' };
  return {
    kind: 'notQuestion',
    textKind: analysis.kind as Exclude<TextKind, 'list' | 'climate' | 'domain'>,
    ...(analysis.smallTalk ? { smallTalk: analysis.smallTalk } : {}),
  };
}
