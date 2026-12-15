import { describe, it, expect } from 'vitest';
import {
  answerMessage,
  asksAboutPoseidonHimself,
  FALLBACK_TEXT,
  refersToPoseidon,
} from '../../src/services/chatService.js';
import { SMALL_TALK_REPLIES } from '../../src/services/selfReplies.js';
import { loadAllContent } from '../../src/content/loadContent.js';

const titanic = loadAllContent().entries.find((e) => e.id === 'rms_titanic_solas_1912')!;

describe('answerMessage', () => {
  it('uses historicalContext and adds a citation in Learning Mode', () => {
    const reply = answerMessage('Tell me about the Titanic', 'learning');
    expect(reply.matched).toBe(true);
    expect(reply.mode).toBe('learning');
    expect(reply.text).toBe(titanic.historicalContext);
    expect(reply.citation).toEqual({
      entryId: titanic.id,
      entryName: titanic.title,
      topic: titanic.topic,
      sources: titanic.citations,
    });
  });

  it('uses poseidonDialogue and no citation in Immersion Mode', () => {
    const reply = answerMessage('Tell me about the Titanic', 'immersion');
    expect(reply.matched).toBe(true);
    expect(reply.text).toBe(titanic.poseidonDialogue);
    expect(reply.citation).toBeNull();
  });

  it('returns the fallback line for each mode when nothing matches', () => {
    const learning = answerMessage('How do I bake a cake?', 'learning');
    const immersion = answerMessage('How do I bake a cake?', 'immersion');
    expect(learning).toEqual({
      mode: 'learning',
      text: FALLBACK_TEXT.learning,
      matched: false,
      citation: null,
    });
    expect(immersion).toEqual({
      mode: 'immersion',
      text: FALLBACK_TEXT.immersion,
      matched: false,
      citation: null,
    });
  });
});

describe('refersToPoseidon', () => {
  it('spots "you", "your" and the old forms like "thou" and "thy"', () => {
    expect(refersToPoseidon('Who are you?')).toBe(true);
    expect(refersToPoseidon('What is YOUR trident?')).toBe(true);
    expect(refersToPoseidon('Tell me about yourself')).toBe(true);
    expect(refersToPoseidon('Where dost thou dwell?')).toBe(true);
    expect(refersToPoseidon('who r u')).toBe(true);
  });

  it('ignores questions without them, and words that only contain "you"', () => {
    expect(refersToPoseidon('Tell me about the Titanic')).toBe(false);
    expect(refersToPoseidon('Was Poseidon young once?')).toBe(false);
    expect(refersToPoseidon('Is there life beyond the reef?')).toBe(false);
  });

  it('treats "thank you" as thanks, not a question about him', () => {
    expect(refersToPoseidon('Thank you')).toBe(false);
    expect(refersToPoseidon('Thanks you')).toBe(false);
    expect(refersToPoseidon('Thank you, who are you?')).toBe(true);
  });
});

describe('asksAboutPoseidonHimself', () => {
  it('is true when only general words are left', () => {
    expect(asksAboutPoseidonHimself('Who are you?')).toBe(true);
    expect(asksAboutPoseidonHimself('What are you the god of?')).toBe(true);
    expect(asksAboutPoseidonHimself('How old are you?')).toBe(true);
  });

  it('is false when the question names something', () => {
    expect(asksAboutPoseidonHimself('Who is your wife?')).toBe(false);
    expect(asksAboutPoseidonHimself('What is your trident?')).toBe(false);
  });
});

describe('answerMessage: "you" means Poseidon', () => {
  it.each([
    ['Who are you?', 'god_poseidon'],
    ['What is your trident?', 'god_poseidon'],
    ['Where do you live?', 'god_poseidon'],
    ['Do you cause earthquakes?', 'god_poseidon'],
    ['What are you the god of?', 'god_poseidon'],
    ['How old are you?', 'god_poseidon'],
    ['Tell me about yourself', 'god_poseidon'],
  ])('answers "%s" with %s', (question, id) => {
    expect(answerMessage(question, 'learning').citation?.entryId).toBe(id);
  });

  it('still answers about someone else when the question names them', () => {
    expect(answerMessage('Who is your wife?', 'learning').citation?.entryId).toBe('god_amphitrite');
    expect(answerMessage('Who is your brother Hades?', 'learning').citation?.entryId).toBe(
      'god_hades',
    );
  });

  it('gives "Thank you" the thanks reply, not the fallback line', () => {
    const reply = answerMessage('Thank you', 'learning');
    expect(reply.matched).toBe(false);
    expect(reply.text).toBe(SMALL_TALK_REPLIES.thanks.learning);
  });

  it('still answers the topic asked about (Titanic guard)', () => {
    expect(answerMessage('Do you know about the Titanic?', 'learning').citation?.entryId).toBe(
      'rms_titanic_solas_1912',
    );
  });
});
