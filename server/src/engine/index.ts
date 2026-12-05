/**
 * @module engine
 *
 * The changing sea conversation engine: pure functions from `(content, state, input)` to
 * `{ state, response }`. No Express, no I/O, no clock, no `Math.random` (ESLint keeps it that
 * way). Routes and services call it; it never calls them.
 */
export { startVisit, takeTurn, restoreView, startState, moodConfig } from './turn.js';
export { classifyText, matchQuestion, type QuestionMatch } from './classify.js';
export { normalise, containsTerm } from './normalise.js';
export type { EngineContent, TurnInput, TurnRefusal, TurnResult, VisitState } from './types.js';
