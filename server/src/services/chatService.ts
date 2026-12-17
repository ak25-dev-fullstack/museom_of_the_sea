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
 *
 * Small talk is checked first. A whole message that is thanks, a greeting, a
 * goodbye, "how are you", an apology, a short reply like "ok", or an
 * introduction gets its own line from selfReplies.ts, not the "not found"
 * line. Small talk at the start of a question ("Thank you, who are you?")
 * gets a short lead-in (or none, after "ok"), then the answer to the rest.
 * Thanks at the end ("Who are you? Thanks") is dropped.
 */
import type { ChatCitation, ChatMode, ChatReply } from '@museum/shared';
import type { ContentEntry } from '../content/schema.js';
import { getContent } from '../content/loadContent.js';
import { buildIndex, search, type SearchIndex } from '../engine/bm25.js';
import { tokenise } from '../engine/tokenise.js';
import { correctSpelling } from '../engine/spelling.js';
import {
  ADDRESS_WORDS,
  SELF_REPLIES,
  SELF_TOPIC_WORDS,
  SELF_TOPICS,
  SMALL_TALK,
  SMALL_TALK_GROUPS,
  SMALL_TALK_LEADS,
  SMALL_TALK_REPLIES,
  NAME_WORDS_ALLOWED,
  STARTS_QUESTIONS,
  type SelfTopic,
  type SmallTalkGroup,
} from './selfReplies.js';

/** Shown when nothing in the museum matches the question. */
export const FALLBACK_TEXT: { learning: string; immersion: string } = {
  learning:
    'I could not find that in the museum collection. Try asking about Poseidon, sea creatures, deep-sea habitats or threats to the ocean.',
  immersion:
    'The tides bring no answer to that, mortal. Ask me of my sea, its creatures and its temples.',
};

/** Lowercase words only, single spaces: "I'm sorry!" -> "i m sorry". */
function normalise(text: string): string {
  return text
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter(Boolean)
    .join(' ');
}

/** Drops ways of addressing Poseidon from the start: "great poseidon who" -> "who". */
function dropAddress(words: string): string {
  for (const address of ADDRESS_WORDS) {
    if (words === address) return '';
    if (words.startsWith(`${address} `)) return dropAddress(words.slice(address.length + 1));
  }
  return words;
}

/** Small talk at the start of a message, and the words after it. */
export interface SmallTalk {
  group: SmallTalkGroup;
  /** The words after the small talk, normalised. Empty when the whole message is small talk. */
  rest: string;
}

/**
 * Finds small talk at the start of a message: the longest listed phrase it
 * starts with. Only groups in STARTS_QUESTIONS may have a question after
 * them; an introduction may have a short name after it ("my name is Sam").
 * Null when the message doesn't start with small talk.
 *
 * @example splitSmallTalk('Thank you, who are you?') // { group: 'thanks', rest: 'who are you' }
 */
export function splitSmallTalk(text: string): SmallTalk | null {
  const words = dropAddress(normalise(text));
  let found: SmallTalk | null = null;
  let foundLength = 0;
  for (const group of SMALL_TALK_GROUPS) {
    for (const phrase of SMALL_TALK[group]) {
      if (phrase.length <= foundLength) continue;
      let rest: string;
      if (words === phrase) rest = '';
      else if (words.startsWith(`${phrase} `)) rest = dropAddress(words.slice(phrase.length + 1));
      else continue;
      if (group === 'introduction' && rest.split(' ').length <= NAME_WORDS_ALLOWED) rest = '';
      if (rest !== '' && !STARTS_QUESTIONS.includes(group)) continue;
      found = { group, rest };
      foundLength = phrase.length;
    }
  }
  return found;
}

/**
 * Drops thanks from the end of a question: "Who are you? Thanks" -> "who are
 * you". Null when the message doesn't end with thanks, or is only thanks.
 */
