import { existsSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { describe, expect, it } from 'vitest';
import request from 'supertest';
import type { ChatMode, ChatResponse } from '@museum/shared';
import { createApp } from '../../src/app.js';
import { getContent } from '../../src/content/loadContent.js';
import { CARE_TEXT } from '../../src/services/care.js';
import { FALLBACK_TEXT } from '../../src/services/chatService.js';
import { HELP_TEXT } from '../../src/services/help.js';
import {
  MORE_FALLBACK,
  MORE_INSULT_LINES,
  MORE_SMALL_TALK,
} from '../../src/services/lineVariants.js';
import { FAVOURITE_SONG_TEXT } from '../../src/services/music.js';
import {
  APOLOGY_HINT,
  INSULT_LINES,
  LOCKED_TEXT,
  MOOD_LEADS,
  NO_PARDON_TEXT,
  PARDON_TEXT,
} from '../../src/services/patience.js';
import {
  loadRecordings,
  RECORDINGS,
  recordedText,
  withRecording,
} from '../../src/services/recordings.js';
import {
  INTRODUCTION_LEAD,
  SELF_REPLIES,
  SMALL_TALK_LEADS,
  SMALL_TALK_REPLIES,
} from '../../src/services/selfReplies.js';

const FOLDER = '/audio/poseidon/replies';

/** One visitor talking to a fresh app. */
function visitor() {
  const app = createApp();
  let sessionId: string | undefined;
  return async (text: string, mode: ChatMode = 'immersion'): Promise<ChatResponse> => {
    const { body } = await request(app).post('/api/chat').send({ text, mode, sessionId });
    sessionId = body.sessionId;
    return body;
  };
}

/** Sends `text` as new visitors until he picks the line that starts with `start`. */
async function untilLine(text: string, start: string): Promise<ChatResponse> {
  for (let i = 0; i < 200; i++) {
    const body = await visitor()(text);
    if (body.reply.text.startsWith(start)) return body;
  }
  throw new Error(`"${text}" never got "${start}"`);
}

describe('RECORDINGS', () => {
  const { entries } = getContent();
  /** The Immersion Mode text of each value. */
  const immersion = (lines: object): string[] =>
    Object.values(lines).map((line: { immersion: string }) => line.immersion);
  /** Every line he says word for word. Replies that name other entries are not here. */
  const spoken = [
    ...entries.flatMap((entry) => [entry.poseidonDialogue, entry.poseidonMore ?? []].flat()),
    ...immersion(SELF_REPLIES),
    ...immersion(HELP_TEXT),
    ...immersion(SMALL_TALK_REPLIES),
    ...immersion(MORE_SMALL_TALK).flat(),
    ...Object.values(INSULT_LINES),
    ...Object.values(MORE_INSULT_LINES).flat(),
    FALLBACK_TEXT.immersion,
    ...MORE_FALLBACK.immersion,
    LOCKED_TEXT.immersion,
    `${LOCKED_TEXT.immersion} ${APOLOGY_HINT.immersion}`,
    PARDON_TEXT.immersion,
    NO_PARDON_TEXT.immersion,
    CARE_TEXT.grief.immersion,
    FAVOURITE_SONG_TEXT,
    // Openings, said before an answer
    INTRODUCTION_LEAD.immersion,
    ...immersion(SMALL_TALK_LEADS),
    ...Object.values(MOOD_LEADS).flat(),
  ];

  it.each(RECORDINGS.map((voice) => [voice.src, voice] as const))(
    '%s has its file, says an entry or line word for word, and has its times in order',
    (src, voice) => {
      expect(existsSync(new URL(`../../../client/public${src}`, import.meta.url))).toBe(true);
      expect(spoken).toContain(recordedText(voice));
      const times = voice.cues.flatMap((cue) => [cue.start, cue.end]);
      expect(times).toEqual([...times].sort((a, b) => a - b));
    },
  );

  it('has every line he says, and no words twice', () => {
    const recorded = RECORDINGS.map(recordedText);
    expect(spoken.filter((line) => !recorded.includes(line))).toEqual([]);
    expect(new Set(recorded).size).toBe(recorded.length);
  });

  it('leaves the safety message for a visitor in danger silent', () => {
    expect(RECORDINGS.map(recordedText)).not.toContain(CARE_TEXT.danger.immersion);
  });
});

describe('loadRecordings', () => {
  /** A folder with one file in it. */
  function folderWith(content: string): URL {
    const folder = mkdtempSync(join(tmpdir(), 'recordings-'));
    writeFileSync(join(folder, 'a.json'), content);
    return pathToFileURL(`${folder}/`);
  }

  it('reads the recordings in a folder', () => {
    const voice = { src: '/a.mp3', cues: [{ text: 'I rise.', start: 0, end: 1 }] };
    expect(loadRecordings(folderWith(JSON.stringify(voice)))).toEqual([voice]);
  });

  it.each([
    ['{', /not valid JSON: a\.json/],
    ['null', /needs a src and cues.*a\.json/],
    ['{"src":"/a.mp3","cues":[]}', /needs a src and cues/],
    ['{"src":"/a.mp3","cues":[{"text":"I rise.","start":"0","end":1}]}', /needs a src and cues/],
  ])('refuses a broken file: %s', (content, message) => {
    expect(() => loadRecordings(folderWith(content))).toThrow(message);
  });
});

describe('withRecording', () => {
  it('leaves Learning Mode alone, even with the same words', () => {
    const text = recordedText(RECORDINGS[0]!);
    const reply = {
      mode: 'learning',
      kind: 'answer',
      text,
      matched: true,
      citation: null,
    } as const;
    expect(withRecording(reply)).toEqual(reply);
  });
});

describe('POST /api/chat with recordings', () => {
  it.each([
    ['Who are you?', 'who-are-you'],
    ['Tell me about Poseidon', 'who-are-you'],
    ['Why did you punish Odysseus?', 'odysseus'],
    ['Tell me about Odysseus', 'odysseus'],
    ['What has plastic done to your sea?', 'plastic'],
    ['Tell me about the Great Pacific Garbage Patch', 'plastic'],
    ['Who is Zeus?', 'god_zeus'],
    ['Tell me about the Titanic', 'rms_titanic_solas_1912'],
    ['Tell me about the Exxon Valdez', 'exxon_valdez_oil_spill_1989'],
    ['How old are you?', 'self-age'],
    ['What can I ask you?', 'help-what-can-i-ask'],
    ['What music do you like?', 'favourite-song'],
    // Test questions that used to get another recording (B-68)
    ['Why did you hate Odysseus so much?', 'odysseus'],
    ['How did you become god of the sea instead of the sky?', 'god_zeus'],
    ['Who made your trident?', 'god_cyclopes_elder'],
    ['Why is a sea god also the god of horses?', 'creature_first_horse'],
    ['Which of your children is your favourite?', 'self-favourite'],
    ['Did you ever try to overthrow Zeus?', 'god_zeus-more'],
    ['Why are you called the Earth-Shaker?', 'self-domain'],
    ['How do you make an earthquake?', 'self-domain'],
    ['Are you the same person as Neptune?', 'self-names'],
  ])('"%s" gets %s.mp3, with the words of the reply', async (text, file) => {
    const { reply } = await visitor()(text);
    expect(reply.voice?.src).toBe(`${FOLDER}/${file}.mp3`);
    expect(recordedText(reply.voice!)).toBe(reply.text);
  });

  it.each(['You are weak', 'You are stupid'])('"%s" can get the insult line', async (text) => {
    const { reply } = await untilLine(text, 'Bold words');
    expect(reply.kind).toBe('insult');
    expect(reply.voice?.src).toBe(`${FOLDER}/you-are-weak.mp3`);
  });

  it.each(['I am sorry, Poseidon', 'Sorry for calling you weak'])(
    '"%s" can get the apology line',
    async (text) => {
      const { reply } = await untilLine(text, 'Your words are heard.');
      expect(reply.voice?.src).toBe(`${FOLDER}/apology.mp3`);
    },
  );

  it.each([
    ['Hello, who are you?', 'learning'],
    ['Who are you?', 'learning'],
  ] as const)('"%s" in %s mode has no voice field', async (text, mode) => {
    const { reply } = await visitor()(text, mode);
    expect(reply.kind).toBe('answer');
    expect(reply).not.toHaveProperty('voice');
  });

  it('has the sharp line and the answer joined, and one recording while he is locked', async () => {
    const say = visitor();
    await say('You are weak');
    await say('You are weak');
    const sharp = await say('Who are you?');
    expect(sharp.reply.text).toContain('I am Poseidon.');
    expect(sharp.reply.voice?.src).toMatch(
      /^\/api\/voice\/opening-(agitated|furious)-\d--who-are-you\.mp3$/,
    );
    expect(recordedText(sharp.reply.voice!)).toBe(sharp.reply.text);
    await say('You are weak');
    await say('You are weak');
    const locked = await say('Who are you?');
    expect(locked.reply.kind).toBe('locked');
    expect(locked.reply.voice?.src).toBe(`${FOLDER}/locked-apology-hint.mp3`);
  });
});
