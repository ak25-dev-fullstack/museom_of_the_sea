/**
 * @module services/recordings
 *
 * The replies Poseidon has recorded, for Immersion Mode. The audio files are in
 * `client/public/audio/poseidon/replies/`.
 *
 * A recording belongs to an entry's `poseidonDialogue`, its `poseidonMore` or one
 * of his lines, not to a question: every question that gets those words gets it.
 * A reply with other words in it has none, so the voice never says something else
 * than the text. An opening (`opening-*.json`) and an answer ("Greetings, mortal.
 * I am Poseidon...") are joined into one recording, served by `routes/voice.ts`.
 *
 * To add one: put the audio in that folder and its phrases in a JSON file in
 * `server/src/data/recordings/`, which is read when the server starts. The first
 * five are listed here. When a recorded entry or line is edited, record it again
 * or remove its recording (a test checks this).
 */
import { readdirSync, readFileSync } from 'node:fs';
import { basename } from 'node:path';
import type { ChatReply, ReplyVoice, VoiceCue } from '@museum/shared';
import { FRAME_SECONDS, joinFrames, readFrames, type Frames } from './joinRecordings.js';

const FOLDER = '/audio/poseidon/replies';

/** The audio files. The page loads single recordings from here itself. */
const AUDIO_FOLDER = new URL(`../../../client/public${FOLDER}/`, import.meta.url);

const DATA_FOLDER = new URL('../data/recordings/', import.meta.url);

/** Whether `value` has the shape of a recording. */
function isReplyVoice(value: unknown): value is ReplyVoice {
  const voice = value as Partial<ReplyVoice> | null;
  return (
    typeof voice?.src === 'string' &&
    Array.isArray(voice.cues) &&
    voice.cues.length > 0 &&
    voice.cues.every(
      (cue: Partial<VoiceCue> | null) =>
        typeof cue?.text === 'string' &&
        typeof cue.start === 'number' &&
        typeof cue.end === 'number',
    )
  );
}

/**
 * Reads every recording in a folder.
 *
 * @throws {Error} If a file is not JSON or not a recording, so the server stops at start-up.
 */
export function loadRecordings(folder: URL = DATA_FOLDER): ReplyVoice[] {
  return readdirSync(folder)
    .filter((name) => name.endsWith('.json'))
    .sort()
    .map((name) => {
      let voice: unknown;
      try {
        voice = JSON.parse(readFileSync(new URL(name, folder), 'utf8'));
      } catch {
        throw new Error(`Recording is not valid JSON: ${name}`);
      }
      if (!isReplyVoice(voice)) {
        throw new Error(`Recording needs a src and cues with text, start and end: ${name}`);
      }
      return voice;
    });
}

/** The first five recordings. The times (seconds) are measured from the pauses in the audio. */
const FIRST_RECORDINGS: readonly ReplyVoice[] = [
  // The entry god_poseidon
  {
    src: `${FOLDER}/who-are-you.mp3`,
    cues: [
      { text: 'I am Poseidon.', start: 0.04, end: 1.72 },
      { text: 'Earth-shaker,', start: 2.02, end: 3.2 },
      { text: 'Lord of Horses, Saviour of Ships.', start: 3.32, end: 6.8 },
      { text: 'Bring offerings, and I calm the swell.', start: 7.2, end: 10.64 },
      {
        text: 'Test my pride, and you will learn why sailors still pray.',
        start: 11.22,
        end: 16.22,
      },
    ],
  },
  // The entry god_odysseus
  {
    src: `${FOLDER}/odysseus.mp3`,
    cues: [
      { text: 'Odysseus.', start: 0.14, end: 1.24 },
      { text: 'He blinded my son,', start: 1.68, end: 3.36 },
      { text: 'sailed off laughing, and shouted his own name,', start: 3.68, end: 7.48 },
      { text: 'so I knew whom to drown.', start: 7.62, end: 9.68 },
      { text: 'I gave him ten years to regret it.', start: 11.04, end: 13.68 },
    ],
  },
  // The entry on the Great Pacific Garbage Patch
  {
    src: `${FOLDER}/plastic.mp3`,
    cues: [
      { text: 'Your ancestors gave me clay and bronze.', start: 0, end: 3.6 },
      { text: 'The sea could turn those to reef and sand.', start: 4.28, end: 8.24 },
      { text: 'You give me plastic that never dies.', start: 8.56, end: 11.68 },
      {
        text: 'It strangles my turtles, and its dust has reached my deepest trenches.',
        start: 11.9,
        end: 17.28,
      },
    ],
  },
  // An insult while he is calm (MORE_INSULT_LINES in lineVariants.ts)
  {
    src: `${FOLDER}/you-are-weak.mp3`,
    cues: [
      { text: 'Bold words from someone made of water.', start: 0.16, end: 4.4 },
      { text: 'My water.', start: 5.22, end: 6.34 },
    ],
  },
  // An apology (SMALL_TALK_REPLIES in selfReplies.ts)
  {
    src: `${FOLDER}/apology.mp3`,
    cues: [
      { text: 'Your words are heard.', start: 0.1, end: 2.1 },
      { text: 'The', start: 2.4, end: 2.8 },
      { text: 'waters calm,', start: 3.28, end: 4.9 },
      { text: 'for now.', start: 5.42, end: 6.34 },
    ],
  },
];

