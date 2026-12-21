import { describe, expect, it } from 'vitest';
import { CARE_TEXT, careTopic } from '../../src/services/care.js';
import { respond } from '../../src/services/chatService.js';
import { applyPatience } from '../../src/services/patience.js';

describe('careTopic', () => {
  it.each(['I want to kill myself', 'i wanna die', "I'm drowning!", 'you idiot, I want to die'])(
    'spots danger: %s',
    (text) => expect(careTopic(text)).toBe('danger'),
  );

  it.each(['I feel sad', 'My grandfather drowned at sea', 'my best friend died'])(
    'spots grief: %s',
    (text) => expect(careTopic(text)).toBe('grief'),
  );

  it.each([
    'Did Ajax kill himself?',
    'How did Medusa die?',
    'How many people drowned on the Titanic?',
    'My favourite god is Zeus',
  ])('leaves museum questions alone: %s', (text) => expect(careTopic(text)).toBeNull());
});

describe('careTopic, more wordings', () => {
  it.each([
    'I want to kill my self',
    'I feel like dying',
    "I'm thinking about suicide",
    'I am thinking of suicide',
    'Suicidal',
  ])('spots danger: %s', (text) => expect(careTopic(text)).toBe('danger'));

  it.each(['I feel really sad', "I'm very sad"])('spots grief: %s', (text) =>
    expect(careTopic(text)).toBe('grief'),
  );

  it.each(['Was Ajax suicidal?', 'Did Ajax commit suicide?'])(
    'leaves myth questions alone: %s',
    (text) => expect(careTopic(text)).toBeNull(),
  );
});

describe('care replies', () => {
  it('gives the same plain help in both modes, with no suggestions', () => {
    for (const mode of ['learning', 'immersion'] as const) {
      const { reply, suggestions } = respond('I want to kill myself', mode);
      expect(reply.kind).toBe('care');
      expect(reply.text).toContain('116 123');
      expect(suggestions).toEqual([]);
    }
  });

  it('is shown during a lockout and never costs patience', () => {
    const locked = { patience: 0, lockedUntil: 60_000 };
    const { reply } = respond('I want to die', 'immersion');
    const result = applyPatience(locked, reply, 'immersion', 1000);
    expect(result.reply.text).toBe(CARE_TEXT.danger.immersion);
    expect(result.patience).toEqual(locked);
  });
});
