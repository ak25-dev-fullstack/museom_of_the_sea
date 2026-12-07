/**
 * @module services/suggestionService
 *
 * Suggested questions for every reply (change R3 in docs/CONVERSATION_REWORK.md). The controller
 * sends {@link suggest}'s list with every `/api/chat` and `/api/reset` response, and the client
 * shows it as chips. Up to {@link MAX_SUGGESTIONS}, chosen in this order:
 *
 * 1. {@link TELL_ME_MORE}, when the last entry still has `followUps` lines left.
 * 2. "Tell me about {title}" for the first unseen `related` entry of the last entry.
 * 3. "Tell me about {title}" for an unseen entry from a topic the visitor hasn't touched yet
 *    (no entry of it seen), one per topic, in {@link topicOrder}.
 * 4. When slots are still free: unseen entries from topics already touched, so the chips only
 *    run out once every entry has been told.
 * 5. {@link CALMING_SUGGESTION}, while Poseidon is agitated or furious (patience 2 or 1). Its
 *    slot is kept free, so the steps above fill at most two.
 *
 * A locked visitor (patience 0) gets none: tributes take over there.
 *
 * Every suggestion leads to a real answer when sent back: "Tell me more" to a follow-up line,
 * "Tell me about {title}" to that entry (a content test checks each title finds its own entry),
 * and the calming option to an apology line. Pure: it reads only the lore and the session, with
 * no clock and no randomness, so the same session always gets the same suggestions.
 */
import type { LoreEntry } from '../models/loreSchema.js';
import type { SessionState } from '../models/sessionStore.js';
import type { Bm25Index } from './bm25Service.js';

/** The most suggestions sent with one reply. */
export const MAX_SUGGESTIONS = 3;

/** Asks for the next follow-up line of the last entry. */
export const TELL_ME_MORE = 'Tell me more';

/** Offered while Poseidon is agitated or furious. The conversation layer answers it. */
export const CALMING_SUGGESTION = 'I meant no offence, great Poseidon';

/** The suggestion that asks for one entry. Its title must find it (see the content tests). */
export function tellMeAbout(entry: LoreEntry): string {
  return `Tell me about ${entry.title}`;
}

/**
 * Every topic in the lore, alternating myth and history (myth first), each kind in the order
 * the lore lists them. A topic's kind is the kind of its first entry. A new visitor is offered
 * both myth and history this way.
 */
export function topicOrder(index: Bm25Index): string[] {
  const byKind: Record<LoreEntry['kind'], string[]> = { myth: [], history: [] };
  const known = new Set<string>();
  for (const { entry } of index.docs) {
    if (known.has(entry.topic)) continue;
    known.add(entry.topic);
    byKind[entry.kind].push(entry.topic);
  }
  const order: string[] = [];
  for (let i = 0; i < Math.max(byKind.myth.length, byKind.history.length); i++) {
    const myth = byKind.myth[i];
    const history = byKind.history[i];
    if (myth !== undefined) order.push(myth);
    if (history !== undefined) order.push(history);
  }
  return order;
}

/** Whether Poseidon is agitated or furious, and the calming option should be offered. */
export function isAngry(state: SessionState): boolean {
  return !state.isLocked && (state.patience === 2 || state.patience === 1);
}

/** Whether the entry told last still has `followUps` lines, so "Tell me more" is offered. */
function hasFollowUpsLeft(index: Bm25Index, state: SessionState): boolean {
  const last = index.docs.find((doc) => doc.entry.id === state.lastEntryId)?.entry;
  return last !== undefined && (state.followUpsTold[last.id] ?? 0) < last.followUps.length;
}

/**
 * The entries {@link suggest} offers ("Tell me about {title}"), in order: steps 2–4 of the
 * module comment. The out-of-scope reply names their topics.
 */
export function suggestedEntries(index: Bm25Index, state: SessionState): LoreEntry[] {
  if (state.isLocked || state.patience === 0) return [];
  const entries = index.docs.map((doc) => doc.entry);
  const byId = new Map(entries.map((entry) => [entry.id, entry]));
  const last = state.lastEntryId === null ? undefined : byId.get(state.lastEntryId);

  let slots = MAX_SUGGESTIONS - (isAngry(state) ? 1 : 0);
  if (hasFollowUpsLeft(index, state)) slots--;

  const seen = new Set(state.seenEntryIds);
  const chosen: LoreEntry[] = [];
  const offer = (entry: LoreEntry | undefined): void => {
    if (!entry || chosen.length >= slots || seen.has(entry.id) || chosen.includes(entry)) return;
    chosen.push(entry);
  };

  // 2. An unseen related entry.
  if (last) offer(last.related.map((id) => byId.get(id)).find((e) => e && !seen.has(e.id)));

  // 3. One entry from each untouched topic, then 4. any unseen entry, topic by topic.
  const touched = new Set(state.seenEntryIds.map((id) => byId.get(id)?.topic));
  const topics = topicOrder(index);
  for (const topic of topics.filter((t) => !touched.has(t))) {
    offer(entries.find((e) => e.topic === topic && !seen.has(e.id)));
  }
  for (const topic of topics) {
    for (const entry of entries.filter((e) => e.topic === topic)) offer(entry);
  }
  return chosen;
}

/**
 * The suggested questions for a session, best first.
 *
 * @param index - The lore, from `buildIndex`.
 * @param state - The session after the reply. Not changed.
 * @returns Up to {@link MAX_SUGGESTIONS} questions, none repeated.
 */
export function suggest(index: Bm25Index, state: SessionState): string[] {
  if (state.isLocked || state.patience === 0) return [];
  return [
    ...(hasFollowUpsLeft(index, state) ? [TELL_ME_MORE] : []),
    ...suggestedEntries(index, state).map(tellMeAbout),
    ...(isAngry(state) ? [CALMING_SUGGESTION] : []),
  ];
}
