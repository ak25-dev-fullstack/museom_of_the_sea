/**
 * @module engine/turn
 *
 * The engine's entry points: start a visit, take one turn, and rebuild the view for a state.
 * Pure functions: `(content, state, input) → { state, response }`. They never mutate their
 * input, read files, use the clock or call `Math.random` (wording comes from a seeded picker).
 *
 * Built so far: intro, hub, exhibit entries (`exhibit.*`, `next`, `hub`), `leave` and the
 * ending, choice availability, typed climate questions (`answer`, `alreadyTold`, `noMatch`), list
 * questions and their `hear.*` choices (slice 2), `clarify`, `meta` and `offTopic` replies, and
 * mood (slice 3): rude and off-topic cost favour, the flood starts at −5, and only an apology
 * (typed, or the `apologise` choice) ends it; and the quiz (slice 4): `quiz.start`, the `q.*`
 * answers, a token for a pass, `review` after a fail, `quiz.stop`, and a quiz paused by the flood
 * that resumes at the same question after repenting (D18, D24). Every choice the engine offers is
 * handled, so a turn is only ever refused as `CHOICE_NOT_AVAILABLE` or `VISIT_ENDED`.
 */
import type { Fact } from '../content/schemas/fact.js';
import { classifyText, matchQuestion } from './classify.js';
import { exhibitContext, relatedEvent } from './pick.js';
import {
  answerOf,
  PASS_MARK,
  QUESTIONS_PER_QUIZ,
  questionFor,
  quizChoices,
  typedAnswer,
} from './quiz.js';
import { createPicker, type Picker } from './random.js';
import {
  alreadyToldReply,
  answerReply,
  eventIdOfHear,
  followUpReply,
  hearChoiceId,
  listReply,
  nextLayer,
  noMatchReply,
  nothingMoreReply,
  withoutHear,
} from './replies.js';
import type {
  EndingId,
  EngineContent,
  QuizState,
  TurnInput,
  TurnResult,
  VisitState,
} from './types.js';
import { factText } from './tell.js';
import {
  buildResponse,
  entryOf,
  favourBand,
  fill,
  hasToken,
  nodeText,
  quizEligible,
  SUGGESTION_COUNT,
  type ReplyParts,
} from './view.js';

/** Favour changes and the flood limit (§8). Every mood number lives here, to tune and test. */
export const moodConfig = {
  min: -10,
  max: 10,
  /** Rude text (not flooded). */
  rude: -3,
  /** Off-topic text (not flooded). */
  offTopic: -1,
  /** An `answer` to a typed question or a `hear.*` choice, for an event not told before. */
  answer: 1,
  /** A correct quiz answer (§9). */
  correctAnswer: 1,
  /** The flood starts when favour is at or below this after a change. */
  floodAt: -5,
  /** Repenting while flooded **sets** favour to this (D9). */
  repentTo: -2,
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
    changingSea: {
      status: 'active',
      told: [],
      review: [],
      quiz: null,
      endingId: null,
      focus: null,
      depth: {},
    },
    seed,
    turn: 0,
  };
}

/** Keeps favour a whole number within −10..+10 (§4 rule "state"). */
function clampFavour(favour: number): number {
  return Math.max(moodConfig.min, Math.min(moodConfig.max, Math.round(favour)));
}

/**
 * Applies one favour change (§8 rule "favour changes"): adds `delta`, clamps to −10..+10, then
 * starts the flood if favour is at or below {@link moodConfig.floodAt} and the room isn't flooded.
 * Every favour change goes through here, so the flood check can't be forgotten.
 *
 * @param state - The state before the change (not mutated).
 * @param delta - The change, e.g. `moodConfig.rude`.
 * @returns The new state, and whether the flood started on this change.
 */
function changeFavour(
  state: VisitState,
  delta: number,
): { next: VisitState; floodStarted: boolean } {
  const favour = clampFavour(state.favour + delta);
  const floodStarted = !state.flags.flooded && favour <= moodConfig.floodAt;
  const next: VisitState = { ...state, favour };
  if (floodStarted) next.flags = { ...state.flags, flooded: true };
  return { next, floodStarted };
}

