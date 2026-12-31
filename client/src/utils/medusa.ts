import type { ChatMessage } from '../types/museumOfTheSea';

/** Her name, or a gorgon's, anywhere in the question. */
const MEDUSA = /\b(medusa|gorgons?)\b/i;

/**
 * Finds the question that turns the visitor to stone: the last thing they asked in Immersion Mode,
 * if it named Medusa and Poseidon answered it.
 *
 * @param messages - The conversation, in order.
 * @returns A key for that question, which changes when it is edited. Null when there is none.
 */
export function findMedusaQuestion(messages: readonly ChatMessage[]): string | null {
  const reply = messages.at(-1);
  const question = messages.at(-2);
  if (reply?.sender !== 'poseidon' || question?.sender !== 'user') return null;
  if (reply.mode !== 'immersion' || (reply.kind !== 'answer' && reply.kind !== 'ai')) return null;
  return MEDUSA.test(question.text) ? `${question.id}-${question.timestamp}` : null;
}
