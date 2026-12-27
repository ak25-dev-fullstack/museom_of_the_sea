/**
 * @module services/suggestions
 *
 * Picks up to 3 questions the visitor could ask next.
 *
 * - After an answer: other entries on the same topic ("Sea Deities"), in
 *   content order, starting after the one just answered. A small topic is
 *   filled up with starters (Poseidon is the only entry in his).
 * - After anything else: three starter entries, one from each hall.
 * - After an insult or a care reply: none.
 *
 * Every suggestion is "Tell me about <short name>" ("Medusa, the Mortal Gorgon"
 * -> "Medusa"). A test checks that each such question is answered by its own entry.
 */
import type { ChatReply } from '@museum/shared';
import type { ContentEntry } from '../content/schema.js';
import type { SearchIndex } from '../engine/bm25.js';

/** How many suggestions a reply gets at most. */
export const SUGGESTION_COUNT = 3;

/** Starter entries, one from each hall, for replies that answered nothing. */
export const STARTER_ENTRY_IDS: readonly string[] = [
  'god_poseidon',
  'creature_medusa',
  'rms_titanic_solas_1912',
];

/** "Aphrodite (Venus)" -> "Aphrodite". */
export function shortTitle(title: string): string {
  return title.replace(/\s*\([^)]*\)/g, '').trim();
}

/** The name to say in a sentence: "Medusa, the Mortal Gorgon" -> "Medusa". */
export function shortName(title: string): string {
  return shortTitle(title).split(',')[0] ?? title;
}

/** The question that asks for this entry: "Tell me about the Sirens". */
export function suggestionFor(entry: ContentEntry): string {
  return `Tell me about ${shortName(entry.title).replace(/^The /, 'the ')}`;
}

/**
 * The entries to suggest after a reply.
 *
 * @param reply - The reply just given.
 * @param entryId - The entry it answered with, or null. In Immersion Mode the
 *   reply has no citation, so the caller passes the id it found.
 */
export function entriesNext(
  reply: ChatReply,
  entryId: string | null,
  index: SearchIndex,
): ContentEntry[] {
  if (reply.kind === 'insult' || reply.kind === 'care') return [];
  const entries = index.entries.map((item) => item.entry);
  const current = entryId ? entries.find((entry) => entry.id === entryId) : undefined;
  const starters = STARTER_ENTRY_IDS.flatMap((id) => entries.filter((entry) => entry.id === id));
  let picks = starters;
  if (current) {
    const sameTopic = entries.filter((entry) => entry.topic === current.topic);
    const at = sameTopic.indexOf(current);
    const others = [...sameTopic.slice(at + 1), ...sameTopic.slice(0, at)];
    picks = [...others, ...starters.filter((entry) => !sameTopic.includes(entry))];
  }
  return picks.slice(0, SUGGESTION_COUNT);
}

/** The same entries as questions, for the `suggestions` of a reply. */
export function suggestNext(
  reply: ChatReply,
  entryId: string | null,
  index: SearchIndex,
): string[] {
  return entriesNext(reply, entryId, index).map(suggestionFor);
}
