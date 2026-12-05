/**
 * @module services/turnsService
 *
 * The session service behind the routes (spec §3): start a visit, return the last view, and take
 * a turn. It loads the session, calls the pure engine, saves the new state and returns the view.
 * A refused turn throws an `HttpError` and leaves the stored state exactly as it was (§3: "any
 * 4xx leaves the state exactly as it was, including `turn`").
 *
 * Request validation happens before this, in the routes (`validate()` with Zod).
 */
import { randomInt, randomUUID } from 'node:crypto';
import type { TurnResponse } from '@museum/shared';
import { startVisit, takeTurn, type EngineContent, type TurnInput } from '../engine/index.js';
import { HttpError } from '../errors.js';
import type { SessionStore } from './sessionStore.js';

/** Largest seed a client may send (§13.2). */
export const MAX_SEED = 2_147_483_647;

/** Error responses for each engine refusal (§13.4). */
const REFUSALS = {
  CHOICE_NOT_AVAILABLE: [409, 'That choice is not available right now.'],
  VISIT_ENDED: [409, 'This visit has ended. Start a new one to continue.'],
  NOT_IMPLEMENTED: [501, 'That part of the room is not built yet.'],
} as const;

/** Starts visits and takes turns for one content set and one session store. */
export class TurnsService {
  /**
   * @param content - The validated room content (loaded once at startup).
   * @param store - Where sessions live.
   */
  constructor(
    private readonly content: EngineContent,
    private readonly store: SessionStore,
  ) {}

  /**
   * Starts a visit at the intro.
   *
   * @param seed - Fixes the wording picks; random when omitted.
   * @returns The intro view (its `sessionId` is the new session).
   */
  start(seed?: number): TurnResponse {
    const sessionId = randomUUID();
    const { state, response } = startVisit(this.content, {
      sessionId,
      seed: seed ?? randomInt(0, MAX_SEED),
    });
    this.store.set(sessionId, state);
    return response;
  }

  /**
   * Returns the view last sent for a session, without changing anything.
   *
   * @param sessionId - A well-formed session id.
   * @returns The last view.
   * @throws {HttpError} 404 `SESSION_NOT_FOUND`.
   */
  view(sessionId: string): TurnResponse {
    return this.load(sessionId).lastView;
  }

  /**
   * Takes one turn and saves the result.
   *
   * @param sessionId - A well-formed session id.
   * @param input - A validated choice or text input.
   * @returns The new view.
   * @throws {HttpError} 404 `SESSION_NOT_FOUND`; 409 `CHOICE_NOT_AVAILABLE` or `VISIT_ENDED`;
   *   501 `NOT_IMPLEMENTED` for a choice whose engine slice isn't built yet.
   */
  turn(sessionId: string, input: TurnInput): TurnResponse {
    const state = this.load(sessionId);
    const result = takeTurn(this.content, state, input);
    if (!result.ok) {
      const [status, message] = REFUSALS[result.refusal];
      throw new HttpError(status, result.refusal, message);
    }
    this.store.set(sessionId, result.state);
    return result.response;
  }

  private load(sessionId: string) {
    const state = this.store.get(sessionId);
    if (!state) throw new HttpError(404, 'SESSION_NOT_FOUND', 'No visit with that id.');
    return state;
  }
}
