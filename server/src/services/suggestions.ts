/**
 * @module services/suggestions
 *
 * Picks up to 3 questions the visitor could ask next.
 *
 * - After an answer: other entries on the same topic ("Sea Deities"), in
 *   content order, starting after the one just answered. A small topic is
 *   filled up with starters (Poseidon is the only entry in his).
 * - After anything else: three starter entries, one from each hall.
 * - After an insult: none.
 *
 * Every suggestion is "Tell me about <title>", with brackets dropped from the
 * title ("Aphrodite (Venus)" -> "Aphrodite"). A test checks that each such
 * question is answered by its own entry.
 */
import type { ChatMode, ChatReply } from '@museum/shared';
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

/** The question that asks for this entry. */
export function suggestionFor(entry: ContentEntry): string {
  return `Tell me about ${shortTitle(entry.title)}`;
}

/**
 * Suggestions after a reply.
 *
 * @param reply - The reply just given.
 * @param entryId - The entry it answered with, or null. In Immersion Mode the
 *   reply has no citation, so the caller passes the id it found.
 */
export function suggestNext(
  reply: ChatReply,
  entryId: string | null,
  index: SearchIndex,
): string[] {
  if (reply.kind === 'insult') return [];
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
  return picks.slice(0, SUGGESTION_COUNT).map(suggestionFor);
}

/** The entry a reply answered with, in either mode: the mode never changes which entry is found. */
export function answeredEntryId(
  learningReply: ChatReply,
  mode: ChatMode,
  reply: ChatReply,
): string | null {
  if (reply.kind !== 'answer') return null;
  return (mode === 'learning' ? reply : learningReply).citation?.entryId ?? null;
}
