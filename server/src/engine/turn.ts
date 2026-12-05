/**
 * @module engine/turn
 *
 * The engine's entry points: start a visit, take one turn, and rebuild the view for a state.
 * Pure functions: `(content, state, input) → { state, response }`. They never mutate their
 * input, read files, use the clock or call `Math.random` (wording comes from a seeded picker).
 *
 * Built so far (walking skeleton): intro, hub, exhibit entries (`exhibit.*`, `next`, `hub`),
 * `leave` and the ending, choice availability, and typed text classified into its kind with
 * `clarify`, `meta` and `offTopic` replies. Other kinds (rude, repent, list and climate
 * questions) get a temporary `meta` reply until their engine slices land; quiz, `hear.*` and
 * `apologise` choices are refused as `NOT_IMPLEMENTED`.
 */
import type { Fact } from '../content/schemas/fact.js';
import { classifyText } from './classify.js';
import { createPicker, type Picker } from './random.js';
import type { EndingId, EngineContent, TurnInput, TurnResult, VisitState } from './types.js';
import {
  buildResponse,
  entryOf,
  factText,
  favourBand,
  fill,
  hasToken,
  nodeText,
  SUGGESTION_COUNT,
  type ReplyParts,
} from './view.js';

/** Favour changes (§8). All mood numbers will live here (`moodConfig`). */
export const moodConfig = {
  min: -10,
  max: 10,
  offTopic: -1,
} as const;

/** The node every visit starts at. */
export const INTRO_NODE = 'cs.intro';
/** The hub node. */
export const HUB_NODE = 'cs.hub';

/**
 * The state a new visit starts in (§4; `examples/README.md` "setup").
 *
 * @param seed - The session's seed.
 * @returns The start state without `lastView` (built by {@link startVisit}).
 */
export function startState(seed: number): Omit<VisitState, 'lastView'> {
  return {
    currentNodeId: INTRO_NODE,
    favour: 0,
    flags: { flooded: false },
    knowledge: [],
    visited: [INTRO_NODE],
    changingSea: { status: 'active', told: [], review: [], quiz: null, endingId: null },
    seed,
    turn: 0,
  };
}

/** Keeps favour a whole number within −10..+10 (§4 rule "state"). */
function clampFavour(favour: number): number {
  return Math.max(moodConfig.min, Math.min(moodConfig.max, Math.round(favour)));
}

/** Adds an item to a list unless it is already there (first-visit order, no duplicates). */
function addOnce(list: string[], item: string): string[] {
  return list.includes(item) ? list : [...list, item];
}

/** A few suggested questions, picked by the seed. */
function suggestions(content: EngineContent, picker: Picker): string[] {
  return picker.sample(content.templates.suggestions, SUGGESTION_COUNT);
}

/** The event an entry node tells. */
function factOf(content: EngineContent, nodeId: string): Fact {
  const eventId = content.nodesById.get(nodeId)?.eventId;
  const fact = eventId ? content.eventsById.get(eventId) : undefined;
  if (!fact) throw new Error(`Node ${nodeId} has no event (content should have caught this)`);
  return fact;
}

/** The ending the visitor has earned, by tokens held (§10). */
function endingFor(content: EngineContent, state: VisitState): EndingId {
  const tokens = content.exhibits.filter((x) => hasToken(state, x.id)).length;
  if (tokens >= 5) return 'keeper-of-the-tides';
  if (tokens >= 2) return 'student-of-the-sea';
  return 'landlubber';
}

/**
 * The reply for standing at the current node: the intro, the hub, an exhibit entry or the ending.
 *
 * @param content - The room content.
 * @param state - The visit state.
 * @param picker - The turn's seeded picker.
 * @returns The reply parts.
 */
function nodeReply(content: EngineContent, state: VisitState, picker: Picker): ReplyParts {
  if (state.changingSea.status === 'ended') return endingReply(content, state, picker);
  const node = content.nodesById.get(state.currentNodeId);
  if (!node) throw new Error(`Unknown node ${state.currentNodeId}`);
  if (state.currentNodeId === INTRO_NODE) {
    return {
      kind: 'intro',
      text: nodeText(content, node, state),
      suggestions: suggestions(content, picker),
    };
  }
  if (state.currentNodeId === HUB_NODE) {
    return {
      kind: 'hub',
      text: nodeText(content, node, state),
      suggestions: suggestions(content, picker),
    };
  }
  const fact = factOf(content, node.id);
  return {
    kind: 'exhibit',
    text: factText(content, fact, nodeText(content, node, state), picker),
    facts: [fact],
  };
}

/** The ending reply (§10): farewell by favour band, the ending, and every event told. */
function endingReply(content: EngineContent, state: VisitState, picker: Picker): ReplyParts {
  const { templates } = content;
  const endingId = state.changingSea.endingId ?? endingFor(content, state);
  const ending = templates.endings[endingId];
  const band = favourBand(state);
  const farewell = templates.farewell[band === 'stormy' ? 'cold' : band];
  return {
    kind: 'ending',
    text: `${picker.pick(farewell)} ${picker.pick(ending.text)}`,
    facts: state.changingSea.told.map((id) => content.eventsById.get(id)).filter(isFact),
    ending: {
      id: endingId,
      title: ending.title,
      tokens: content.exhibits.filter((x) => hasToken(state, x.id)).map((x) => x.id),
    },
  };
}

