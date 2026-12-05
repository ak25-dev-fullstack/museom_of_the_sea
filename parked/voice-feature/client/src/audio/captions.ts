/**
 * @module audio/captions
 *
 * Word-by-word timing for spoken captions. A recording is described as a few
 * timed phrases (found from the pauses in the audio); within a phrase each word
 * is given a start time in proportion to its length, which tracks normal speech
 * closely enough for captions. Pure functions, so the timing is easy to test.
 */

/** One spoken phrase of a recording, with when it is heard (seconds). */
export interface CaptionCue {
  text: string;
  start: number;
  end: number;
  /** Start a new caption line with this phrase (the first phrase always does). */
  newLine?: boolean;
}

/** A word and the moment (seconds into the audio) it is spoken. */
export interface TimedWord {
  text: string;
  at: number;
}

/** One caption line: the words shown together on screen. */
export type CaptionLine = TimedWord[];

/**
 * Splits timed phrases into lines of timed words.
 *
 * @param cues - The phrases, in the order they are spoken.
 * @returns The caption lines, each word with its start time.
 */
export function timeWords(cues: readonly CaptionCue[]): CaptionLine[] {
  const lines: CaptionLine[] = [];
  for (const [i, cue] of cues.entries()) {
    const words = cue.text.split(/\s+/).filter(Boolean);
    const totalChars = words.reduce((sum, w) => sum + w.length, 0);
    const span = cue.end - cue.start;
    let before = 0;
    const timed = words.map((text) => {
      const at = cue.start + (totalChars ? (before / totalChars) * span : 0);
      before += text.length;
      return { text, at };
    });
    const current = lines.at(-1);
    if (i === 0 || cue.newLine || !current) lines.push(timed);
    else current.push(...timed);
  }
  return lines;
}

/** What to show at a moment: which line, and how many of its words. */
export interface CaptionState {
  line: number;
  shown: number;
}

/**
 * Works out the caption at a point in the audio. A line stays up until the
 * next one starts.
 *
 * @param lines - From {@link timeWords}.
 * @param time - Seconds into the audio.
 * @returns The line and the number of its words spoken so far, or `null` before the first word.
 */
export function captionAt(lines: readonly CaptionLine[], time: number): CaptionState | null {
  let line = -1;
  for (const [i, words] of lines.entries()) {
    const first = words[0];
    if (first && first.at <= time) line = i;
  }
  if (line < 0) return null;
  const shown = lines[line]?.filter((w) => w.at <= time).length ?? 0;
  return { line, shown };
}
