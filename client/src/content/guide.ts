/**
 * @module content/guide
 *
 * The guide's name and the words the visit screen uses for the guide. Kept in one
 * place because the historical-figure choice is still open (see root CLAUDE.md):
 * swapping the guide means changing this file and the server's content, nothing else.
 */
import type { FavourBand, ReplyKind } from '@museum/shared';

/** Display name of the guide. */
export const GUIDE_NAME = 'Poseidon';

/**
 * Recorded voice lines, by the kind of reply they speak. Files live in
 * `client/public/audio/` and are served from the site root. A reply kind
 * without an entry is simply not voiced. Re-record these if the guide changes.
 */
export const GUIDE_VOICE: Partial<Record<ReplyKind, string>> = {
  intro: '/audio/poseidon/cs.intro.mp3',
};

/** How the guide's mood (the API's favour band) is described to the visitor. */
export const MOOD_WORDS: Record<FavourBand, string> = {
  warm: 'pleased',
  neutral: 'watchful',
  cold: 'displeased',
  stormy: 'furious',
};

/** Fixed wording on the visit screen. */
export const VISIT_COPY = {
  thinking: `${GUIDE_NAME} is contemplating`,
  composerLabel: `Ask ${GUIDE_NAME} a question`,
  composerPlaceholder: 'Ask about the climate and the seas…',
  floodTitle: 'The sea is rising',
  floodHint: `${GUIDE_NAME} is furious. Only an apology will calm the waters.`,
  tokenEarned: 'You earned a token',
  journal: 'Journal',
  journalEmpty: 'Nothing yet. Visit an exhibit or ask a question, and what you learn appears here.',
  newVisit: 'Begin a new visit',
  tryAgain: 'Try again',
  learned: 'What you learned',
} as const;