/**
 * A `flood` reply (§8.2). The turn the flood starts uses the `flood` lines and the `flood`
 * effect; every later turn while flooded uses the `stillFlooded` lines and no effect. The only
 * choice, `apologise`, is set by `buildResponse` for any flooded state.
 *
 * @param content - The room content.
 * @param picker - The turn's seeded picker.
 * @param started - Whether the flood started on this turn.
 * @returns The reply parts.
 */
function floodReply(content: EngineContent, picker: Picker, started: boolean): ReplyParts {
  const { replies } = content.templates;
  return started
    ? { kind: 'flood', text: picker.pick(replies.flood), effects: ['flood'] }
    : { kind: 'flood', text: picker.pick(replies.stillFlooded) };
}

/**
 * One turn while flooded (§5, §8.2): only a repent is acted on. A repent (the `apologise` choice,
 * or text the classifier calls `repent`) ends the flood, sets favour to −2 and gives back the
 * current node's choices, so `hear.*` choices from before the flood are dropped (D23). If the flood
 * paused a quiz, the same question comes back instead, after the apology line, with its options
 * and the earlier answers kept (D18). Any other
 * text, rude included ("sorry, you idiot" is rude, which is checked first), gets a `flood` reply
 * and changes nothing but the turn. Other choices never get here: they aren't on screen.
 *
 * @param content - The room content.
 * @param after - The state with the turn counter moved on (flooded).
 * @param input - The turn's input.
 * @param picker - The turn's seeded picker.
 * @returns The new state and the reply.
 */
function floodedTurn(
  content: EngineContent,
  after: VisitState,
  input: TurnInput,
  picker: Picker,
): { next: VisitState; parts: ReplyParts } {
  const repents =
    input.type === 'choice'
      ? input.choiceId === 'apologise'
      : classifyText(content, input.text).kind === 'repent';
  if (!repents) return { next: after, parts: floodReply(content, picker, false) };
  const next = { ...after, favour: moodConfig.repentTo, flags: { ...after.flags, flooded: false } };
  const apology = picker.pick(content.templates.replies.repent);
  const paused = after.changingSea.quiz;
  if (paused) {
    const question = questionFor(content, paused);
    return {
      next,
      parts: {
        kind: 'repent',
        text: `${apology} ${question.question}`,
        effects: ['calm'],
        choices: quizChoices(content, question),
      },
    };
  }
  return { next, parts: { kind: 'repent', text: apology, effects: ['calm'] } };
}

/**
 * Makes an event the follow-up focus (§6.7, D25) and records that at least `layers` of it have
 * been shown. Depth never goes down, so coming back to an event never repeats a layer.
 *
 * @param state - The state (not mutated).
 * @param eventId - The event just told.
 * @param layers - The layers this turn showed (1 for an answer, 3 for an exhibit entry).
 * @returns The new state.
 */
function focusOn(state: VisitState, eventId: string, layers: number): VisitState {
  const { depth } = state.changingSea;
  return {
    ...state,
    changingSea: {
      ...state.changingSea,
      focus: eventId,
      depth: { ...depth, [eventId]: Math.max(depth[eventId] ?? 0, layers) },
    },
  };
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
 * The reply for standing at the current node: the intro, the hub, an exhibit entry, the question
 * of a quiz in progress, or the ending.
 *
 * @param content - The room content.
 * @param state - The visit state.
 * @param picker - The turn's seeded picker.
 * @returns The reply parts.
 */
function nodeReply(content: EngineContent, state: VisitState, picker: Picker): ReplyParts {
  if (state.changingSea.status === 'ended') return endingReply(content, state, picker);
  if (state.flags.flooded) return floodReply(content, picker, false);
  const { quiz } = state.changingSea;
  if (quiz) {
    const question = questionFor(content, quiz);
    return { kind: 'quiz', text: question.question, choices: quizChoices(content, question) };
  }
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
    // An entry shows layers 1–3 at once, so a follow-up goes on to the notes (D25).
    return focusOn(next, eventId, 3);
  }
  return next;
}

