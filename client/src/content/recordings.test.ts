import { describe, expect, it } from 'vitest';
import { ERROR_REPLY, OPENING_GREETING } from '../hooks/useMuseum';
import {
  FORBIDDEN_OFFERING_VOICE,
  GREETING_VOICE,
  TRIBUTE_ACCEPTANCE_VOICE,
  UNREACHABLE_VOICE,
} from './recordings';
import {
  FORBIDDEN_OFFERING_REBUKE_TEXT,
  TRIBUTE_ACCEPTANCE_TEXT,
  WRATH_BLACKOUT_HEADLINE_LINES,
} from './tributes';

/** The audio files that exist. Nothing is loaded. */
const FILES = Object.keys(import.meta.glob('/public/audio/poseidon/replies/*.mp3'));

describe('recordings of the lines in the page', () => {
  it.each([
    ['the greeting', GREETING_VOICE, OPENING_GREETING],
    ['the error line', UNREACHABLE_VOICE, ERROR_REPLY.immersion],
    ['the forbidden offering', FORBIDDEN_OFFERING_VOICE, FORBIDDEN_OFFERING_REBUKE_TEXT],
    ['a small offering', TRIBUTE_ACCEPTANCE_VOICE.minor, TRIBUTE_ACCEPTANCE_TEXT.minor],
    ['a medium offering', TRIBUTE_ACCEPTANCE_VOICE.medium, TRIBUTE_ACCEPTANCE_TEXT.medium],
    ['a grand offering', TRIBUTE_ACCEPTANCE_VOICE.grand, TRIBUTE_ACCEPTANCE_TEXT.grand],
  ])('%s has its file, the same words as the text, and its times in order', (_, voice, text) => {
    expect(FILES).toContain(`/public${voice.src}`);
    expect(voice.cues.map((cue) => cue.text).join(' ')).toBe(text);
    const times = voice.cues.flatMap((cue) => [cue.start, cue.end]);
    expect(times).toEqual([...times].sort((a, b) => a - b));
  });

  it('keeps the headline that is shouted at the start of the forbidden offering clip', () => {
    // Recorded in offering-filth.mp3. If this changes, record that clip again.
    expect(WRATH_BLACKOUT_HEADLINE_LINES.join(' ')).toBe('HOW DARE YOU MERE MORTAL');
  });
});
