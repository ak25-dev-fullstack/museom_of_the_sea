import { describe, it, expect } from 'vitest';
import { INSULT_WORDS, RUDE_PHRASES, isInsult } from '../../src/services/insults.js';

describe('isInsult', () => {
  it.each([
    'You are stupid',
    "You're STUPID!",
    'Shut up',
    'I hate you',
    'Poseidon is weak',
    'Athena is better than you',
    'You are a fake god',
    'ur so boring',
  ])('spots "%s"', (text) => {
    expect(isInsult(text)).toBe(true);
  });

  it.each([
    'Why was King Minos so stupid?',
    'Was the Titanic a fake?',
    'Can you tell me a joke?',
    'Are you angry?',
    'Who is your wife?',
    'Tell me about the weak spot of Achilles',
  ])('leaves "%s" alone (guard)', (text) => {
    expect(isInsult(text)).toBe(false);
  });

  it('keeps its lists lowercase, one phrase per entry', () => {
    for (const phrase of [...RUDE_PHRASES, ...INSULT_WORDS]) {
      expect(phrase).toBe(phrase.toLowerCase().trim());
    }
  });
});