/**
 * Tells one event (§6.4, rule "hear"): an `answer` with +1 favour and the event added to `told`
 * if it is new, or `alreadyTold` with no favour change if it was told before. Either way the
 * event becomes the follow-up focus (D25); an answer shows layer 1, so depth is at least 1.
 *
 * @param content - The room content.
 * @param state - The state after the turn counter has moved on.
 * @param fact - The event to tell.
 * @param picker - The turn's seeded picker.
 * @returns The new state and the reply (the caller sets its choices).
 */
function tell(
  content: EngineContent,
  state: VisitState,
  fact: Fact,
  picker: Picker,
): { next: VisitState; parts: ReplyParts } {
  if (state.changingSea.told.includes(fact.eventId)) {
    return {
      next: focusOn(state, fact.eventId, 1),
      parts: alreadyToldReply(content, fact, picker),
    };
  }
  const focus = state.changingSea.focus;
  const newTopic = !focus || content.eventsById.get(focus)?.category !== fact.category;
  const { next } = changeFavour(state, moodConfig.answer); // +1 can never start the flood
  const told: VisitState = {
    ...next,
    changingSea: { ...state.changingSea, told: [...state.changingSea.told, fact.eventId] },
  };
  return {
    next: focusOn(told, fact.eventId, 1),
    parts: answerReply(content, fact, picker, newTopic),
  };
}

/**
 * Starts the quiz of the exhibit the visitor is standing in (§9): question 1, after a start line.
 * The visitor stays on the entry they started from (D24).
 *
 * @param content - The room content.
 * @param after - The state with the turn counter moved on.
 * @param picker - The turn's seeded picker.
 * @returns The new state and the reply, or `null` if no quiz can start here (not on screen).
 */
function startQuiz(
  content: EngineContent,
  after: VisitState,
  picker: Picker,
): { next: VisitState; parts: ReplyParts } | null {
  const at = entryOf(content, after.currentNodeId);
  if (!at || after.changingSea.quiz || !quizEligible(content, after, at.exhibitId)) return null;
  const quiz: QuizState = { exhibitId: at.exhibitId, questionIndex: 0, answers: [] };
  const question = questionFor(content, quiz);
  return {
    next: { ...after, changingSea: { ...after.changingSea, quiz } },
    parts: {
      kind: 'quiz',
      text: `${picker.pick(content.templates.replies.quizStart)} ${question.question}`,
      choices: quizChoices(content, question),
    },
  };
}

/**
 * Marks one quiz answer (§9). Correct: favour +1 and a "correct" line. Wrong: a "wrong" line
 * followed by the entry's fact word for word, which is also sent in `facts` with its sources; no
 * favour change and nothing new in `told` (all three entries were already read). Then either the
 * next question (reply `quiz`) or, after the third answer, the result (reply `quizResult`): a pass
 * (2 or 3 right) adds `token:<exhibitId>` with the `token` effect, a fail puts the exhibit in
 * `review`. Either way the quiz ends and the visitor is back at the hub.
 *
 * @param content - The room content.
 * @param after - The state with the turn counter moved on (a quiz in progress, not flooded).
 * @param quiz - The quiz in progress.
 * @param letter - The option chosen.
 * @param picker - The turn's seeded picker.
 * @returns The new state and the reply.
 */
