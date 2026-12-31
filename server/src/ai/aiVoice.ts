/**
 * @module ai/aiVoice
 *
 * Gives a voice to the replies that have no recording: the AI's answers, and
 * replies put together from names or single sentences ("Ask instead of Triton").
 * Unlike Poseidon's own lines (services/recordings.ts) they are spoken when they
 * are written.
 *
 * Rules:
 * - Only Immersion Mode replies of the kinds in SPOKEN_KINDS, and only when the
 *   visitor has the voice on. Text sent by a visitor is never spoken.
 * - Lists of sources stay silent: they are long and hard to follow by ear.
 * - An opening and an answer that are both recorded are joined, not spoken again
 *   (services/recordings.ts). If that fails they stay silent, to save the daily limit.
 * - Any failure, or a used-up daily limit, leaves the reply as text only.
 *
 * ElevenLabs is reached through a `Speak` function (see elevenLabsClient.ts),
 * so tests pass a fake one and never call the real API.
 */
import { randomUUID } from 'node:crypto';
import type { ChatReply, ReplyKind, VoiceCue } from '@museum/shared';
import { SOURCES_LINE } from '../services/followUps.js';
import { isTwoRecordings } from '../services/recordings.js';

/** A spoken text: the MP3 file, and when each word is heard. */
export interface Speech {
  audio: Buffer;
  cues: VoiceCue[];
}

/** Speaks a text. Resolves to null when it could not be spoken. */
export type Speak = (text: string) => Promise<Speech | null>;

/** Default for `AI_VOICE_DAILY_CHARACTERS`: about 20 answers. */
export const DEFAULT_VOICE_DAILY_CHARACTERS = 4000;

/**
 * Wraps `speak` so it speaks at most `limit` characters per UTC day. A text that
 * does not fit in what is left is not spoken.
 *
 * @param now - The clock. Tests pass a fake one.
 */
export function limitCharactersPerDay(
  speak: Speak,
  limit: number,
  now: () => Date = () => new Date(),
): Speak {
  let day = '';
  let used = 0;
  return async (text) => {
    const today = now().toISOString().slice(0, 10);
    if (today !== day) {
      day = today;
      used = 0;
    }
    if (used + text.length > limit) return null;
    // Counted first, because a call that fails halfway may still be charged.
    used += text.length;
    return speak(text);
  };
}

/** How many spoken texts are remembered. The oldest go first. */
export const MAX_REMEMBERED = 50;

/**
 * Wraps `speak` so the same text is only spoken, and paid for, once while it is
 * remembered. A text that could not be spoken is tried again the next time.
 */
export function rememberSpeech(speak: Speak, max: number = MAX_REMEMBERED): Speak {
  const spoken = new Map<string, Promise<Speech | null>>();
  return async (text) => {
    const known = spoken.get(text);
    if (known) return known;
    // Kept before it is ready, so two visitors who ask at once share it.
    const speech = speak(text);
    spoken.set(text, speech);
    for (const oldest of spoken.keys()) {
      if (spoken.size <= max) break;
      spoken.delete(oldest);
    }
    const forget = () => {
      if (spoken.get(text) === speech) spoken.delete(text);
    };
    try {
      const result = await speech;
      if (!result) forget();
      return result;
    } catch (error) {
      forget();
      throw error;
    }
  };
}

/** How many clips are kept. The oldest go first. A clip is a few hundred KB. */
export const MAX_CLIPS = 50;

/** The newest spoken replies, in memory. The browser fetches each one by its id. */
export class ClipStore {
  private readonly clips = new Map<string, Buffer>();

  constructor(private readonly max: number = MAX_CLIPS) {}

  /** Keeps a clip and returns its id. */
  add(audio: Buffer): string {
    const id = randomUUID();
    this.clips.set(id, audio);
    for (const oldest of this.clips.keys()) {
      if (this.clips.size <= this.max) break;
      this.clips.delete(oldest);
    }
    return id;
  }

  get(id: string): Buffer | undefined {
    return this.clips.get(id);
  }
}

/** What the chat needs to speak: who speaks, and where the clips are kept. */
export interface AiVoice {
  speak: Speak;
  clips: ClipStore;
}

/** The kinds that may be spoken. Never "care": it may be for a visitor in danger. */
const SPOKEN_KINDS: ReadonlySet<ReplyKind> = new Set(['ai', 'answer', 'help', 'notFound']);

/** Whether a reply without a recording should be spoken. */
function isSpoken({ mode, kind, text, voice }: ChatReply): boolean {
  return (
    mode === 'immersion' &&
    !voice &&
    SPOKEN_KINDS.has(kind) &&
    !text.includes(SOURCES_LINE) &&
    !isTwoRecordings(text)
  );
}

/** The reply with its voice, or unchanged when it should have none. Never throws. */
export async function withAiVoice(
  reply: ChatReply,
  isWanted: boolean,
  voice: AiVoice | null,
): Promise<ChatReply> {
  if (!voice || !isWanted || !isSpoken(reply)) return reply;
  try {
    const speech = await voice.speak(reply.text);
    if (!speech) return reply;
    const id = voice.clips.add(speech.audio);
    return { ...reply, voice: { src: `/api/voice/${id}.mp3`, cues: speech.cues } };
  } catch (error) {
    console.error('AI voice failed:', error);
    return reply;
  }
}
