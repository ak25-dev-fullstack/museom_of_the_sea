/**
 * @module @museum/shared
 *
 * Types shared by the client and the server. Only the *shapes that cross the
 * network* belong here (API requests and responses). Content types, such as
 * dialogue nodes, belong to the server, because the client never receives
 * the full dialogue graph.
 *
 * The session and turn types follow the changing sea spec
 * (`docs/rooms/changing-sea/CONVERSATION_SPEC.md` §13.2–13.3).
 */

/** Response body of `GET /api/health`. */
export interface HealthResponse {
  status: 'ok';
  /** Server uptime in seconds. */
  uptime: number;
}

/** Body of every error response sent by the API. */
export interface ApiErrorBody {
  error: {
    /** Machine-readable code, e.g. `NOT_FOUND` or `VALIDATION_ERROR`. */
    code: string;
    /** Human-readable message that is safe to show to the user. */
    message: string;
    /** Optional extra detail, e.g. which fields failed validation. */
    details?: unknown;
  };
}

// ---- Requests (spec §13.2) ----

/** Body of `POST /api/sessions`: start a visit. */
export interface StartSessionRequest {
  room: 'changing-sea';
  /** Fixes the wording picks (§12.4). 0..2147483647; random when omitted. */
  seed?: number;
}

/** A clicked choice. `choiceId` uses only `a–z`, `0–9`, `.` and `-`. */
export interface ChoiceTurnRequest {
  type: 'choice';
  choiceId: string;
}

/** A typed message, 1–300 characters after trimming. */
export interface TextTurnRequest {
  type: 'text';
  text: string;
}

/** Body of `POST /api/sessions/:id/turns`. */
export type TurnRequest = ChoiceTurnRequest | TextTurnRequest;

/** Body of `POST /api/sessions/:id/choices` (a thin alias of a choice turn). */
export interface ChoiceRequest {
  choiceId: string;
}

// ---- Response (spec §13.3) ----

/** What kind of reply the guide gave. */
export type ReplyKind =
  | 'intro'
  | 'hub'
  | 'exhibit'
  | 'answer'
  | 'alreadyTold'
  /** One more layer about the last event told: "tell me more", "why?" (D25). */
  | 'followUp'
  | 'noMatch'
  | 'clarify'
  | 'meta'
  | 'offTopic'
  | 'rude'
  | 'flood'
  | 'repent'
  | 'noNeed'
  | 'quiz'
  | 'quizResult'
  | 'list'
  | 'ending'
  | 'aiAnswer';

/** Where a fact comes from. */
export interface Source {
  publisher: string;
  url: string;
  type: string;
}

/** One climate event, copied word for word from the research data. */
export interface Fact {
  /** e.g. `CL-2020-058` */
  eventId: string;
  event: string;
  year: number;
  /** Free text, never parsed. */
  date: string;
  category: string;
  region: string;
  location: string;
  oceanLink: boolean;
  whatHappened: string;
  humanImpact: string | null;
  /** "Climate link (as stated by source)"; `null` when the source states none. */
  climateLink: string | null;
  notes: string | null;
  /** Source 1, plus Source 2 when there is one. */
  sources: Source[];
}

/** The visitor's mood, shown as a word instead of a number (D12). */
export type FavourBand = 'warm' | 'neutral' | 'cold' | 'stormy';

/** A screen effect that started on this turn. */
export type Effect = 'flood' | 'calm' | 'token';

/** A button the visitor can click. */
export interface ChoiceView {
  id: string;
  label: string;
}

/** One exhibit's progress, for the hub and the progress bar. */
export interface ExhibitProgress {
  id: string;
  title: string;
  entriesSeen: 0 | 1 | 2 | 3;
  token: boolean;
}

/** Everything the client receives each turn (the "view"). Never the dialogue graph. */
export interface TurnResponse {
  sessionId: string;
  status: 'active' | 'flooded' | 'ended';
  /** Successful turns so far; 0 right after the start. */
  turn: number;
  reply: {
    kind: ReplyKind;
    /** The guide's id. */
    speaker: string;
    text: string;
    /** `history` when facts are shown, `myth` for the intro, otherwise `null`. */
    factKind: 'history' | 'myth' | null;
    /** `AI, unverified` on an `aiAnswer`, otherwise `null`. */
    label: string | null;
  };
  facts: Fact[];
  /** List replies only. */
  list: null | { total: number; items: { eventId: string; event: string; year: number }[] };
  choices: ChoiceView[];
  /** Example questions the client can offer. */
  suggestions: string[];
  input: { mode: 'both' | 'none'; maxLength: 300 };
  quiz: null | { exhibitId: string; questionNumber: 1 | 2 | 3; of: 3; paused: boolean };
  progress: {
    exhibits: ExhibitProgress[];
    /** 0..5 */
    tokens: number;
    favourBand: FavourBand;
  };
  effects: Effect[];
  /** `tokens` lists the exhibit ids whose token the visitor holds. */
  ending: null | { id: string; title: string; tokens: string[] };
}