function answerQuiz(
  content: EngineContent,
  after: VisitState,
  quiz: QuizState,
  letter: 'a' | 'b' | 'c',
  picker: Picker,
): { next: VisitState; parts: ReplyParts } {
  const { replies } = content.templates;
  const question = questionFor(content, quiz);
  const correct = letter === question.correct;
  // +1 can never start the flood.
  let next = correct ? changeFavour(after, moodConfig.correctAnswer).next : after;
  const answers = [...quiz.answers, correct];
  const feedback = picker.pick(correct ? replies.quizCorrect : replies.quizWrong);
  const exhibit = content.exhibits.find((x) => x.id === quiz.exhibitId);
  const entryNode = exhibit?.entries[question.entry - 1];
  const fact = correct || !entryNode ? null : factOf(content, entryNode);
  const facts = fact ? [fact] : [];
  // The fact is shown in full (layers 1–3), so it becomes the follow-up focus (D25).
  if (fact) next = focusOn(next, fact.eventId, 3);
  const lead = fact ? factText(content, fact, feedback, picker) : feedback;

  if (answers.length < QUESTIONS_PER_QUIZ) {
    const nextQuiz: QuizState = {
      ...quiz,
      questionIndex: (quiz.questionIndex + 1) as QuizState['questionIndex'],
      answers,
    };
    const nextQuestion = questionFor(content, nextQuiz);
    next = { ...next, changingSea: { ...next.changingSea, quiz: nextQuiz } };
    return {
      next,
      parts: {
        kind: 'quiz',
        text: `${lead} ${nextQuestion.question}`,
        facts,
        choices: quizChoices(content, nextQuestion),
      },
    };
  }

  const passed = answers.filter(Boolean).length >= PASS_MARK;
  next = {
    ...next,
    knowledge: passed ? addOnce(next.knowledge, `token:${quiz.exhibitId}`) : next.knowledge,
    changingSea: {
      ...next.changingSea,
      quiz: null,
      review: passed ? next.changingSea.review : addOnce(next.changingSea.review, quiz.exhibitId),
    },
  };
  next = goTo(content, next, HUB_NODE);
  return {
    next,
    parts: {
      kind: 'quizResult',
      text: `${lead} ${picker.pick(passed ? replies.quizPass : replies.quizFail)}`,
      facts,
      effects: passed ? ['token'] : [],
    },
  };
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

  if (input.type === 'choice' && !state.lastView.choices.some((c) => c.id === input.choiceId)) {
    return { ok: false, refusal: 'CHOICE_NOT_AVAILABLE' };
  }
  if (state.flags.flooded) {
    // Only `apologise` is on screen while flooded, so the check above has refused other choices.
    const { next, parts } = floodedTurn(content, after, input, picker);
    return done(next, parts);
  }

  if (input.type === 'choice') {
    const id = input.choiceId;
    const heard = eventIdOfHear(id);
    if (heard !== null) {
      // Rule "hear" (§6.5): tell it like an answer; the hear.* choices then disappear and the view
      // goes back to its usual choices (the node's, or the quiz question's options).
      const fact = content.eventsById.get(heard);
      if (!fact) return { ok: false, refusal: 'CHOICE_NOT_AVAILABLE' };
      const { next, parts } = tell(content, after, fact, picker);
      return done(next, { ...parts, choices: withoutHear(state.lastView.choices) });
    }
    const answer = answerOf(id);
    if (answer !== null) {
      // Quiz answer (§5 order: before other choices). Only the current question's options are on
      // screen, so the check at the top has already refused any other q.* id.
      const { quiz } = state.changingSea;
      if (!quiz || questionFor(content, quiz).id !== answer.questionId) {
        return { ok: false, refusal: 'CHOICE_NOT_AVAILABLE' };
      }
      const { next, parts } = answerQuiz(content, after, quiz, answer.letter, picker);
      return done(next, parts);
    }
    if (id === 'quiz.start') {
      const started = startQuiz(content, after, picker);
      if (!started) return { ok: false, refusal: 'CHOICE_NOT_AVAILABLE' };
      return done(started.next, started.parts);
    }
    if (id === 'quiz.stop') {
      // The answers so far are lost; back to the hall (§9), with a stop line before the hub's.
      const stopped = goTo(
        content,
        { ...after, changingSea: { ...after.changingSea, quiz: null } },
        HUB_NODE,
      );
      const hub = nodeReply(content, stopped, picker);
      const line = picker.pick(content.templates.replies.quizStop);
      return done(stopped, { ...hub, text: `${line} ${hub.text}` });
    }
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
      // Every choice the engine offers is handled above, so this is a choice it never offered.
      return { ok: false, refusal: 'CHOICE_NOT_AVAILABLE' };
    }
    return done(next, nodeReply(content, next, picker));
  }

  // Typed text never moves the visitor, and the choices stay as they were in the last view
  // (§5, §6.4), so hear.* choices from a list survive a later meta, clarify or other reply.
  const { templates } = content;
  const kept = state.lastView.choices;
  const context = {
    told: state.changingSea.told,
    exhibitId: exhibitContext(content, state.currentNodeId),
  };

  // A typed quiz answer (D27): after rude and repent (§5 order), before everything else.
  const { quiz } = state.changingSea;
  if (quiz) {
    const kind = classifyText(content, input.text).kind;
    const letter =
      kind === 'rude' || kind === 'repent'
        ? null
        : typedAnswer(content, questionFor(content, quiz), input.text);
    if (letter) {
      const { next, parts } = answerQuiz(content, after, quiz, letter, picker);
      return done(next, parts);
    }
  }

  const match = matchQuestion(content, input.text, context);
  switch (match.kind) {
    case 'answer':
    case 'alreadyTold': {
      const { next, parts } = tell(content, after, match.fact, picker);
      return done(next, { ...parts, choices: kept });
    }
    case 'noMatch':
      return done(after, { ...noMatchReply(content, picker), choices: kept });
    case 'list':
      // No favour change and nothing told (§6.5 rule 6); one match is still a list (rule 7).
      return done(after, listReply(content, match.total, match.items, kept, picker));
    case 'notQuestion':
      break;
  }
  switch (match.textKind) {
    case 'followUp': {
      // One more layer about the last event told, or noMatch when there is none (§6.7, D25).
      const focus = state.changingSea.focus;
      const fact = focus ? content.eventsById.get(focus) : undefined;
      const related = fact ? relatedEvent(content, fact, context) : null;
      if (!fact) return done(after, { ...noMatchReply(content, picker), choices: kept });
      const layer = nextLayer(fact, state.changingSea.depth[fact.eventId] ?? 1);
      if (layer === null) return done(after, nothingMoreReply(content, related, kept, picker));
      return done(
        focusOn(after, fact.eventId, layer),
        followUpReply(content, fact, layer, related, kept, picker),
      );
    }
    case 'another': {
      // The event related to the last one told, as an ordinary answer (§6.7, D25).
      const focus = state.changingSea.focus;
      const fact = focus ? content.eventsById.get(focus) : undefined;
      const related = fact ? relatedEvent(content, fact, context) : null;
      if (!related) return done(after, { ...noMatchReply(content, picker), choices: kept });
      const { next, parts } = tell(content, after, related, picker);
      // Typed text keeps the choices, except a hear.* choice for the event just told.
      const heard = hearChoiceId(related.eventId);
      return done(next, { ...parts, choices: kept.filter((c) => c.id !== heard) });
    }
    case 'clarify':
      return done(after, {
        kind: 'clarify',
        text: picker.pick(templates.replies.clarify),
        choices: kept,
      });
    case 'offTopic': {
      const { next, floodStarted } = changeFavour(after, moodConfig.offTopic);
      if (floodStarted) return done(next, floodReply(content, picker, true));
      return done(next, {
        kind: 'offTopic',
        text: picker.pick(templates.replies.offTopic),
        suggestions: suggestions(content, picker),
        choices: kept,
      });
    }
    case 'rude': {
      const { next, floodStarted } = changeFavour(after, moodConfig.rude);
      if (floodStarted) return done(next, floodReply(content, picker, true));
      return done(next, {
        kind: 'rude',
        text: picker.pick(templates.replies.rude),
        choices: kept,
      });
    }
    case 'repent':
      // Not flooded (flooded turns returned above): an apology changes nothing, at any favour
      // level (D14).
      return done(after, {
        kind: 'noNeed',
        text: picker.pick(templates.replies.noNeed),
        choices: kept,
      });
    case 'smallTalk':
      // A short line for the group (D28), sent as `meta` so the client needs no new kind.
      return done(after, {
        kind: 'meta',
        text: fill(picker.pick(templates.replies.smallTalk[match.smallTalk ?? 'ack']), {
          guideName: content.guide.name,
        }),
        suggestions: suggestions(content, picker),
        choices: kept,
      });
    case 'meta':
      return done(after, {
        kind: 'meta',
        text: fill(picker.pick(templates.replies.meta), { guideName: content.guide.name }),
        suggestions: suggestions(content, picker),
        choices: kept,
      });
  }
}
