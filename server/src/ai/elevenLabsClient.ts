/**
 * @module ai/elevenLabsClient
 *
 * Asks ElevenLabs to speak a text in Poseidon's voice, with the time of every
 * character. Used by aiVoice.ts when `AI_VOICE=true` in `server/.env`.
 *
 * The voice, model and settings are those of his recordings, so both sound the
 * same. Any error returns null and is logged. The API key stays on the server.
 *
 * API: https://elevenlabs.io/docs/api-reference/text-to-speech/convert-with-timestamps
 */
import type { VoiceCue } from '@museum/shared';
import type { Speak, Speech } from './aiVoice.js';

/** "Victor - Deep, Malevolent and Ancient", the voice of the recordings. */
export const VOICE_ID = 'cPoqAvGWCPfCfyPMwe4z';
export const VOICE_MODEL = 'eleven_v4';

/** An instruction for the voice, as in the recordings. It is not spoken. */
export const VOICE_TAG = '[deep voice] ';

/** Give up after this long. The client waits 25 seconds, and the AI's answer may take 10 of them. */
export const VOICE_TIMEOUT_MS = 12_000;

const URL_WITH_TIMES = `https://api.elevenlabs.io/v1/text-to-speech/${VOICE_ID}/with-timestamps?output_format=mp3_44100_128`;

/** The characters of the spoken text, with when each is heard (seconds). */
interface Alignment {
  characters: string[];
  character_start_times_seconds: number[];
  character_end_times_seconds: number[];
}

function isArrayOf(value: unknown, type: 'string' | 'number'): boolean {
  return Array.isArray(value) && value.every((item) => typeof item === type);
}

function isAlignment(value: unknown): value is Alignment {
  const alignment = value as Partial<Alignment> | null | undefined;
  const count = alignment?.characters?.length;
  return (
    isArrayOf(alignment?.characters, 'string') &&
    isArrayOf(alignment?.character_start_times_seconds, 'number') &&
    isArrayOf(alignment?.character_end_times_seconds, 'number') &&
    alignment?.character_start_times_seconds?.length === count &&
    alignment?.character_end_times_seconds?.length === count
  );
}

/**
 * When each word of `text` is heard. Null when `text` is not in the alignment,
 * because then the voice and the words on screen could differ.
 */
export function wordCues(text: string, alignment: Alignment): VoiceCue[] | null {
  // The alignment also has the tag, so find where the text itself starts.
  const from = alignment.characters.join('').indexOf(text);
  if (from < 0) return null;
  // An item can be more than one unit long (an emoji), so look items up by position.
  const itemAt = alignment.characters.flatMap((item, i) => Array.from(item.split(''), () => i));
  return Array.from(text.matchAll(/\S+/g), (match) => {
    const first = from + match.index;
    return {
      text: match[0],
      start: alignment.character_start_times_seconds[itemAt[first] ?? 0] ?? 0,
      end: alignment.character_end_times_seconds[itemAt[first + match[0].length - 1] ?? 0] ?? 0,
    };
  });
}

/** Checks the response by hand. Null unless it has audio and a time for every word. */
export function parseSpeech(text: string, value: unknown): Speech | null {
  const { audio_base64: audio, alignment } = (value ?? {}) as Record<string, unknown>;
  if (typeof audio !== 'string' || audio === '' || !isAlignment(alignment)) return null;
  const cues = wordCues(text, alignment);
  return cues && cues.length > 0 ? { audio: Buffer.from(audio, 'base64'), cues } : null;
}

/**
 * Builds a Speak function that calls ElevenLabs.
 *
 * @param apiKey - `ELEVENLABS_API_KEY`.
 * @param fetchFn - Tests pass a fake one.
 */
export function createSpeak(apiKey: string, fetchFn: typeof fetch = fetch): Speak {
  return async (text) => {
    try {
      const response = await fetchFn(URL_WITH_TIMES, {
        method: 'POST',
        headers: { 'xi-api-key': apiKey, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          text: VOICE_TAG + text,
          model_id: VOICE_MODEL,
          voice_settings: { stability: 0.5, similarity_boost: 0.75 },
        }),
        signal: AbortSignal.timeout(VOICE_TIMEOUT_MS),
      });
      if (!response.ok) {
        const why = (await response.text()).slice(0, 300);
        console.error(`AI voice: ElevenLabs error ${response.status}: ${why}`);
        return null;
      }
      const speech = parseSpeech(text, await response.json());
      if (!speech) console.error('AI voice: the answer from ElevenLabs could not be used.');
      return speech;
    } catch (error) {
      const isTimeout = error instanceof Error && error.name === 'TimeoutError';
      console.error('AI voice failed:', isTimeout ? 'ElevenLabs took too long.' : error);
      return null;
    }
  };
}
