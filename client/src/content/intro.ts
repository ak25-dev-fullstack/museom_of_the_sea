/**
 * @module content/intro
 *
 * Wording for the opening intro. Kept out of the components so the guide's
 * name and copy are easy to change (the historical-figure choice is still open).
 */
import { GUIDE_NAME } from './guide';

export const INTRO_COPY = {
  title: 'Museum of the Sea',
  tagline: `Interact with ${GUIDE_NAME} himself and learn about his kingdom.`,
  soundHint: 'Best experienced with sound on',
  begin: 'Enter the storm',
  skip: 'Skip intro',
  newVisit: 'Begin your visit',
  continueVisit: 'Continue your visit',
} as const;
