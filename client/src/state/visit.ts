/**
 * @module state/visit
 *
 * The visit's client-side state as a pure reducer, so it is easy to unit-test.
 * The server owns the game state; the client only keeps what it has been shown:
 * the transcript, the latest view (choices, progress, input mode), the facts
 * collected for the journal, and any error to show.
 */
import type { Fact, TurnResponse } from '@museum/shared';
import type { ChatMessage } from '../types/poseiden';

/** A request failure, already turned into what the visitor can do about it. */
export interface VisitError {
  message: string;
  /** Offer "Try again" (network blips, rate limits). */
  canRetry: boolean;
  /** The server no longer knows this visit: offer a new one. */
  needsNewVisit: boolean;
}

/** Everything the visit screen renders. */
export interface VisitState {
  /** `loading` while a request is in flight; the UI blocks new input meanwhile. */
  status: 'idle' | 'loading' | 'ready';
  /** The latest view from the server, or `null` before the first one arrives. */
  view: TurnResponse | null;
  /** The conversation so far, oldest first. */
  messages: ChatMessage[];
  /** Every fact shown this visit, once each, in the order first seen. */
  journal: Fact[];
  error: VisitError | null;
  /** Increases on every message, so ids stay unique. */
  nextId: number;
}

/** Things that can happen to the visit. */
export type VisitAction =
  /** A new visit (or a resumed one) is being fetched: clears the transcript. */
  | { type: 'reset' }
  /** A request was sent. `userText` adds the visitor's line to the transcript. */
  | { type: 'request'; userText?: string }
  /** A view arrived from the server. */
  | { type: 'response'; view: TurnResponse }
  /** The server's current view, fetched after a conflict: updates choices without a new message. */
  | { type: 'sync'; view: TurnResponse }
  /** The request failed. Removes the visitor's line it added, so it can be resent. */
  | { type: 'failure'; error: VisitError }
  | { type: 'dismissError' };

/** The state before anything has happened. */
export const initialVisitState: VisitState = {
  status: 'idle',
  view: null,
  messages: [],
  journal: [],
  error: null,
  nextId: 1,
};

/**
 * Adds facts to the journal, skipping any already there.
 *
 * @param journal - The facts collected so far.
 * @param facts - The facts from the latest view.
 * @returns The journal with the new facts appended.
 */
export function addToJournal(journal: Fact[], facts: Fact[]): Fact[] {
  const known = new Set(journal.map((f) => f.eventId));
  const fresh = facts.filter((f) => !known.has(f.eventId) && known.add(f.eventId));
  return fresh.length ? [...journal, ...fresh] : journal;
}

/**
 * Turns a view into the guide's message in the transcript.
 *
 * @param view - The view from the server.
 * @param id - The message id to use.
 */
function guideMessage(view: TurnResponse, id: number): ChatMessage {
  return {
    id: `m${id}`,
    sender: 'poseidon',
    text: view.reply.text,
    timestamp: String(view.turn),
    modeAtCreation: 'immersion',
    factKind: view.reply.factKind,
    label: view.reply.label,
    // The ending lists everything learned; it is shown on the ending card instead.
    facts: view.reply.kind === 'ending' ? [] : view.facts,
    list: view.list,
  };
}

/**
 * The visit reducer: `(state, action) → newState`, with no side effects.
 *
 * @param state - The current state.
 * @param action - What happened.
 * @returns The new state.
 */
export function visitReducer(state: VisitState, action: VisitAction): VisitState {
  switch (action.type) {
    case 'reset':
      return { ...initialVisitState, status: 'loading', nextId: state.nextId };

    case 'request': {
      if (action.userText === undefined) return { ...state, status: 'loading', error: null };
      const userMessage: ChatMessage = {
        id: `m${state.nextId}`,
        sender: 'user',
        text: action.userText,
        timestamp: String(state.view?.turn ?? 0),
        modeAtCreation: 'immersion',
      };
      return {
        ...state,
        status: 'loading',
        error: null,
        messages: [...state.messages, userMessage],
        nextId: state.nextId + 1,
      };
    }

    case 'response':
      return {
        ...state,
        status: 'ready',
        view: action.view,
        messages: [...state.messages, guideMessage(action.view, state.nextId)],
        journal: addToJournal(state.journal, action.view.facts),
        error: null,
        nextId: state.nextId + 1,
      };

    case 'sync':
      return { ...state, view: action.view };

    case 'failure': {
      const last = state.messages.at(-1);
      const unsent = last?.sender === 'user';
      return {
        ...state,
        status: state.view ? 'ready' : 'idle',
        messages: unsent ? state.messages.slice(0, -1) : state.messages,
        error: action.error,
      };
    }

    case 'dismissError':
      return { ...state, error: null };
  }
}
