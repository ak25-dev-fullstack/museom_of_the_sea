import { beforeAll, describe, expect, it } from 'vitest';
import request from 'supertest';
import type { ChatResponse } from '@museum/shared';
import { createApp } from '../../src/app.js';
import { getContent } from '../../src/content/loadContent.js';
import { buildIndex, search } from '../../src/engine/bm25.js';
import { getSearchIndex, respond } from '../../src/services/chatService.js';

const TITANIC = 'rms_titanic_solas_1912';
const MORE = 'She pushed aside many tonnes of my water. Her band played zithers to the end.';

/** The real museum, with test lines as the Titanic's extra lines. */
const entries = getContent().entries.map((entry) =>
  entry.id === TITANIC ? { ...entry, poseidonMore: MORE } : { ...entry, poseidonMore: undefined },
);
const index = buildIndex(entries);
const short = entries.find((entry) => entry.id === TITANIC)!.poseidonDialogue;
const ask = (text: string, mode: 'learning' | 'immersion' = 'immersion', hadMore = false) =>
  respond(text, mode, index, TITANIC, () => 0, hadMore);

describe('details that are not in the short reply', () => {
  it.each(['How much did it weigh?', 'How heavy was it?', 'How much did the Titanic weigh?'])(
    'gives the one sentence that fits: %s',
    (text) => {
      const { reply, entryId } = ask(text);
      expect(reply.text).toBe('She pushed aside many tonnes of my water.');
      expect(reply.kind).toBe('answer');
      expect(entryId).toBe(TITANIC);
    },
  );

  it('uses the short reply when that fits best', () => {
    const { text } = ask('Did it have enough boats?').reply;
    expect(text).toContain('boats');
    expect(short).toContain(text);
  });

  it('still points to Learning Mode when only that text has the fact', () => {
    expect(ask('How many people died?').reply.text).toContain('Learning Mode');
  });

  it('gives the short reply when the whole entry is asked for', () => {
    expect(ask('Tell me about the Titanic').reply.text).toBe(short);
  });

  it('is not used in Learning Mode (guard)', () => {
    expect(ask('How much did it weigh?', 'learning').reply.text).not.toContain('tonnes');
    expect(ask('Tell me more', 'learning').reply.kind).toBe('help');
  });

  it('is never searched (guard)', () => {
    expect(search(index, 'zithers', 1)).toEqual([]);
  });
});

describe('"Tell me more"', () => {
  it('gives the extra lines, with suggestions for the same entry', () => {
    const answer = ask('Tell me more');
    expect(answer.reply.text).toBe(MORE);
    expect(answer.gaveMore).toBe(true);
    expect(answer.suggestions).toEqual(ask('Tell me about the Titanic').suggestions);
  });

  it('lists what to ask next once they were given', () => {
    const { reply } = ask('Tell me more', 'immersion', true);
    expect(reply.kind).toBe('help');
    expect(reply.text).toContain('I have said all');
  });

  it('works as before for an entry without extra lines', () => {
    expect(respond('Tell me more', 'immersion', index, 'god_zeus').reply.kind).toBe('help');
  });

  it('does not count "next" as more of the same (guard)', () => {
    expect(ask('next').reply.kind).toBe('help');
  });
});

describe('"Tell me more" in a conversation', () => {
  beforeAll(() => {
    // The route reads the shared index, so the test lines go in there.
    const real = getSearchIndex().entries.find(({ entry }) => entry.id === TITANIC)!.entry;
    const before = real.poseidonMore;
    real.poseidonMore = MORE;
    return () => {
      real.poseidonMore = before;
    };
  });

  it('gives the extra lines once', async () => {
    const app = createApp();
    let sessionId: string | undefined;
    const say = async (text: string) => {
      const res = await request(app).post('/api/chat').send({ text, mode: 'immersion', sessionId });
      const body = res.body as ChatResponse;
      ({ sessionId } = body);
      return body.reply;
    };
    await say('Tell me about the Titanic');
    expect((await say('Tell me more')).text).toBe(MORE);
    expect((await say('Tell me more')).kind).toBe('help');
  });
});

describe('the real extra lines', () => {
  it.each([
    ['How many daughters does he have?', 'god_nereus', 'fifty daughters'],
    ['Where was the cliff?', 'creature_glaucus', 'Boeotia'],
    ['Who are his parents?', 'creature_antaeus', 'mother'],
  ])('win when the short reply fits no better: %s', (text, last, fact) => {
    expect(respond(text, 'immersion', undefined, last).reply.text).toContain(fact);
  });

  it.each(['What happened to the Titanic?', 'What happened to it?'])(
    'do not replace the whole reply: %s',
    (text) => {
      const { reply } = respond(text, 'immersion', undefined, TITANIC);
      expect(reply.text).toBe(short);
    },
  );

  it('give the weight of the Titanic', () => {
    const { reply } = respond('How much did it weigh?', 'immersion', undefined, TITANIC);
    expect(reply.text).toContain('fifty-two thousand tons');
  });
});
