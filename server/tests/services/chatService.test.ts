import { describe, it, expect } from 'vitest';
import { answerMessage, FALLBACK_TEXT } from '../../src/services/chatService.js';
import { loadContent } from '../../src/content/loadContent.js';

const titanic = loadContent().entries.find((e) => e.id === 'rms_titanic_solas_1912')!;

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
