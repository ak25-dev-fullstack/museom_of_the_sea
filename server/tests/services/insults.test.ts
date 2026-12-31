import { describe, it, expect } from 'vitest';
import {
  DESCRIBING_WORDS,
  INSULT_WORDS,
  RUDE_PHRASES,
  isInsult,
} from '../../src/services/insults.js';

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
    'You idiot',
    'Are you stupid?',
    'your so dumb',
    "You're such a loser",
    'Thank you, you are so boring',
    'fuck you',
    'f*** you',
    'stupid god',
    'idiot',
    'hate you',
    'You are not a real god',
    "You're a terrible god and nobody likes you.",
    'You are terrible',
    'Nobody likes you',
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
    'Were you weak against Zeus?',
    'Is he stronger than you?',
    'Who is stronger than you?',
    'Why does Athena hate you?',
    'Can you smell the sea?',
    'What is a fool in Greek myth?',
    'Is your trident fake?',
    'Do you think Medusa is ugly?',
    'Do you find humans boring?',
    'Can you help me, I feel stupid',
    'Thank you, you are not boring at all',
    'Who cares about the ocean?',
    'Tell me about your terrible storms',
    'Are you terrible at chess?',
    'What was the most terrible shipwreck?',
    'Why did Odysseus call Polyphemus a fool, do you know?',
  ])('leaves "%s" alone (guard)', (text) => {
    expect(isInsult(text)).toBe(false);
  });

  it('keeps its lists lowercase, one phrase per entry', () => {
    for (const phrase of [...RUDE_PHRASES, ...INSULT_WORDS, ...DESCRIBING_WORDS]) {
      expect(phrase).toBe(phrase.toLowerCase().trim());
    }
  });

  it('only lists describing words that are insult words', () => {
    for (const word of DESCRIBING_WORDS) expect(INSULT_WORDS).toContain(word);
  });
});
