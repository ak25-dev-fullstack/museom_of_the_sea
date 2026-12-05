/**
 * @module testing/harness
 *
 * The test harness the example runner uses (`server/tests/examples/harness.ts` defines the
 * contract, `docs/rooms/changing-sea/examples/README.md` explains it). Each call gives a fresh
 * app wired to its own session store, plus two test-only doors into that store:
 *
 * - `setState(id, partial)`: merges a partial visit state over the session's **start** state
 *   (objects key by key; arrays and values replaced) and rebuilds the view from it;
 * - `getState(id)`: the full visit state.
 *
 * **Tests only.** Production code must never import this module: ESLint forbids importing
 * `testing/` from anywhere else in `server/src/`.
 */
import type { Express } from 'express';
import { createApp } from '../app.js';
import { loadContent, type ChangingSeaContent } from '../content/loader.js';
import { restoreView, startState, type VisitState } from '../engine/index.js';
import { SessionStore } from '../services/sessionStore.js';

/** AI options (spec §17). Accepted now; used once the AI fallback service exists. */
export interface HarnessAiOptions {
  enabled: boolean;
  fallback: (text: string) => Promise<string>;
  timeoutMs?: number;
}

/** What {@link createTestHarness} returns. */
export interface TestHarness {
  app: Express;
  setState(sessionId: string, partial: Record<string, unknown>): void;
  getState(sessionId: string): VisitState;
}

let sharedContent: ChangingSeaContent | undefined;

/** Plain-object check for the merge. */
function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/**
 * Deep-merges `patch` over `base`: objects merge key by key; arrays and other values replace.
 *
 * @param base - The value to start from (not mutated).
 * @param patch - The partial value to lay over it.
 * @returns A new merged value.
 */
export function mergeState(base: unknown, patch: unknown): unknown {
  if (!isPlainObject(base) || !isPlainObject(patch)) return structuredClone(patch);
  const out: Record<string, unknown> = structuredClone(base);
  for (const [key, value] of Object.entries(patch)) {
    out[key] = key in out ? mergeState(out[key], value) : structuredClone(value);
  }
  return out;
}

/**
 * Creates a fresh app and session store for one test scenario.
 *
 * @param _options - AI options for example 18 (not used until the AI fallback is built).
 * @returns The app and the state helpers.
 */
export function createTestHarness(_options?: { ai?: HarnessAiOptions }): TestHarness {
  sharedContent ??= loadContent();
  const content = sharedContent;
  const store = new SessionStore();
  const app = createApp({ content, store });

  const load = (sessionId: string): VisitState => {
    const state = store.get(sessionId);
    if (!state) throw new Error(`No session ${sessionId} in the test harness store`);
    return state;
  };

  return {
    app,
    setState(sessionId, partial) {
      const current = load(sessionId);
      const merged = mergeState(startState(current.seed), partial) as VisitState;
      store.set(sessionId, restoreView(content, merged, sessionId).state);
    },
    getState: load,
  };
}
