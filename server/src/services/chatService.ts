/**
 * @module services/chatService
 *
 * Answers one visitor message: search the museum entries with BM25, then
 * pick the text for the current mode.
 *
 * Mode mapping (a team decision, see the Backend API Contract):
 * - learning  -> entry.historicalContext (with a citation)
 * - immersion -> entry.poseidonDialogue (no citation)
 * entry.mood is not used yet. It comes in later with patience.
 *
 * "You" means Poseidon: the visitor is talking to him, so a question with
 * "you" or "your" in it also searches for "poseidon" (see refersToPoseidon).
 * "Thank you" is thanks, not a question about him. A "you" question with only
 * general words left ("How old are you?") gets his own entry (ABOUT_SELF_WORDS).
 */
import type { ChatCitation, ChatMode, ChatReply } from '@museum/shared';
import type { ContentEntry } from '../content/schema.js';
import { getContent } from '../content/loadContent.js';
import { buildIndex, search, type SearchIndex } from '../engine/bm25.js';
import { tokenise } from '../engine/tokenise.js';

/** Shown when nothing in the museum matches the question. */
export const FALLBACK_TEXT: { learning: string; immersion: string } = {
  learning:
    'I could not find that in the museum collection. Try asking about Poseidon, sea creatures, deep-sea habitats or threats to the ocean.',
  immersion:
    'The tides bring no answer to that, mortal. Ask me of my sea, its creatures and its temples.',
};

/**
 * Words a visitor uses to address Poseidon. They are stop words in the search,
 * so without this "Who are you?" finds nothing.
 */
export const YOU_WORDS: ReadonlySet<string> = new Set([
  'you',
  'your',
  'yours',
  'yourself',
  'u',
  'ur',
  'thee',
  'thou',
  'thy',
  'thine',
  'ye',
]);

/** Words before "you" that make it thanks, not a question ("Thank you"). */
const THANKS_WORDS: ReadonlySet<string> = new Set(['thank', 'thanks']);

/**
 * General words a visitor uses when asking about Poseidon himself, without
 * naming anything in the museum: who he is, his age, his home, his powers.
 * Written as `tokenise` leaves them (no plural handling yet, so both forms).
 */
export const ABOUT_SELF_WORDS: ReadonlySet<string> = new Set([
  'god',
  'deity',
  'name',
  'called',
  'old',
  'age',
  'live',
  'home',
  'dwell',
  'power',
  'powers',
  'story',
  'yourself',
  'real',
  'really',
  'more',
]);

/** Entry used when a question is only about Poseidon himself. */
export const POSEIDON_ENTRY_ID = 'god_poseidon';

/**
 * Whether the visitor is asking about Poseidon himself ("Who are you?",
 * "What is your trident?"). "Thank you" does not count.
 */
export function refersToPoseidon(text: string): boolean {
  const words = text.toLowerCase().split(/[^a-z]+/);
  return words.some((word, i) => YOU_WORDS.has(word) && !THANKS_WORDS.has(words[i - 1] ?? ''));
}

/**
 * Whether a question about Poseidon asks about him in general: every search
 * word left is in ABOUT_SELF_WORDS ("How old are you?", "Who are you?").
 * Questions that name something ("Who is your wife?") return false.
 */
export function asksAboutPoseidonHimself(text: string): boolean {
  return tokenise(text).every((token) => ABOUT_SELF_WORDS.has(token));
}

/** The best entry for the question, or null when nothing matches. */
function findEntry(text: string, index: SearchIndex): ContentEntry | null {
  if (refersToPoseidon(text)) {
    if (asksAboutPoseidonHimself(text)) {
      const poseidon = index.entries.find((item) => item.entry.id === POSEIDON_ENTRY_ID);
      if (poseidon) return poseidon.entry;
    }
    return search(index, `${text} poseidon`, 1)[0]?.entry ?? null;
  }
  return search(index, text, 1)[0]?.entry ?? null;
}

let cachedIndex: SearchIndex | null = null;

/** Builds the BM25 index from the real content the first time it is needed. */
export function getSearchIndex(): SearchIndex {
  if (cachedIndex === null) {
    cachedIndex = buildIndex(getContent().entries);
  }
  return cachedIndex;
}

function toCitation(entry: ContentEntry): ChatCitation {
  return {
    entryId: entry.id,
    entryName: entry.title,
    topic: entry.topic,
    sources: entry.citations,
  };
}

/**
 * Works out Poseidon's reply.
 *
 * @param text - The visitor's message (already validated and trimmed).
 * @param mode - 'learning' or 'immersion'.
 * @param index - The search index. Tests can pass a small one.
 */
export function answerMessage(
  text: string,
  mode: ChatMode,
  index: SearchIndex = getSearchIndex(),
): ChatReply {
  const entry = findEntry(text, index);

  if (!entry) {
    return { mode, text: FALLBACK_TEXT[mode], matched: false, citation: null };
  }

  if (mode === 'learning') {
    return {
      mode,
      text: entry.historicalContext,
      matched: true,
      citation: toCitation(entry),
    };
  }

  return { mode, text: entry.poseidonDialogue, matched: true, citation: null };
}
