/**
 * @module services/patience
 *
 * Poseidon's patience in Immersion Mode. Insults cost patience; other
 * messages slowly give it back. His mood follows his patience, and the worse
 * his mood, the angrier his reply to the next insult. At 0 he refuses to
 * answer for a minute (the lockout), then comes back agitated.
 *
 * Learning Mode never changes patience: insults there get the fourth-wall
 * notice instead. A lockout still holds there, so switching modes is no way out.
 */
import type { ChatMode, ChatReply, ChatState, Mood } from '@museum/shared';
import { INSULT_TEXT } from './insults.js';

export const PATIENCE_MAX = 100;
/** Three insults in a row reach 0. */
export const INSULT_COST = 34;
/** Given back by every Immersion Mode message that isn't an insult. */
export const CALM_GAIN = 5;
/** How long the lockout lasts. */
export const LOCKOUT_MS = 60_000;
/** Patience after a lockout ends. */
export const PATIENCE_AFTER_LOCKOUT = 50;

/**
 * Poseidon's reply to an Immersion Mode insult, by his mood when it arrives.
 * The furious line is also the one that starts the lockout.
 */
export const INSULT_LINES: Readonly<Record<Mood, string>> = {
  calm: INSULT_TEXT.immersion,
  agitated:
    'You test the patience of the sea. The waves are rising, mortal. One more word like that...',
  furious:
    'ENOUGH. The sea will hear no more of you. Begone, and return when you have learned respect.',
};

/** What Poseidon says while the lockout lasts, by mode. */
export const LOCKED_TEXT: { learning: string; immersion: string } = {
  learning: 'Poseidon has turned his back on this conversation. Wait a minute, then try again.',
  immersion: 'The sea is silent. Poseidon will not answer you yet.',
};

/** The mood for a patience level. */
export function moodFor(patience: number): Mood {
  if (patience > 66) return 'calm';
  if (patience > 33) return 'agitated';
  return 'furious';
}

/** A visitor's patience as the server keeps it. */
export interface Patience {
  patience: number;
  lockedUntil: number | null;
}

/** A new visitor starts with full patience. */
export const START_PATIENCE: Patience = { patience: PATIENCE_MAX, lockedUntil: null };

/** The state the client is sent. */
export function toState({ patience, lockedUntil }: Patience): ChatState {
  return { patience, mood: moodFor(patience), lockedUntil };
}

/**
 * Updates patience for one message and adjusts the reply to match.
 *
 * - Care reply: shown as it is, patience unchanged, lockout or not.
 * - Locked: the reply becomes the locked line, patience unchanged.
 * - Lockout over: patience restarts at PATIENCE_AFTER_LOCKOUT.
 * - Learning Mode: nothing else changes.
 * - Immersion insult: costs INSULT_COST; the reply becomes the line for his
 *   mood before it. At 0 the lockout starts, always with the furious line.
 * - Any other Immersion message: gives back CALM_GAIN, up to PATIENCE_MAX.
 *
 * @param now - The time in ms since 1970.
 */
export function applyPatience(
  current: Patience,
  reply: ChatReply,
  mode: ChatMode,
  now: number,
): { reply: ChatReply; patience: Patience } {
  // Someone in danger is always answered, even during a lockout.
  if (reply.kind === 'care') return { reply, patience: current };
  let { patience, lockedUntil } = current;
  if (lockedUntil !== null && now < lockedUntil) {
    const locked: ChatReply = {
      mode,
      kind: 'locked',
      text: LOCKED_TEXT[mode],
      matched: false,
      citation: null,
    };
    return { reply: locked, patience: current };
  }
  if (lockedUntil !== null) {
    patience = PATIENCE_AFTER_LOCKOUT;
    lockedUntil = null;
  }
  if (mode === 'learning') return { reply, patience: { patience, lockedUntil } };
  if (reply.kind === 'insult') {
    const moodBefore = moodFor(patience);
    patience = Math.max(0, patience - INSULT_COST);
    if (patience === 0) lockedUntil = now + LOCKOUT_MS;
    const text = INSULT_LINES[patience === 0 ? 'furious' : moodBefore];
    return { reply: { ...reply, text }, patience: { patience, lockedUntil } };
  }
  patience = Math.min(PATIENCE_MAX, patience + CALM_GAIN);
  return { reply, patience: { patience, lockedUntil } };
}
