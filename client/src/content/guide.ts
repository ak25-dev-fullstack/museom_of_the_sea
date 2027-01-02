/**
 * @module content/guide
 *
 * The guide's name and fixed wording, kept in one place because the
 * historical-figure choice is still open (see root CLAUDE.md): swapping the
 * guide means changing this file and the server's content, nothing else.
 */

/** Display name of the guide. */
export const GUIDE_NAME = 'Poseidon';

/** Fixed wording on the visit screen. */
export const VISIT_COPY = {
  thinking: `${GUIDE_NAME} is contemplating`,
  /** Shown in the empty text box while he speaks, one after another. */
  waiting: [
    'Silence, mortal. A god is speaking.',
    'You will wait. The tides do.',
    'Zeus interrupts me. You may not.',
  ],
  /** His answer to a visitor who tries to send while he speaks. */
  interrupted: 'I was not finished.',
  /** The same rule in plain words, for screen readers. */
  waitingHint: `${GUIDE_NAME} is speaking. You can type now, and send when he has finished.`,
  /** Shown above the text box during a lockout. The visitor can still type, so it says so plainly. */
  lockedSeal: `${GUIDE_NAME} refuses to answer you`,
  lockedHowToEnd: 'To calm him, choose an offering or say sorry.',
  /** He accepts only one apology per conversation. */
  lockedHowToEndApologySpent:
    'To calm him, choose an offering. He has already accepted one apology.',
} as const;
