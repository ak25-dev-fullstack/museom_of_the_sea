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
 */
import type { ChatCitation, ChatMode, ChatReply } from '@museum/shared';
import type { ContentEntry } from '../content/schema.js';
import { getContent } from '../content/loadContent.js';
import { buildIndex, search, type SearchIndex } from '../engine/bm25.js';

/** Shown when nothing in the museum matches the question. */
export const FALLBACK_TEXT: { learning: string; immersion: string } = {
  learning:
    'I could not find that in the museum collection. Try asking about Poseidon, sea creatures, deep-sea habitats or threats to the ocean.',
  immersion:
    'The tides bring no answer to that, mortal. Ask me of my sea, its creatures and its temples.',
};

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
  const best = search(index, text, 1)[0];

  if (!best) {
    return { mode, text: FALLBACK_TEXT[mode], matched: false, citation: null };
  }

  if (mode === 'learning') {
    return {
      mode,
      text: best.entry.historicalContext,
      matched: true,
      citation: toCitation(best.entry),
    };
  }

  return { mode, text: best.entry.poseidonDialogue, matched: true, citation: null };
}
