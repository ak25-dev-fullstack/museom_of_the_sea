import { describe, expect, it } from 'vitest';
import { answerMessage, respond } from '../../src/services/chatService.js';

const found = (text: string) => answerMessage(text, 'learning').citation?.entryId ?? null;

describe('everyday words do not match an entry on their own', () => {
  it.each([
    'What was the first one?',
    'Do octopuses have three hearts?',
    'Write Python code to sort a list',
    'Tell me a joke',
    'This is so boring',
  ])('"%s" finds no entry', (text) => expect(found(text)).toBeNull());

  it.each([
    ['The first horse', 'creature_first_horse'],
    ['Who is the king of the gods?', 'god_zeus'],
    ['Who is the Old Man of the Sea?', 'god_nereus'],
    ['Who has three bodies, Geryon?', 'creature_geryon'],
  ])('"%s" still finds %s (guard)', (text, id) => expect(found(text)).toBe(id));
});

describe('misspellings more than a letter away', () => {
  it.each([
    ['posiden', 'god_poseidon'],
    ['Who is Afrodite?', 'god_aphrodite'],
    ['the minotor', 'creature_minotaur'],
  ])('"%s" -> %s', (text, id) => expect(found(text)).toBe(id));
});

describe('lists and surprises', () => {
  it.each([
    'list all the gods',
    'What monsters do you have?',
    'Greek mythology',
    'who are the olympians',
  ])('"%s" lists entries', (text) => {
    const reply = answerMessage(text, 'learning');
    expect(reply.kind).toBe('help');
    expect(reply.text).toContain('Pick one to start');
  });

  it('"Surprise me" gives an entry, with a citation that fits the text', () => {
    const { reply, entryId } = respond('Surprise me', 'learning', undefined, null, () => 0);
    expect(reply.kind).toBe('answer');
    expect(reply.citation?.entryId).toBe(entryId);
  });

  it.each([
    ['Hi, surprise me', 'Hello! '],
    ['Hello Poseidon, tell me a story', 'Hello! '],
    ['Thanks, surprise me', "You're welcome. "],
    ['My name is Sam, surprise me', 'Nice to meet you! '],
  ])('"%s" gives an entry after the greeting', (text, lead) => {
    const plain = respond('Surprise me', 'learning', undefined, null, () => 0);
    const { reply, entryId } = respond(text, 'learning', undefined, null, () => 0);
    expect(reply.kind).toBe('answer');
    expect(reply.text).toBe(lead + plain.reply.text);
    expect(entryId).toBe(plain.entryId);
  });

  it('"Hi, who is Zeus?" is not a surprise (guard)', () => {
    expect(respond('Hi, who is Zeus?', 'learning').entryId).toBe('god_zeus');
  });

  it('"Surprise me" never gives the entry just shown', () => {
    const { entryId } = respond('Surprise me', 'learning', undefined, null, () => 0);
    expect(respond('Surprise me', 'learning', undefined, entryId, () => 0).entryId).not.toBe(
      entryId,
    );
  });
});