/** Every recording. */
export const RECORDINGS: readonly ReplyVoice[] = [...FIRST_RECORDINGS, ...loadRecordings()];

/** The words of a recording. */
export function recordedText(voice: ReplyVoice): string {
  return voice.cues.map((cue) => cue.text).join(' ');
}

const BY_TEXT: ReadonlyMap<string, ReplyVoice> = new Map(
  RECORDINGS.map((voice) => [recordedText(voice), voice]),
);

/** The name of a recording: its file without the folder and ".mp3". */
const nameOf = (voice: ReplyVoice): string => basename(voice.src, '.mp3');

const BY_NAME: ReadonlyMap<string, ReplyVoice> = new Map(
  RECORDINGS.map((voice) => [nameOf(voice), voice]),
);

/** Two recordings that are heard one after the other. */
type Pair = readonly [first: ReplyVoice, second: ReplyVoice];

/** The opening and the answer a text is made of, or null when it is not two recordings. */
function findPair(text: string): Pair | null {
  for (const { index } of text.matchAll(/ /g)) {
    const first = BY_TEXT.get(text.slice(0, index));
    const second = first && BY_TEXT.get(text.slice(index + 1));
    if (second) return [first, second];
  }
  return null;
}

/**
 * Whether a text is two recordings one after the other: an opening and an answer
 * ("Greetings, mortal. I am Poseidon...").
 */
export function isTwoRecordings(text: string): boolean {
  return findPair(text) !== null;
}

/** Silence he leaves between an opening and an answer, about as long as between two sentences. */
const PAUSE_SECONDS = 0.5;

/** Stands between the two names in the address of a joined recording. */
const JOINT = '--';

const readRecording = (voice: ReplyVoice): Frames =>
  readFrames(readFileSync(new URL(nameOf(voice) + '.mp3', AUDIO_FOLDER)));

/**
 * How many silent frames go between two recordings. The silence they already have
 * at the end and the start counts too. There is always one, so the first can fade out.
 */
function silentFramesBetween([first, second]: Pair, firstFrames: number): number {
  const silenceAfter = firstFrames * FRAME_SECONDS - (first.cues.at(-1)?.end ?? 0);
  const silenceBefore = second.cues[0]?.start ?? 0;
  const missing = PAUSE_SECONDS - silenceAfter - silenceBefore;
  return Math.max(1, Math.round(missing / FRAME_SECONDS));
}

/** The voice of each pair that was asked for. Small: only an address and the times. */
const joinedVoices = new Map<string, ReplyVoice>();

/** One recording that says a pair, with the times of the second part moved to match. */
function joinVoices(pair: Pair): ReplyVoice {
  const [first, second] = pair;
  const name = nameOf(first) + JOINT + nameOf(second);
  let voice = joinedVoices.get(name);
  if (!voice) {
    const { count } = readRecording(first);
    const shift = (count + silentFramesBetween(pair, count)) * FRAME_SECONDS;
    const move = (seconds: number) => Number((seconds + shift).toFixed(3));
    voice = {
      src: `/api/voice/${name}.mp3`,
      cues: [
        ...first.cues,
        ...second.cues.map((cue) => ({ ...cue, start: move(cue.start), end: move(cue.end) })),
      ],
    };
    joinedVoices.set(name, voice);
  }
  return voice;
}

/** How many joined files are kept in memory. They are a few hundred KB each. */
const MAX_JOINED_FILES = 50;

const joinedFiles = new Map<string, Buffer>();

/**
 * The audio of a joined recording, by the name in its address
 * ("opening-greeting--god_zeus"). It is made the first time and then kept. The
 * oldest go first, and are made again when somebody asks.
 *
 * @returns The MP3 file, or undefined when the name is not two recordings.
 */
export function getJoinedRecording(name: string): Buffer | undefined {
  const known = joinedFiles.get(name);
  if (known) return known;
  // Only names from the list are used, so an address can't reach any other file.
  const [first, second, ...rest] = name.split(JOINT).map((part) => BY_NAME.get(part));
  if (!first || !second || rest.length > 0) return undefined;

  const start = readRecording(first);
  const audio = joinFrames(
    start,
    silentFramesBetween([first, second], start.count),
    readRecording(second),
  );
  joinedFiles.set(name, audio);
  for (const oldest of joinedFiles.keys()) {
    if (joinedFiles.size <= MAX_JOINED_FILES) break;
    joinedFiles.delete(oldest);
  }
  return audio;
}

/** The recording that says a text, joined from two when needed. */
function findVoice(text: string): ReplyVoice | undefined {
  const voice = BY_TEXT.get(text);
  if (voice) return voice;
  const pair = findPair(text);
  if (!pair) return undefined;
  try {
    return joinVoices(pair);
  } catch (error) {
    // The visitor still gets the text.
    console.error('Joining two recordings failed:', error);
    return undefined;
  }
}

/** The reply with its recording, or unchanged when it has none. Call it once the text is final. */
export function withRecording(reply: ChatReply): ChatReply {
  const voice = reply.mode === 'immersion' ? findVoice(reply.text) : undefined;
  return voice ? { ...reply, voice } : reply;
}
