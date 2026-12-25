import { describe, expect, it } from 'vitest';
import request from 'supertest';
import { createApp } from '../../src/app.js';
import { LINE_GROUPS, varyLine } from '../../src/services/lineVariants.js';
import { SMALL_TALK_REPLIES } from '../../src/services/selfReplies.js';

const first = SMALL_TALK_REPLIES.howAreYou.immersion;
const group = LINE_GROUPS.find((lines) => lines[0] === first)!;

describe('varyLine', () => {
  it('can pick every line of a group', () => {
    const picked = group.map((_, i) => varyLine(first, [], () => i / group.length).line);
    expect(picked).toEqual([...group]);
  });

  it('shows every line once before any repeats, then never the same twice in a row', () => {
    const recent: string[] = [];
    for (let i = 0; i < group.length * 2; i++) {
      const { line } = varyLine(first, recent, () => 0);
      expect(line).not.toBe(recent.at(-1));
      recent.push(line!);
    }
    expect(new Set(recent.slice(0, group.length)).size).toBe(group.length);
  });

  it('keeps the lead-in before the line', () => {
    expect(varyLine(`Greetings, mortal. ${first}`, [], () => 0.99).text).toBe(
      `Greetings, mortal. ${group.at(-1)}`,
    );
  });

  it('leaves museum answers alone (guard)', () => {
    const answer = 'Zeus drew the sky.';
    expect(varyLine(answer, [])).toEqual({ text: answer, line: null });
  });

  it('has no line in two groups and no empty line', () => {
    const lines = LINE_GROUPS.flat();
    expect(new Set(lines).size).toBe(lines.length);
    expect(lines.every((line) => line.trim() !== '')).toBe(true);
  });
});

describe('POST /api/chat asked the same thing twice', () => {
  it.each(['how are you', 'what is quantum physics'])(
    '"%s" gets two different lines',
    async (text) => {
      const app = createApp();
      const send = (sessionId?: string) =>
        request(app).post('/api/chat').send({ text, mode: 'immersion', sessionId });
      const one = await send();
      const two = await send(one.body.sessionId);
      expect(two.body.reply.kind).toBe(one.body.reply.kind);
      expect(two.body.reply.text).not.toBe(one.body.reply.text);
    },
  );
});