function isFact(fact: Fact | undefined): fact is Fact {
  return fact !== undefined;
}

/**
 * Moves the visitor to a node and records the visit: the node goes into `visited`, an entry's
 * event into `told`, and opening an entry takes its exhibit out of `review` (§9 retry rule).
 */
function goTo(content: EngineContent, state: VisitState, nodeId: string): VisitState {
  const next: VisitState = {
    ...state,
    currentNodeId: nodeId,
    visited: addOnce(state.visited, nodeId),
  };
  const at = entryOf(content, nodeId);
  if (at) {
    const eventId = factOf(content, nodeId).eventId;
    next.changingSea = {
      ...state.changingSea,
      told: addOnce(state.changingSea.told, eventId),
      review: state.changingSea.review.filter((id) => id !== at.exhibitId),
    };
  }
  return next;
}

/**
 * Starts a visit at the intro (§13.1 `POST /api/sessions`).
 *
 * @param content - The room content.
 * @param options - The new session's id and seed.
 * @returns The start state (with `lastView` set) and the intro view.
 */
export function startVisit(
  content: EngineContent,
  options: { sessionId: string; seed: number },
): { state: VisitState; response: VisitState['lastView'] } {
  return restoreView(content, startState(options.seed), options.sessionId);
}

/**
 * Rebuilds the view for a state, as if the visitor had just arrived at its current node. Used to
 * start a visit and by the test harness after it sets state directly. The turn number is kept.
 *
 * @param content - The room content.
 * @param state - A visit state (its `lastView`, if any, is replaced).
 * @param sessionId - The session id.
 * @returns The state with a fresh `lastView`, and that view.
 */
export function restoreView(
  content: EngineContent,
  state: Omit<VisitState, 'lastView'> & { lastView?: VisitState['lastView'] },
  sessionId: string,
): { state: VisitState; response: VisitState['lastView'] } {
  const base = state as VisitState;
  const picker = createPicker(base.seed, base.turn);
  const response = buildResponse(content, base, sessionId, nodeReply(content, base, picker));
  return { state: { ...base, lastView: response }, response };
}

/**
 * Takes one turn (§3 steps 3–6): checks a choice is available, classifies the input, applies
 * its effect and builds the new view. Never mutates `state`.
 *
 * @param content - The room content.
 * @param state - The visit state before the turn.
 * @param input - A clicked choice or typed text (already validated).
 * @returns The new state and view, or a refusal (the caller keeps the old state).
 */
export function takeTurn(content: EngineContent, state: VisitState, input: TurnInput): TurnResult {
  if (state.changingSea.status === 'ended') return { ok: false, refusal: 'VISIT_ENDED' };
  const sessionId = state.lastView.sessionId;
  const after: VisitState = { ...state, turn: state.turn + 1 };
  const picker = createPicker(after.seed, after.turn);
  const done = (next: VisitState, parts: ReplyParts): TurnResult => {
    const response = buildResponse(content, next, sessionId, parts);
    return { ok: true, state: { ...next, lastView: response }, response };
  };

  if (input.type === 'choice') {
    if (!state.lastView.choices.some((c) => c.id === input.choiceId)) {
      return { ok: false, refusal: 'CHOICE_NOT_AVAILABLE' };
    }
    const id = input.choiceId;
    let next: VisitState;
    if (id.startsWith('exhibit.')) {
      const exhibit = content.exhibits.find((x) => `exhibit.${x.id}` === id);
      if (!exhibit) return { ok: false, refusal: 'CHOICE_NOT_AVAILABLE' };
      next = goTo(content, after, exhibit.entries[0]);
    } else if (id === 'next') {
      const at = entryOf(content, state.currentNodeId);
      const exhibit = at && content.exhibits.find((x) => x.id === at.exhibitId);
      // `entry` is 1-based, so entries[entry] is the next one (undefined after the third).
      const nextNode = at && exhibit ? (exhibit.entries as readonly string[])[at.entry] : undefined;
      if (!nextNode) return { ok: false, refusal: 'CHOICE_NOT_AVAILABLE' };
      next = goTo(content, after, nextNode);
    } else if (id === 'hub') {
      next = goTo(content, after, HUB_NODE);
    } else if (id === 'leave') {
      next = {
        ...after,
        changingSea: {
          ...after.changingSea,
          status: 'ended',
          quiz: null,
          endingId: endingFor(content, after),
        },
      };
    } else {
      return { ok: false, refusal: 'NOT_IMPLEMENTED' };
    }
    return done(next, nodeReply(content, next, picker));
  }

  const { templates } = content;
  const analysis = classifyText(content, input.text);
  switch (analysis.kind) {
    case 'clarify':
      return done(after, { kind: 'clarify', text: picker.pick(templates.replies.clarify) });
    case 'offTopic': {
      // TODO(engine slice 3): start the flood when favour reaches −5 (§8).
      const next = { ...after, favour: clampFavour(after.favour + moodConfig.offTopic) };
      return done(next, {
        kind: 'offTopic',
        text: picker.pick(templates.replies.offTopic),
        suggestions: suggestions(content, picker),
      });
    }
    default:
      // meta, plus a temporary stand-in for rude, repent, list and climate questions until
      // engine slices 2 and 3: a meta reply that changes nothing but the turn.
      return done(after, {
        kind: 'meta',
        text: fill(picker.pick(templates.replies.meta), { guideName: content.guide.name }),
        suggestions: suggestions(content, picker),
      });
  }
}
