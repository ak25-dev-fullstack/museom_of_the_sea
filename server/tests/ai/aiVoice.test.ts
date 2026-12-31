import { describe, expect, it, vi } from 'vitest';
import {
  ClipStore,
  limitCharactersPerDay,
  rememberSpeech,
  type Speak,
} from '../../src/ai/aiVoice.js';

describe('limitCharactersPerDay', () => {
  it('speaks what fits in the day, and starts again the next UTC day', async () => {
    let now = new Date('2026-12-28T10:00:00Z');
    const speak = vi.fn<Speak>(async () => ({ audio: Buffer.from('mp3'), cues: [] }));
    const limited = limitCharactersPerDay(speak, 10, () => now);
    expect(await limited('123456')).not.toBeNull();
    expect(await limited('123456')).toBeNull();
    expect(await limited('1234')).not.toBeNull();
    expect(speak).toHaveBeenCalledTimes(2);

    now = new Date('2026-12-29T00:00:01Z');
    expect(await limited('123456')).not.toBeNull();
  });
});

describe('rememberSpeech', () => {
  const speech = { audio: Buffer.from('mp3'), cues: [] };

  it('speaks the same text once, also when it is asked for twice at once', async () => {
    const speak = vi.fn<Speak>(async () => speech);
    const remembered = rememberSpeech(speak);
    expect(await Promise.all([remembered('a'), remembered('a')])).toEqual([speech, speech]);
    expect(await remembered('a')).toBe(speech);
    expect(speak).toHaveBeenCalledTimes(1);
  });

  it('tries again after a failure', async () => {
    const speak = vi
      .fn<Speak>()
      .mockResolvedValueOnce(null)
      .mockRejectedValueOnce(new Error('no'))
      .mockResolvedValue(speech);
    const remembered = rememberSpeech(speak);
    expect(await remembered('a')).toBeNull();
    await expect(remembered('a')).rejects.toThrow('no');
    expect(await remembered('a')).toBe(speech);
  });

  it('forgets the oldest text when it is full', async () => {
    const speak = vi.fn<Speak>(async () => speech);
    const remembered = rememberSpeech(speak, 2);
    for (const text of ['a', 'b', 'c', 'c', 'a']) await remembered(text);
    expect(speak.mock.calls.flat()).toEqual(['a', 'b', 'c', 'a']);
  });
});

describe('ClipStore', () => {
  it('drops the oldest clip when it is full', () => {
    const clips = new ClipStore(2);
    const ids = ['a', 'b', 'c'].map((text) => clips.add(Buffer.from(text)));
    expect(ids.map((id) => clips.get(id)?.toString())).toEqual([undefined, 'b', 'c']);
  });
});
