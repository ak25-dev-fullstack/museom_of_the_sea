/**
 * @module services/patience
 *
 * Poseidon's patience in Immersion Mode. Insults cost patience; other
 * messages slowly give it back. His mood follows his patience, and the worse
 * his mood, the angrier his reply to the next insult. At 0 he refuses to
 * answer for a minute (the lockout), then comes back agitated.
 *
 * An apology makes up for one insult. It also ends a lockout, but only once
 * per conversation, so nobody can insult and apologise forever. An offering
 * from the shelf ends a lockout every time (see applyOffering).
 *
 * Learning Mode never changes patience: insults there get the fourth-wall
 * notice instead. A lockout still holds there, so switching modes is no way out.
 */
import type { ChatMode, ChatReply, ChatState, Mood } from '@museum/shared';
import { INTRODUCTION_LEAD, SMALL_TALK_LEADS } from './selfReplies.js';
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

/** Added to the locked line while an apology can still end the lockout. */
export const APOLOGY_HINT: { learning: string; immersion: string } = {
  learning: 'An apology may bring him back sooner.',
  immersion: 'Perhaps an apology would reach him.',
};

/** Said when an apology ends the lockout. */
export const PARDON_TEXT: { learning: string; immersion: string } = {
  learning:
    'Poseidon accepts your apology and is ready to talk again. What would you like to know?',
  immersion:
    'Hm. The waves tell me you mean it. Very well, mortal, I am listening again. Once. Do not make me regret it.',
};

/** Said when he has already accepted one apology during a lockout. */
export const NO_PARDON_TEXT: { learning: string; immersion: string } = {
  learning: 'Poseidon already accepted one apology. This time, wait a minute and then try again.',
  immersion: 'You wore out that word the last time, mortal. Now you wait for the tide to turn.',
};

/**
 * Said before a museum answer while he is not calm. The line
 * changes as patience comes back, so it doesn't repeat.
 */
export const MOOD_LEADS: Readonly<Record<Exclude<Mood, 'calm'>, readonly string[]>> = {
  agitated: [
    'My patience is thin, mortal, but hear this.',
    'The waves have not settled. Listen, and choose your next words well.',
    'I answer because I choose to, not because you earned it.',
  ],
  furious: [
    'You dare ask me for tales now? Then listen, and be quick to leave.',
    'I should let the tide take that question. Hear it once.',
  ],
};

/** Friendly opening lines ("Greetings, mortal."). A sharp line takes their place. */
const FRIENDLY_LEADS: readonly string[] = [
  SMALL_TALK_LEADS.greeting,
  SMALL_TALK_LEADS.thanks,
  INTRODUCTION_LEAD,
].flatMap((lead) => (lead ? [lead.immersion] : []));

/**
 * A museum answer in his current mood: a sharp line first, unless he is calm.
 * It replaces a friendly opening line, so he never snaps and then says hello.
 */
export function answerInMood(text: string, patience: number): string {
  const mood = moodFor(patience);
  if (mood === 'calm') return text;
  const leads = MOOD_LEADS[mood];
  const friendly = FRIENDLY_LEADS.find((lead) => text.startsWith(`${lead} `));
  const answer = friendly ? text.slice(friendly.length + 1) : text;
  return `${leads[Math.floor(patience / CALM_GAIN) % leads.length]} ${answer}`;
}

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
  /** True once an apology has ended a lockout. It works only once. */
  pardoned?: boolean;
}

/** A new visitor starts with full patience. */
export const START_PATIENCE: Patience = { patience: PATIENCE_MAX, lockedUntil: null };

/** The state the client is sent. */
export function toState({ patience, lockedUntil, pardoned }: Patience): ChatState {
  return {
    patience,
    mood: moodFor(patience),
    lockedUntil,
    ...(pardoned && { apologySpent: true }),
  };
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
 * - Apology: gives back INSULT_COST instead. The first one during a lockout
 *   ends it, in either mode, at PATIENCE_AFTER_LOCKOUT.
 *
 * @param now - The time in ms since 1970.
 * @param apology - Whether the message apologises (see isApology).
 */
export function applyPatience(
  current: Patience,
  reply: ChatReply,
  mode: ChatMode,
  now: number,
  apology = false,
): { reply: ChatReply; patience: Patience } {
  // Someone in danger is always answered, even during a lockout.
  if (reply.kind === 'care') return { reply, patience: current };
  let { patience, lockedUntil } = current;
  if (lockedUntil !== null && now < lockedUntil) {
    if (apology && !current.pardoned) {
      const text = reply.kind === 'smallTalk' && !reply.song ? PARDON_TEXT[mode] : reply.text;
      return {
        reply: { ...reply, text },
        patience: { patience: PATIENCE_AFTER_LOCKOUT, lockedUntil: null, pardoned: true },
      };
    }
    let text = LOCKED_TEXT[mode];
    if (apology) text = NO_PARDON_TEXT[mode];
    else if (!current.pardoned) text = `${text} ${APOLOGY_HINT[mode]}`;
    const locked: ChatReply = {
      mode,
      kind: 'locked',
      text,
      matched: false,
      citation: null,
    };
    return { reply: locked, patience: current };
  }
  if (lockedUntil !== null) {
    patience = PATIENCE_AFTER_LOCKOUT;
    lockedUntil = null;
  }
  if (mode === 'learning') return { reply, patience: { ...current, patience, lockedUntil } };
  if (reply.kind === 'insult') {
    const moodBefore = moodFor(patience);
    patience = Math.max(0, patience - INSULT_COST);
    if (patience === 0) lockedUntil = now + LOCKOUT_MS;
    const text = INSULT_LINES[patience === 0 ? 'furious' : moodBefore];
    return { reply: { ...reply, text }, patience: { ...current, patience, lockedUntil } };
  }
  const gain = apology ? INSULT_COST : CALM_GAIN;
  const after = Math.min(PATIENCE_MAX, patience + gain);
  // An apology calms him before he answers. Otherwise he answers in the mood he was in.
  const moodText =
    reply.kind === 'answer' ? answerInMood(reply.text, apology ? after : patience) : reply.text;
  return {
    reply: { ...reply, text: moodText },
    patience: { ...current, patience: after, lockedUntil },
  };
}

/**
 * Updates patience for an insult only Claude spotted. By then the message was
 * already counted as a harmless one, which gave patience back. So it is counted
 * again from `before`, and costs the same as an insult from the word lists.
 * When another message changed his patience meanwhile, that change is kept and
 * the insult is counted on top of it.
 *
 * @param before - His patience before the message.
 * @param counted - His patience after it was counted as a harmless message.
 * @param latest - His patience now.
 */
export function applyLateInsult(
  { before, counted, latest }: Record<'before' | 'counted' | 'latest', Patience>,
  reply: ChatReply,
  mode: ChatMode,
  now: number,
): { reply: ChatReply; patience: Patience } {
  return applyPatience(latest === counted ? before : latest, reply, mode, now);
}

/**
 * An offering from the shelf. During a lockout it ends it at
 * PATIENCE_AFTER_LOCKOUT, every time, so he comes back agitated. A lockout
 * that has already run out ends the same way. Otherwise nothing changes.
 *
 * It does not use up the apology: a typed one still works once.
 */
export function applyOffering(current: Patience): Patience {
  if (current.lockedUntil === null) return current;
  return { ...current, patience: PATIENCE_AFTER_LOCKOUT, lockedUntil: null };
}
