/**
 * @module ai/aiVoice
 *
 * Gives the AI's answers a voice. They are new every time, so unlike Poseidon's
 * own lines (services/recordings.ts) they are spoken when they are written.
 *
 * Rules:
 * - Only Immersion Mode replies of kind "ai", and only when the visitor has the
 *   voice on. Text sent by a visitor is never spoken.
 * - Any failure, or a used-up daily limit, leaves the reply as text only.
 *
 * ElevenLabs is reached through a `Speak` function (see elevenLabsClient.ts),
 * so tests pass a fake one and never call the real API.
 */
import { randomUUID } from 'node:crypto';
import type { ChatReply, VoiceCue } from '@museum/shared';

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

/** How many clips are kept. The oldest go first. A clip is a few hundred KB. */
export const MAX_CLIPS = 50;

/** The newest spoken answers, in memory. The browser fetches each one by its id. */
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

/** The reply with its voice, or unchanged when it should have none. Never throws. */
export async function withAiVoice(
  reply: ChatReply,
  isWanted: boolean,
  voice: AiVoice | null,
): Promise<ChatReply> {
  if (!voice || !isWanted || reply.kind !== 'ai' || reply.mode !== 'immersion') return reply;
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
