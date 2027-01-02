/**
 * @module content/intro
 *
 * Wording for the opening intro. Kept out of the components so the guide's
 * name and copy are easy to change (the historical-figure choice is still open).
 */
import type { CaptionCue } from '../audio/captions';
import { GUIDE_NAME } from './guide';

export const INTRO_COPY = {
  title: 'Museum of the Sea',
  tagline: `Speak with ${GUIDE_NAME}`,
  soundHint: 'Best experienced with sound on',
  begin: 'Enter the storm',
  skip: 'Skip intro',
  skipSilently: 'Skip to the conversation, without sound',
  newVisit: 'Begin your visit',
  continueVisit: 'Continue your visit',
} as const;

/**
 * The guide's spoken welcome on the intro (sound only, no on-screen text).
 * Served from `client/public/`; re-record it if the guide changes.
 * Text (about 10 s): "So. Another mortal at my door, soaked by my storm.
 * Come in, come in, before the waves decide to keep you."
 */
export const INTRO_VOICE = '/audio/poseidon/intro.welcome.m4a';

/**
 * Captions for {@link INTRO_VOICE}: its phrases with when they are heard
 * (seconds), measured from the pauses in the recording. Re-measure these if
 * the recording changes.
 */
export const INTRO_VOICE_CAPTIONS: readonly CaptionCue[] = [
  { text: 'So.', start: 0.11, end: 1.04 },
  { text: 'Another mortal at my door,', start: 1.32, end: 3.36 },
  { text: 'soaked', start: 3.72, end: 4.11 },
  { text: 'by my storm.', start: 4.21, end: 5.83 },
  {
    text: 'Come in, come in, before the waves decide to keep you.',
    start: 6.37,
    end: 9.89,
    newLine: true,
  },
];
