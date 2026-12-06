/**
 * @module engine/types
 *
 * The types the conversation engine works with: the visit state the server keeps (spec §4), the
 * input of one turn (§5), and the result of a turn. The engine reads the room content as
 * {@link EngineContent}, which is the validated content from `content/loader.ts`; it never reads
 * files itself.
 */
import type { TurnResponse } from '@museum/shared';
import type { ChangingSeaContent } from '../content/loader.js';

/** The validated room content, passed into every engine call. */
export type EngineContent = ChangingSeaContent;

/** The changing sea room's ending ids (§10). */
export type EndingId = 'keeper-of-the-tides' | 'student-of-the-sea' | 'landlubber';

/** A quiz in progress (§9). */
export interface QuizState {
  exhibitId: string;
  /** The question now being asked. */
  questionIndex: 0 | 1 | 2;
  /** `true` = correct, one per answered question. */
  answers: boolean[];
}

/** Everything the server keeps about one visit (spec §4). */
export interface VisitState {
  // Shared with the museum (root CLAUDE.md).
  /** e.g. `cs.intro`, `cs.hub`, `cs.warming-waters.2` */
  currentNodeId: string;
  /** Whole number, −10..+10, starts at 0. */
  favour: number;
  flags: { flooded: boolean } & Record<string, boolean>;
  /** Facts learned, including tokens (`token:<exhibitId>`). */
  knowledge: string[];
  /** Node ids, in first-visit order, no duplicates. */
  visited: string[];

  // This room only.
  changingSea: {
    status: 'active' | 'ended';
    /** Event ids shown this visit, in order, no duplicates. */
    told: string[];
    /** Exhibit ids whose quiz was failed and need an entry re-read. */
    review: string[];
    quiz: QuizState | null;
    endingId: EndingId | null;
    /**
     * The event a follow-up ("tell me more", "why?") refers to: the last event told, or `null`
     * before any (§6.7, D25).
     */
    focus: string | null;
    /**
     * How many layers of each event have been shown (1–4), so a follow-up never repeats text:
     * 1 what happened, 2 human impact, 3 climate link, 4 notes and a related event. Exhibit
     * entries and a wrong quiz answer's fact show layers 1–3 at once.
     */
    depth: Record<string, number>;
  };

  // Bookkeeping.
  /** Fixes the wording picks (§12.4). */
  seed: number;
  /** Successful turns so far; 0 after the start. */
  turn: number;
  /** The view last sent, returned by `GET /api/sessions/:id`. */
  lastView: TurnResponse;
}

/** One visitor input (§5). */
export type TurnInput = { type: 'choice'; choiceId: string } | { type: 'text'; text: string };

/** Why a turn was refused. The service maps these to HTTP errors (§13.4). */
export type TurnRefusal =
  /** The choice is not in the last view (409). */
  | 'CHOICE_NOT_AVAILABLE'
  /** The visit has ended (409). */
  | 'VISIT_ENDED';

/** The result of one turn: a new state and view, or a refusal that changes nothing. */
export type TurnResult =
  { ok: true; state: VisitState; response: TurnResponse } | { ok: false; refusal: TurnRefusal };
