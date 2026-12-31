/**
 * @module content/recordings
 *
 * The recordings of the lines Poseidon says that are written in the page and not on the server.
 * The audio is in `client/public/audio/poseidon/replies/`, and the times (seconds) are measured
 * from the pauses in it. When one of these lines is edited, record it again (a test checks this).
 */
import type { ReplyVoice } from '@museum/shared';
import type { TributeTier } from './tributes';

const FOLDER = '/audio/poseidon/replies';

/** `OPENING_GREETING` */
export const GREETING_VOICE: ReplyVoice = {
  src: `${FOLDER}/client-greeting.mp3`,
  cues: [
    { text: 'Speak,', start: 0.16, end: 0.82 },
    { text: 'mortal.', start: 0.92, end: 1.54 },
    { text: 'The ocean listens.', start: 2.08, end: 3.7 },
  ],
};

/** `ERROR_REPLY.immersion` */
export const UNREACHABLE_VOICE: ReplyVoice = {
  src: `${FOLDER}/sea-unreachable.mp3`,
  cues: [
    { text: 'The tides swallowed your words, mortal.', start: 0.16, end: 3.02 },
    { text: 'Speak again.', start: 3.44, end: 4.4 },
  ],
};

/**
 * `FORBIDDEN_OFFERING_REBUKE_TEXT`. The clip starts with him shouting the headline of the darkness
 * ("HOW DARE YOU MERE MORTAL", 0.1 to 2.5). That is not part of the message, so it has no cue.
 */
export const FORBIDDEN_OFFERING_VOICE: ReplyVoice = {
  src: `${FOLDER}/offering-filth.mp3`,
  cues: [
    { text: 'YOU CAST', start: 3, end: 3.72 },
    { text: 'FILTH UPON MY ALTAR?!', start: 3.9, end: 5.3 },
    { text: 'I WILL', start: 5.68, end: 6.34 },
    { text: 'TAKE YOUR VOICE.', start: 6.44, end: 7.76 },
  ],
};

/** `TRIBUTE_ACCEPTANCE_TEXT` */
export const TRIBUTE_ACCEPTANCE_VOICE: Readonly<Record<TributeTier, ReplyVoice>> = {
  minor: {
    src: `${FOLDER}/offering-minor.mp3`,
    cues: [
      { text: 'A modest gift.', start: 0.16, end: 1.58 },
      { text: 'My rage cools,', start: 2.14, end: 3.64 },
      { text: 'for now.', start: 3.92, end: 4.62 },
      { text: 'Speak with care, mortal.', start: 5.14, end: 7.1 },
    ],
  },
  medium: {
    src: `${FOLDER}/offering-medium.mp3`,
    cues: [
      { text: 'A worthy gift.', start: 0.18, end: 1.58 },
      { text: 'The tempest settles.', start: 2.16, end: 3.64 },
      { text: 'Speak with reverence, mortal.', start: 4.06, end: 6.2 },
    ],
  },
  grand: {
    src: `${FOLDER}/offering-grand.mp3`,
    cues: [
      { text: 'The depths roar their approval!', start: 0.12, end: 2.68 },
      { text: 'The sea lies smooth as glass.', start: 2.98, end: 5.68 },
      { text: 'Speak,', start: 6.12, end: 6.76 },
      { text: 'mortal.', start: 6.86, end: 7.4 },
    ],
  },
};
