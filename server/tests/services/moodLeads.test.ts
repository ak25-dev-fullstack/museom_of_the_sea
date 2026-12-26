import { describe, expect, it } from 'vitest';
import type { ChatReply } from '@museum/shared';
import { answerInMood, applyPatience, CALM_GAIN } from '../../src/services/patience.js';

const reply: ChatReply = {
  mode: 'immersion',
  kind: 'answer',
  text: 'Zeus drew the sky.',
  matched: true,
  citation: null,
};

describe('mood in Immersion Mode answers', () => {
  it('adds a sharp line when he is agitated or furious', () => {
    for (const patience of [60, 20]) {
      const text = applyPatience({ patience, lockedUntil: null }, reply, 'immersion', 0).reply.text;
      expect(text).not.toBe(reply.text);
      expect(text.endsWith(reply.text)).toBe(true);
    }
  });

  it('uses a different line on the next answer', () => {
    expect(answerInMood('x', 40)).not.toBe(answerInMood('x', 40 + CALM_GAIN));
  });

  it('changes nothing when calm, in Learning Mode or for "not found" (guard)', () => {
    const low = { patience: 40, lockedUntil: null };
    const calm = { patience: 100, lockedUntil: null };
    expect(applyPatience(calm, reply, 'immersion', 0).reply.text).toBe(reply.text);
    expect(applyPatience(low, reply, 'learning', 0).reply.text).toBe(reply.text);
    const none: ChatReply = { ...reply, kind: 'notFound', matched: false };
    expect(applyPatience(low, none, 'immersion', 0).reply.text).toBe(reply.text);
  });
});
