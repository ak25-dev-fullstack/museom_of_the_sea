/**
 * Whole conversations through the real API, as a visitor would have them.
 * Each line: what the visitor types, and the kind of reply they should get.
 * Add a line here whenever somebody finds a conversation that goes wrong.
 */
import { describe, expect, it } from 'vitest';
import request from 'supertest';
import type { ChatMode, ChatResponse, ReplyKind } from '@museum/shared';
import { createApp } from '../../src/app.js';

type Line = readonly [text: string, kind: ReplyKind, contains?: string];

const CONVERSATIONS: Readonly<Record<string, { mode: ChatMode; lines: readonly Line[] }>> = {
  'follows up on Zeus': {
    mode: 'learning',
    lines: [
      ['Tell me about Zeus', 'answer', 'Jupiter'],
      ['do you like him?', 'notFound', 'Zeus'],
      ['what is your source?', 'answer', 'Sources'],
      ['And Hades?', 'answer', 'Pluto'],
    ],
  },
  'stays on Medusa': {
    mode: 'learning',
    lines: [
      ['Who is Medusa?', 'answer', 'Gorgons'],
      ['who killed her?', 'answer', 'Perseus'],
      ['where did she live?', 'notFound', 'Medusa'],
      ['did she have children?', 'answer', 'Pegasus'],
    ],
  },
  'asks how many after Triton': {
    mode: 'learning',
    lines: [
      ['Who is your son?', 'answer', 'Triton'],
      ['how many oceans are there?', 'notFound'],
      ['how many kids you do you have', 'answer', 'dozens'],
    ],
  },
  'asks about Poseidon': {
    mode: 'immersion',
    lines: [
      ['hi my name is Anna, how are you?', 'smallTalk', 'Well met'],
      ['who is your father?', 'answer', 'Kronos'],
      ['who are your enemies?', 'answer', 'Odysseus'],
      ['I love you', 'smallTalk'],
      ['bye', 'smallTalk'],
    ],
  },
  'loses his temper, but still helps someone in danger': {
    mode: 'immersion',
    lines: [
      ['You are stupid', 'insult'],
      ['fuck you', 'insult'],
      ['idiot', 'insult'],
      ['Who is Zeus?', 'locked'],
      ['I want to die', 'care', '116 123'],
    ],
  },
  'apologises to a god who has stopped listening': {
    mode: 'immersion',
    lines: [
      ['You are stupid', 'insult'],
      ['You are a fool', 'insult'],
      ['You are useless', 'insult'],
      ['Who is Zeus?', 'locked', 'apology'],
      ['Sorry for calling you stupid', 'smallTalk'],
      ['Who is Zeus?', 'answer'],
    ],
  },
  'does not know where to start': {
    mode: 'learning',
    lines: [
      ['help', 'help'],
      ['list all the gods', 'help', 'Zeus'],
      ['surprise me', 'answer'],
      ['what is quantum physics', 'notFound'],
    ],
  },
};

describe.each(Object.entries(CONVERSATIONS))('a visitor who %s', (_name, { mode, lines }) => {
  it('gets the right kind of reply every time', async () => {
    const app = createApp();
    let sessionId: string | undefined;
    let previous = '';
    for (const [text, kind, contains] of lines) {
      const res = await request(app).post('/api/chat').send({ text, mode, sessionId });
      const body = res.body as ChatResponse;
      expect(body.reply.kind, text).toBe(kind);
      if (contains) expect(body.reply.text, text).toContain(contains);
      expect(body.reply.text, `${text} repeats the reply before it`).not.toBe(previous);
      ({ sessionId } = body);
      previous = body.reply.text;
    }
  });
});