export function dropTrailingThanks(text: string): string | null {
  const words = normalise(text);
  let rest: string | null = null;
  for (const phrase of SMALL_TALK.thanks) {
    if (!words.endsWith(` ${phrase}`)) continue;
    const before = dropAddressAtEnd(words.slice(0, -(phrase.length + 1)));
    if (before !== '' && (rest === null || before.length < rest.length)) rest = before;
  }
  return rest;
}

/** Drops a way of addressing Poseidon from the end: "who are you poseidon" -> "who are you". */
function dropAddressAtEnd(words: string): string {
  for (const address of ADDRESS_WORDS) {
    if (words.endsWith(` ${address}`)) return words.slice(0, -(address.length + 1));
  }
  return words;
}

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

/**
 * The topic of a general question about Poseidon ("How old are you?" ->
 * 'age'), from its first topic word. Null for other questions and for
 * "Who are you?", which has no topic word.
 */
export function selfTopic(text: string): SelfTopic | null {
  if (!refersToPoseidon(text) || !asksAboutPoseidonHimself(text)) return null;
  for (const token of tokenise(text)) {
    const topic = SELF_TOPICS.find((name) => SELF_TOPIC_WORDS[name].includes(token));
    if (topic) return topic;
  }
  return null;
}

/** Poseidon's own entry, or null when the index doesn't have it. */
function poseidonEntry(index: SearchIndex): ContentEntry | null {
  return index.entries.find((item) => item.entry.id === POSEIDON_ENTRY_ID)?.entry ?? null;
}

/**
 * The best entry for the question, or null when nothing matches.
 * A "you" question also searches for "poseidon", but only when the visitor's
 * own words match something: "Can you help me with my homework?" matches
 * nothing, so it must not get Poseidon's entry just for saying "you".
 * When nothing matches, misspelt names are corrected and the search is tried
 * once more ("Who is Posiedon?").
 */
function findEntry(text: string, index: SearchIndex): ContentEntry | null {
  const best = search(index, text, 1)[0]?.entry ?? null;
  if (refersToPoseidon(text)) {
    if (asksAboutPoseidonHimself(text)) {
      const poseidon = poseidonEntry(index);
      if (poseidon) return poseidon;
    }
    if (!best) return null;
    return search(index, `${text} poseidon`, 1)[0]?.entry ?? null;
  }
  if (best) return best;
  const corrected = correctSpelling(index, text);
  return corrected === null ? null : (search(index, corrected, 1)[0]?.entry ?? null);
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
  const smallTalk = splitSmallTalk(text);
  if (smallTalk) {
    if (smallTalk.rest === '') {
      return {
        mode,
        kind: 'smallTalk',
        text: SMALL_TALK_REPLIES[smallTalk.group][mode],
        matched: false,
        citation: null,
      };
    }
    const answer = answerMessage(smallTalk.rest, mode, index);
    const lead = SMALL_TALK_LEADS[smallTalk.group];
    return lead ? { ...answer, text: `${lead[mode]} ${answer.text}` } : answer;
  }

  const withoutThanks = dropTrailingThanks(text);
  if (withoutThanks !== null) return answerMessage(withoutThanks, mode, index);

  const topic = selfTopic(text);
  const poseidon = topic ? poseidonEntry(index) : null;
  if (topic && poseidon) {
    return {
      mode,
      kind: 'answer',
      text: SELF_REPLIES[topic][mode],
      matched: true,
      citation: mode === 'learning' ? toCitation(poseidon) : null,
    };
  }

  const entry = findEntry(text, index);

  if (!entry) {
    return { mode, kind: 'notFound', text: FALLBACK_TEXT[mode], matched: false, citation: null };
  }

  if (mode === 'learning') {
    return {
      mode,
      kind: 'answer',
      text: entry.historicalContext,
      matched: true,
      citation: toCitation(entry),
    };
  }

  return { mode, kind: 'answer', text: entry.poseidonDialogue, matched: true, citation: null };
}
