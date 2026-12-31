/**
 * @module services/joinRecordings
 *
 * Joins two of Poseidon's recordings into one MP3 file: an opening and the answer
 * after it ("Greetings, mortal." and "I am Poseidon...").
 *
 * An MP3 file is a row of frames, each 26 ms of sound, so the frames of two files
 * can be put in one row without decoding them. Silent frames between them let the
 * first part fade out and make a short pause, so the join has no click.
 *
 * This only works because every recording has the same format: 128 kbit/s,
 * 44.1 kHz, mono. Any other file is refused.
 */

const SAMPLE_RATE = 44_100;
const SAMPLES_PER_FRAME = 1152;
/** How long one frame sounds. */
export const FRAME_SECONDS = SAMPLES_PER_FRAME / SAMPLE_RATE;

/** Frames are this long, or one byte longer when their padding bit is set. */
const FRAME_BYTES = Math.floor((144 * 128_000) / SAMPLE_RATE);
/** The start of every frame in our format, with the padding bit off. */
const FRAME_START = [0xff, 0xfb, 0x90, 0xc0] as const;
/** The first frame often holds facts about the file instead of sound. They start here. */
const INFO_OFFSET = 21;

/** A frame of silence: a frame with nothing in it. */
const SILENT_FRAME = Buffer.concat([Buffer.from(FRAME_START)], FRAME_BYTES);

/** The frames of a recording that have sound, without the notes around them. */
export interface Frames {
  data: Buffer;
  count: number;
}

/** Where the sound starts: some files have a tag with notes in front of it. */
function skipTag(mp3: Buffer): number {
  if (mp3.toString('latin1', 0, 3) !== 'ID3') return 0;
  // The length of the tag is written with 7 bits in each byte.
  return 10 + mp3.subarray(6, 10).reduce((length, byte) => length * 128 + byte, 0);
}

/**
 * Finds the frames of an MP3 file.
 *
 * @throws {Error} If the file is not in the format of the recordings.
 */
export function readFrames(mp3: Buffer): Frames {
  let start = skipTag(mp3);
  let count = 0;
  let at = start;
  while (at < mp3.length) {
    const padding = ((mp3[at + 2] ?? 0) >> 1) & 1;
    const isOurFormat =
      mp3[at] === FRAME_START[0] &&
      mp3[at + 1] === FRAME_START[1] &&
      ((mp3[at + 2] ?? 0) & ~2) === FRAME_START[2] &&
      ((mp3[at + 3] ?? 0) & 0xc0) === FRAME_START[3];
    const end = at + FRAME_BYTES + padding;
    if (!isOurFormat || end > mp3.length) {
      throw new Error('Not a 128 kbit/s, 44.1 kHz, mono MP3 file.');
    }
    const label = mp3.toString('latin1', at + INFO_OFFSET, at + INFO_OFFSET + 4);
    // The facts would be wrong for the joined file, so they are left out.
    if (at === start && (label === 'Info' || label === 'Xing')) start = end;
    else count += 1;
    at = end;
  }
  if (count === 0) throw new Error('An MP3 file with no sound.');
  return { data: mp3.subarray(start), count };
}

/** Puts two recordings in one file, with `silentFrames` frames of silence between them. */
export function joinFrames(first: Frames, silentFrames: number, second: Frames): Buffer {
  const pause = Array.from({ length: silentFrames }, () => SILENT_FRAME);
  return Buffer.concat([first.data, ...pause, second.data]);
}
