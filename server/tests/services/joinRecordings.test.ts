import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import request from 'supertest';
import type { ChatResponse, ReplyVoice } from '@museum/shared';
import { createApp } from '../../src/app.js';
import { FRAME_SECONDS, joinFrames, readFrames } from '../../src/services/joinRecordings.js';
import { getJoinedRecording, RECORDINGS, recordedText } from '../../src/services/recordings.js';

const readFile = (src: string) =>
  readFileSync(new URL(`../../../client/public${src}`, import.meta.url));

const OPENINGS = RECORDINGS.filter((voice) => /\/opening-\w+(-\d)?\.mp3$/.test(voice.src));

describe('readFrames', () => {
  it.each(RECORDINGS.map((voice) => [voice.src, voice] as const))(
    '%s can be joined: right format, and as long as its times say',
    (src, voice) => {
      const { data, count } = readFrames(readFile(src));
      // The first frame may not borrow data from an earlier one, or the join would click.
      expect(((data[4]! << 1) | (data[5]! >> 7)) & 0x1ff).toBe(0);
      const silenceAfter = count * FRAME_SECONDS - voice.cues.at(-1)!.end;
      expect(silenceAfter).toBeGreaterThan(-0.05);
      expect(silenceAfter).toBeLessThan(1.5);
    },
  );

  it.each([
    ['nothing', Buffer.alloc(0)],
    ['something else', Buffer.from('not an mp3 file')],
    ['a file cut short', readFile(OPENINGS[0]!.src).subarray(0, -10)],
  ])('refuses %s', (_name, file) => {
    expect(() => readFrames(file)).toThrow();
  });
});

describe('joinFrames', () => {
  it('has every frame of both, with the silence between them', () => {
    const first = readFrames(readFile('/audio/poseidon/replies/opening-greeting.mp3'));
    const second = readFrames(readFile('/audio/poseidon/replies/god_zeus.mp3'));
    const joined = joinFrames(first, 3, second);
    expect(readFrames(joined).count).toBe(first.count + 3 + second.count);
    expect(joined.subarray(0, first.data.length)).toEqual(first.data);
    expect(joined.subarray(-second.data.length)).toEqual(second.data);
  });
});

describe('an opening and an answer together', () => {
  /** A new visitor, without AI_VOICE. */
  function visitor() {
    const app = createApp();
    let sessionId: string | undefined;
    const say = async (text: string) => {
      const body: ChatResponse = (
        await request(app).post('/api/chat').send({ text, mode: 'immersion', sessionId })
      ).body;
      sessionId = body.sessionId;
      return body.reply;
    };
    return { app, say };
  }

  /** Checks that a joined voice says the text, in order, with a natural pause at the join. */
  function expectJoined(voice: ReplyVoice | undefined, text: string, opening: ReplyVoice) {
    expect(recordedText(voice!)).toBe(text);
    const times = voice!.cues.flatMap((cue) => [cue.start, cue.end]);
    expect(times).toEqual([...times].sort((a, b) => a - b));
    const join = opening.cues.length;
    const pause = voice!.cues[join]!.start - voice!.cues[join - 1]!.end;
    expect(pause).toBeGreaterThan(0.4);
    expect(pause).toBeLessThan(0.8);
  }

  it.each([
    ['Hello, who is Zeus?', 'opening-greeting'],
    ['Thank you, who is Zeus?', 'opening-thanks'],
    ['Sorry, who is Zeus?', 'opening-apology'],
    ['My name is Anna, who is Zeus?', 'opening-introduction'],
  ])('"%s" is spoken from the opening to the end, without AI_VOICE', async (text, opening) => {
    const { app, say } = visitor();
    const reply = await say(text);
    expect(reply.voice?.src).toBe(`/api/voice/${opening}--god_zeus.mp3`);
    const first = OPENINGS.find((voice) => voice.src.endsWith(`/${opening}.mp3`))!;
    expectJoined(reply.voice, reply.text, first);

    const audio = await request(app).get(reply.voice!.src);
    expect(audio.status).toBe(200);
    expect(audio.headers['content-type']).toBe('audio/mpeg');
    // The sound lasts until just after the last word.
    const seconds = readFrames(audio.body).count * FRAME_SECONDS;
    expect(seconds - reply.voice!.cues.at(-1)!.end).toBeGreaterThan(0);
    expect(seconds - reply.voice!.cues.at(-1)!.end).toBeLessThan(1);
  });

  it('is spoken with the sharp opening after an insult', async () => {
    const { say } = visitor();
    await say('You are weak');
    const reply = await say('Who is Zeus?');
    const first = OPENINGS.find((voice) => reply.text.startsWith(recordedText(voice)))!;
    expect(first.src).toMatch(/opening-(agitated|furious)/);
    expectJoined(reply.voice, reply.text, first);
  });

  it('is made once and then kept', () => {
    const joined = getJoinedRecording('opening-greeting--god_hera');
    expect(joined).toBeDefined();
    expect(getJoinedRecording('opening-greeting--god_hera')).toBe(joined);
  });

  it.each([
    'opening-greeting',
    'opening-greeting--nobody',
    'opening-greeting--god_zeus--god_hera',
    '..%2F..%2Fpackage--god_zeus',
  ])('gives 404 for "%s"', async (name) => {
    expect((await request(createApp()).get(`/api/voice/${name}.mp3`)).status).toBe(404);
  });
});
