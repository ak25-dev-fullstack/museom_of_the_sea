import { describe, expect, it } from 'vitest';
import { bestSentence, sentencesOf } from '../../src/services/followUps.js';
import { respond } from '../../src/services/chatService.js';
import { shortName } from '../../src/services/suggestions.js';

const TITANIC = 'rms_titanic_solas_1912';
const ask = (text: string, last: string, mode: 'learning' | 'immersion' = 'learning') =>
  respond(text, mode, undefined, last);

describe('bestSentence', () => {
  const text = 'The ship was built in Belfast. It sank in 1912, killing 1,500 people.';

  it('picks the sentence that fits the question', () => {
    expect(bestSentence('When did it sink?', text, 'Titanic')).toBe(
      'It sank in 1912, killing 1,500 people.',
    );
  });

  it('is null when nothing fits (guard)', () => {
    expect(bestSentence('Do you like it?', text, 'Titanic')).toBeNull();
  });

  it('keeps "c. 1600 BCE" in one sentence', () => {
    expect(sentencesOf('It fell c. 1600 BCE. Then silence.')).toHaveLength(2);
  });

  it('shortens a title to a name', () => {
    expect(shortName('Medusa, the Mortal Gorgon')).toBe('Medusa');
  });
});

describe('follow-ups in a conversation', () => {
  it.each([
    ['Where did she live?', 'creature_medusa'],
    ['What about her sister?', 'creature_medusa'],
    ['How old is he?', 'god_zeus'],
    ['Is it getting worse?', 'global_coral_bleaching_events'],
  ])('"%s" stays on %s', (text, last) => {
    const { reply, entryId } = ask(text, last);
    expect(entryId === null || entryId === last).toBe(true);
    expect(['answer', 'notFound']).toContain(reply.kind);
  });

  it('does not repeat the whole entry', () => {
    const first = respond('Who is Zeus?', 'immersion').reply.text;
    expect(ask('Do you like him?', 'god_zeus', 'immersion').reply.text).not.toBe(first);
  });

  it.each(['Who is he?', 'Tell me about him', 'What happened to him?'])(
    'gives the whole entry when no single fact is asked: %s',
    (text) => {
      const whole = respond('Who is Hades?', 'immersion').reply.text;
      expect(ask(text, 'god_hades', 'immersion').reply.text).toBe(whole);
    },
  );

  it('points to Learning Mode when only that text has the fact', () => {
    const { reply } = ask('How many people died?', TITANIC, 'immersion');
    expect(reply.text).toContain('Learning Mode');
  });

  it('gives the sources of the last answer', () => {
    const { reply } = ask('What is your source?', 'god_triton');
    expect(reply.text).toContain('Hesiod, Theogony 930-933');
    expect(reply.citation?.entryId).toBe('god_triton');
  });

  it('repeats or shortens the last answer when asked', () => {
    const whole = respond('Tell me about Triton', 'learning').reply.text;
    expect(ask('Say that again', 'god_triton').reply.text).toBe(whole);
    expect(ask('Explain that simply', 'god_triton').reply.text.length).toBeLessThan(whole.length);
  });

  it('answers a new name as a new question (guard)', () => {
    expect(ask('And Hades?', 'god_zeus').entryId).toBe('god_hades');
    expect(ask('Who is your wife?', 'god_zeus').entryId).toBe('god_amphitrite');
  });
});
