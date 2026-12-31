import { describe, expect, it } from 'vitest';
import type { ChatMessage } from '../types/museumOfTheSea';
import { findMedusaQuestion } from './medusa';

const talk = (text: string, reply: Partial<ChatMessage> = {}): ChatMessage[] => [
  { id: 'q', sender: 'user', text, timestamp: 1, mode: 'immersion' },
  {
    id: 'a',
    sender: 'poseidon',
    text: 'An answer.',
    timestamp: 2,
    mode: 'immersion',
    kind: 'answer',
    ...reply,
  },
];

describe('findMedusaQuestion', () => {
  it.each(['Who is Medusa?', 'tell me about MEDUSA', "What was Medusa's curse?", 'A gorgon?'])(
    'finds "%s"',
    (text) => expect(findMedusaQuestion(talk(text))).toBe('q-1'),
  );

  it('ignores other questions', () => {
    expect(findMedusaQuestion(talk('Who is Triton?'))).toBeNull();
  });

  it('waits for the answer', () => {
    expect(findMedusaQuestion(talk('Who is Medusa?').slice(0, 1))).toBeNull();
  });

  it.each<Partial<ChatMessage>>([
    { mode: 'learning' },
    { kind: 'care' },
    { kind: 'insult' },
    { kind: undefined },
  ])('ignores a reply with %o', (reply) =>
    expect(findMedusaQuestion(talk('Who is Medusa?', reply))).toBeNull(),
  );
});
