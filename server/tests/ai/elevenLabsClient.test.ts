import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createSpeak, VOICE_ID, VOICE_TAG, wordCues } from '../../src/ai/elevenLabsClient.js';

/** Times for a text where every item takes a tenth of a second. */
function align(text: string) {
  const characters = Array.from(text);
  return {
    characters,
    character_start_times_seconds: characters.map((_, i) => i / 10),
    character_end_times_seconds: characters.map((_, i) => (i + 1) / 10),
  };
}

describe('wordCues', () => {
  it('gives each word its time, without the tag', () => {
    expect(wordCues('Hi, you.', align('[x] Hi, you.'))).toEqual([
      { text: 'Hi,', start: 0.4, end: 0.7 },
      { text: 'you.', start: 0.8, end: 1.2 },
    ]);
  });

  it('keeps the right times after an emoji', () => {
    expect(wordCues('🌊 sea', align('🌊 sea'))?.at(-1)).toEqual({
      text: 'sea',
      start: 0.2,
      end: 0.5,
    });
  });

  it('is null when the voice said something else', () => {
    expect(wordCues('Hello.', align('Goodbye.'))).toBeNull();
  });
});

describe('createSpeak', () => {
  const fetchFn = vi.fn<typeof fetch>();
  const speak = createSpeak('test-key', fetchFn);

  beforeEach(() => {
    fetchFn.mockReset();
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
  });
  afterEach(() => vi.restoreAllMocks());

  it('asks for the voice of the recordings and returns the audio with its words', async () => {
    fetchFn.mockResolvedValue(
      Response.json({
        audio_base64: Buffer.from('mp3').toString('base64'),
        alignment: align(`${VOICE_TAG}I am.`),
      }),
    );
    const speech = await speak('I am.');
    expect(speech?.audio.toString()).toBe('mp3');
    expect(speech?.cues.map((cue) => cue.text)).toEqual(['I', 'am.']);

    const [url, init] = fetchFn.mock.calls[0]!;
    expect(String(url)).toContain(`/${VOICE_ID}/with-timestamps`);
    expect(init?.headers).toMatchObject({ 'xi-api-key': 'test-key' });
    expect(JSON.parse(String(init?.body))).toEqual({
      text: `${VOICE_TAG}I am.`,
      model_id: 'eleven_v4',
      voice_settings: { stability: 0.5, similarity_boost: 0.75 },
    });
  });

  it.each([
    ['an error', () => Promise.resolve(new Response('no credits', { status: 401 }))],
    ['no network', () => Promise.reject(new Error('offline'))],
    ['no audio', () => Promise.resolve(Response.json({ alignment: align('I am.') }))],
    ['no times', () => Promise.resolve(Response.json({ audio_base64: 'bXAz', alignment: null }))],
    ['a null answer', () => Promise.resolve(Response.json(null))],
  ])('is null after %s', async (_name, answer) => {
    fetchFn.mockImplementation(answer);
    expect(await speak('I am.')).toBeNull();
    expect(console.error).toHaveBeenCalled();
  });
});
