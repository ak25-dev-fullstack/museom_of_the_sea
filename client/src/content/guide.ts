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
} as const;
