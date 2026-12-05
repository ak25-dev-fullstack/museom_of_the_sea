/**
 * @module state/useVisit
 *
 * The hook that runs a visit: it sends requests through `api/client`, feeds the
 * results to the pure {@link visitReducer}, remembers the visit id for resuming,
 * and turns API errors into something the visitor can act on.
 */
import { useCallback, useReducer, useRef } from 'react';
import type { ChoiceView, TurnRequest, TurnResponse } from '@museum/shared';
import { ApiError, getSession, sendTurn, startSession } from '../api/client';
import { saveVisitId } from './savedVisit';
import { initialVisitState, visitReducer, type VisitError, type VisitState } from './visit';

/**
 * Explains an error to the visitor and decides what they can do next.
 *
 * @param err - Whatever the request threw.
 */
export function describeError(err: unknown): VisitError {
  if (!(err instanceof ApiError)) {
    return { message: 'Something went wrong.', canRetry: true, needsNewVisit: false };
  }
  switch (err.code) {
    case 'SESSION_NOT_FOUND':
      return {
        message: 'This visit has expired, so the museum no longer remembers it.',
        canRetry: false,
        needsNewVisit: true,
      };
    case 'RATE_LIMITED':
      return {
        message: 'You are going a little fast. Wait a moment, then try again.',
        canRetry: true,
        needsNewVisit: false,
      };
    case 'NETWORK_ERROR':
      return { message: err.message, canRetry: true, needsNewVisit: false };
    default:
      // Validation errors carry a message that is safe to show (ApiErrorBody).
      return { message: err.message, canRetry: err.status >= 500, needsNewVisit: false };
  }
}

/** What the visit screen can do. */
export interface Visit {
  state: VisitState;
  /** Starts a new visit, forgetting the old one. */
  begin: () => Promise<void>;
  /** Picks up a saved visit; starts a new one if the server has forgotten it. */
  resume: (sessionId: string) => Promise<void>;
  /** Sends a typed message. Resolves `true` once the guide has replied. */
  sendText: (text: string) => Promise<boolean>;
  /** Sends a clicked choice. */
  choose: (choice: ChoiceView) => Promise<void>;
  /** Resends the last request that failed. */
  retry: () => Promise<void>;
  dismissError: () => void;
}

/** Runs one visit at a time. */
export function useVisit(): Visit {
  const [state, dispatch] = useReducer(visitReducer, initialVisitState);
  // Refs, not state, so the callbacks below always see the latest values.
  const busy = useRef(false);
  const sessionId = useRef<string | null>(null);
  /** The request to resend on "Try again". */
  const lastFailed = useRef<{ work: () => Promise<TurnResponse>; before: () => void } | null>(null);

  const accept = useCallback((view: TurnResponse) => {
    sessionId.current = view.sessionId;
    saveVisitId(view.status === 'ended' ? null : view.sessionId);
    dispatch({ type: 'response', view });
  }, []);

  /** Runs one request at a time; extra clicks while one is in flight are ignored. */
  const run = useCallback(
    async (work: () => Promise<TurnResponse>, before: () => void): Promise<boolean> => {
      if (busy.current) return false;
      busy.current = true;
      before();
      try {
        accept(await work());
        lastFailed.current = null;
        return true;
      } catch (err) {
        const error = describeError(err);
        if (error.needsNewVisit) saveVisitId(null);
        lastFailed.current = error.canRetry ? { work, before } : null;
        // The view moved on under us (e.g. a stale tab or a double click): show the server's
        // current choices without adding a message.
        const id = sessionId.current;
        if (err instanceof ApiError && err.status === 409 && id) {
          const view = await getSession(id).catch(() => null);
          if (view) {
            saveVisitId(view.status === 'ended' ? null : view.sessionId);
            dispatch({ type: 'sync', view });
          }
        }
        dispatch({ type: 'failure', error });
        return false;
      } finally {
        busy.current = false;
      }
    },
    [accept],
  );

  const begin = useCallback(async () => {
    saveVisitId(null);
    sessionId.current = null;
    await run(startSession, () => dispatch({ type: 'reset' }));
  }, [run]);

  const resume = useCallback(
    async (id: string) => {
      sessionId.current = id;
      // A server restart forgets every visit (sessions are in memory): start afresh.
      const fetchOrRestart = () =>
        getSession(id).catch((err: unknown) => {
          if (err instanceof ApiError && err.code === 'SESSION_NOT_FOUND') return startSession();
          throw err;
        });
      await run(fetchOrRestart, () => dispatch({ type: 'reset' }));
    },
    [run],
  );

  const turn = useCallback(
    (request: TurnRequest, userText: string) => {
      const id = sessionId.current;
      if (!id) return Promise.resolve(false);
      return run(
        () => sendTurn(id, request),
        () => dispatch({ type: 'request', userText }),
      );
    },
    [run],
  );

  const sendText = useCallback(
    (text: string) => turn({ type: 'text', text: text.trim() }, text.trim()),
    [turn],
  );

  const choose = useCallback(
    async (choice: ChoiceView) => {
      await turn({ type: 'choice', choiceId: choice.id }, choice.label);
    },
    [turn],
  );

  const retry = useCallback(async () => {
    const failed = lastFailed.current;
    if (failed) await run(failed.work, failed.before);
  }, [run]);

  const dismissError = useCallback(() => dispatch({ type: 'dismissError' }), []);

  return { state, begin, resume, sendText, choose, retry, dismissError };
}
