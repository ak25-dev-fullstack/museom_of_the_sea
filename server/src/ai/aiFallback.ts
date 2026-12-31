/**
 * @module ai/aiFallback
 *
 * The AI fallback: when no museum entry answers a question well, Claude may.
 *
 * Rules:
 * - It runs for "not found" replies, and for a loose match: an entry that
 *   probably misses the question (see isLooseMatch in services/chatService.ts).
 *   Other answers, small talk, help and insults never reach it.
 * - Claude says whether the question is on topic (the sea, its creatures,
 *   Greek myth, the ocean today). Off-topic questions keep the "not found"
 *   line, so the guide doesn't become a homework helper.
 * - Claude also says whether the message insults Poseidon, for insults the word
 *   lists miss (see services/insults.ts). It only flags them: the reply is the
 *   museum's own insult line, and the route decides what it costs.
 * - Its replies have kind "ai". The client labels them "AI, unverified".
 * - Any failure (no key, network, timeout, refusal, a bad answer) keeps the
 *   reply the museum had: "not found", or the loosely matching entry with its
 *   recording. The visitor never sees an error from it.
 *
 * The visitor can also ask for a better answer to a question the museum got
 * wrong (askAgain). The same checks apply, and any failure keeps the old answer.
 *
 * Claude is reached through an `AskClaude` function (see claudeClient.ts),
 * so tests pass a fake one and never call the real API.
 */
import type { ChatMode, ChatReply } from '@museum/shared';
import { FALLBACK_TEXT } from '../services/chatService.js';
import { INSULT_TEXT } from '../services/insults.js';

/** What Claude is asked. */
export interface AiQuestion {
  /** What the visitor typed (1-500 characters, already checked). */
  text: string;
  mode: ChatMode;
  /** The last few messages, oldest first, so "Do you like him?" makes sense. */
  history?: readonly { role: 'user' | 'assistant'; text: string }[];
  /** The museum entry the visitor was last told about. */
  lastEntry?: { title: string; facts: string } | null;
  /** Set when the visitor said the museum's answer was not what they asked. */
  missed?: MissedAnswer;
}

/** An answer that missed the question, and the museum entry it came from. */
export interface MissedAnswer {
  answer: string;
  entry: { title: string; facts: string } | null;
}

/** What Claude answers: whether the question is on topic, the answer, and whether it is an insult. */
export interface AiAnswer {
  onTopic: boolean;
  answer: string;
  /** True when the message insults Poseidon himself. Left out: it does not. */
  insult?: boolean;
}

/** Asks Claude. Resolves to null when there is no answer to give. */
export type AskClaude = (question: AiQuestion) => Promise<AiAnswer | null>;

/** Longest answer shown. Longer ones are not used (the prompt asks for 20 to 30 words). */
export const MAX_AI_ANSWER_LENGTH = 800;

/**
 * Checks Claude's answer by hand. Null unless it is an object with a true or
 * false `onTopic` and a string `answer`. Only a real `true` counts as an insult.
 */
export function parseAiAnswer(value: unknown): AiAnswer | null {
  if (typeof value !== 'object' || value === null) return null;
  const { onTopic, answer, insult } = value as {
    onTopic?: unknown;
    answer?: unknown;
    insult?: unknown;
  };
  if (typeof onTopic !== 'boolean' || typeof answer !== 'string') return null;
  return { onTopic, answer: answer.trim(), ...(insult === true ? { insult } : {}) };
}

/**
 * The reply for Claude's answer, or null when it should not be shown.
 * An insult gets the museum's insult line, never Claude's words.
 */
export function aiReply(answer: AiAnswer | null, mode: ChatMode): ChatReply | null {
  if (answer?.insult) {
    return { mode, kind: 'insult', text: INSULT_TEXT[mode], matched: false, citation: null };
  }
  if (!answer || !answer.onTopic) return null;
  if (answer.answer === '' || answer.answer.length > MAX_AI_ANSWER_LENGTH) return null;
  return { mode, kind: 'ai', text: answer.answer, matched: false, citation: null };
}

/** Claude's reply to the question, or null when there is none to show. Never throws. */
export async function askAgain(
  question: AiQuestion,
  askClaude: AskClaude,
): Promise<ChatReply | null> {
  try {
    return aiReply(await askClaude(question), question.mode);
  } catch (error) {
    console.error('AI fallback failed:', error);
    return null;
  }
}

/**
 * Replaces a "not found" reply or a loose match with Claude's answer when there
 * is one. A loose match becomes "not found" when Claude says the question is off
 * topic. Every other response comes back unchanged, and so do the suggestions.
 *
 * @param askClaude - Null when the fallback is off (the default, and in tests).
 * @param isLoose - Whether the reply is an entry that probably misses the question.
 */
export async function withAiFallback<T extends { reply: ChatReply }>(
  response: T,
  question: AiQuestion,
  askClaude: AskClaude | null,
  isLoose = false,
): Promise<T> {
  const { kind } = response.reply;
  const mayAsk = kind === 'notFound' || (kind === 'answer' && isLoose);
  if (askClaude === null || !mayAsk) return response;
  let answer: AiAnswer | null = null;
  try {
    answer = await askClaude(question);
  } catch (error) {
    console.error('AI fallback failed:', error);
  }
  const { mode } = question;
  // An insult is usually off topic too, so it is left for aiReply.
  if (kind === 'answer' && answer?.onTopic === false && !answer.insult) {
    const text = FALLBACK_TEXT[mode];
    const reply: ChatReply = { mode, kind: 'notFound', text, matched: false, citation: null };
    return { ...response, reply };
  }
  const reply = aiReply(answer, mode);
  return reply ? { ...response, reply } : response;
}
