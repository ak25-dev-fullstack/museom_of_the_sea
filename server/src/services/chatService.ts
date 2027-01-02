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
 * Naming him works the same way: "How old is Poseidon?" is "How old are you?".
 * "Who is your father?" (or "Poseidon's father") gets that family entry.
 *
 * Small talk is checked first. A whole message that is thanks, a greeting, a
 * goodbye, "how are you", an apology, a short reply like "ok", or an
 * introduction gets its own line from selfReplies.ts, not the "not found"
 * line. Small talk at the start of a question ("Thank you, who are you?")
 * gets a short lead-in (or none, after "ok"), then the answer to the rest.
 * Thanks at the end ("Who are you? Thanks") is dropped.
 *
 * Messages from someone in danger or grieving come first (see care.ts).
 * Insults are checked next (see insults.ts): Learning Mode
 * says insults have no effect there, Immersion Mode answers with his temper.
 * Help messages ("What can I ask?", "Tell me more", "gods") come after small
 * talk and get kind "help" (see help.ts). Before them, in Immersion Mode only,
 * a question about music gets his favourite song (see music.ts).
 */
import type { ChatCitation, ChatMode, ChatReply, ChatResponse } from '@museum/shared';
import type { ContentEntry } from '../content/schema.js';
import { getContent } from '../content/loadContent.js';
import { BROAD_WORDS, buildIndex, search, type SearchIndex } from '../engine/bm25.js';
import { tokenise } from '../engine/tokenise.js';
import { correctSpelling } from '../engine/spelling.js';
import { isExplainedApology } from './apologies.js';
import { CARE_TEXT, careTopic } from './care.js';
import { INSULT_TEXT, isInsult } from './insults.js';
import { afterIntroduction } from './introductions.js';
import { FAVOURITE_SONG, FAVOURITE_SONG_TEXT, asksAboutMusic } from './music.js';
import { HELP_TEXT, broadWordText, helpTopic, wantsSurprise, wholeMessage } from './help.js';
import {
  ABOUT_ANSWER,
  ABOUT_ANSWER_PHRASES,
  aboutAnswerText,
  bestSentence,
  entryText,
  nothingMoreText,
  factsInLearningText,
  sameFact,
  sameStart,
} from './followUps.js';
import { entriesNext, isOffered, shortName, suggestionFor, suggestNext } from './suggestions.js';
import {
  ADDRESS_WORDS,
  FAMILY_ENTRIES,
  FAMILY_TREE_PHRASES,
  INTRODUCTION_LEAD,
  SELF_REPLIES,
  SELF_QUESTION_FILLER,
  SELF_QUESTIONS,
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
  // The topics above "age" in SELF_TOPICS, and words around them ("What do you like to eat?").
  ...Object.values(SELF_TOPIC_WORDS).flat(),
  ...['colour', 'color', 'like', 'love', 'hate', 'think', 'feel', 'so', 'always', 'all', 'time'],
  ...['ever', 'any', 'many', 'much', 'best', 'worst', 'get', 'become', 'still', 'whats', 'whos'],
  ...['names', 'most', 'closest'],
]);

/** Entry used when a question is only about Poseidon himself. */
export const POSEIDON_ENTRY_ID = 'god_poseidon';

/** His names, as `tokenise` leaves them: "How old is Poseidon?" is about him too. */
export const POSEIDON_NAMES: ReadonlySet<string> = new Set(['poseidon', 'neptune']);

/** Whether the question names Poseidon ("How old is Poseidon?", "Neptune's wife"). */
export function namesPoseidon(text: string): boolean {
  return tokenise(text).some((token) => POSEIDON_NAMES.has(token));
}

/** Words that may stand next to a family word: "whos ur dad", "your favourite animal". */
const FAMILY_FILLER_WORDS: ReadonlySet<string> = new Set([
  ...YOU_WORDS,
  ...POSEIDON_NAMES,
  'whos',
  'whats',
  'favourite',
  'favorite',
  ...['best', 'most', 'like', 'love', 'closest', 'many', 'all', 'called', 'names', 'name'],
  ...['tree', 'members', 'show', 'see', 'open', 'want'],
]);

/**
 * The entry for a question about Poseidon's family or animals ("Who is your
 * father?" -> 'god_kronos'), or null. Every word must be a family word or
 * filler, so "Who is your brother Hades?" is left to the search. "Family tree"
 * on its own is about his.
 */
export function familyEntryId(text: string): string | null {
  const asksForTree = FAMILY_TREE_PHRASES.includes(wholeMessage(text));
  if (!asksForTree && !refersToPoseidon(text) && !namesPoseidon(text)) return null;
  let found: string | null = null;
  for (const token of tokenise(text)) {
    const id = FAMILY_ENTRIES[token];
    if (id !== undefined && (found === null || found === id)) found = id;
    else if (!FAMILY_FILLER_WORDS.has(token)) return null;
  }
  return found;
}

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
 * word left is in ABOUT_SELF_WORDS or is his name ("How old are you?", "Who
 * is Poseidon?"). Questions that name something ("Who is your wife?") return
 * false.
 */
export function asksAboutPoseidonHimself(text: string): boolean {
  return tokenise(text).every((token) => ABOUT_SELF_WORDS.has(token) || POSEIDON_NAMES.has(token));
}

/**
 * The topic of a general question about Poseidon ("How old are you?" or
 * "How old is Poseidon?" -> 'age'), from its first topic word. Null for
 * other questions and for "Who are you?", which has no topic word.
 * SELF_QUESTIONS come first ("How do you make an earthquake?" -> 'domain').
 */
export function selfTopic(text: string): SelfTopic | null {
  if (!refersToPoseidon(text) && !namesPoseidon(text)) return null;
  const words = tokenise(text);
  const question = SELF_QUESTIONS.find(
    (item) =>
      item.words.every((word) => words.includes(word)) &&
      words.every(
        (word) =>
          item.words.includes(word) ||
          SELF_QUESTION_FILLER.includes(word) ||
          ABOUT_SELF_WORDS.has(word) ||
          POSEIDON_NAMES.has(word),
      ),
  );
  if (question) return question.topic;
  if (!asksAboutPoseidonHimself(text)) return null;
  for (const token of tokenise(text)) {
    const topic = SELF_TOPICS.find((name) => SELF_TOPIC_WORDS[name].includes(token));
    if (topic) return topic;
  }
  return null;
}

/** Poseidon's own entry, or null when the index doesn't have it. */
function poseidonEntry(index: SearchIndex): ContentEntry | null {
  return entryById(index, POSEIDON_ENTRY_ID);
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

/** A museum entry as a reply: facts and a citation in Learning, Poseidon's voice in Immersion. */
function entryReply(entry: ContentEntry, mode: ChatMode): ChatReply {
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

/** Questions to him that an entry's `poseidonMore` answers and its short reply does not. */
const MORE_LINE_WORDS: Readonly<Record<string, readonly string[]>> = {
  // "Once I did try to bind him in chains."
  god_zeus: ['overthrow', 'overthrew', 'dethrone', 'rebel', 'rebelled', 'revolt', 'bind', 'chains'],
};

/** Whether Poseidon's extra lines answer the question better: "Did you ever try to overthrow Zeus?". */
function wantsMoreLine(text: string, entry: ContentEntry): boolean {
  if (!refersToPoseidon(text) && !namesPoseidon(text)) return false;
  const words = MORE_LINE_WORDS[entry.id] ?? [];
  return tokenise(text).some((word) => words.includes(word));
}

/**
 * Words in a question to him that this entry does not answer, although the
 * question names it: "Why did you marry Aphrodite?". These are loose matches too.
 */
const UNANSWERED_WORDS: Readonly<Record<string, readonly string[]>> = {
  god_amphitrite: ['affair', 'affairs'],
  god_aphrodite: ['marry', 'married'],
  god_zeus: ['statue', 'statues', 'rate'],
};

/** The same for questions to anyone: "How do tsunamis form?" finds one tsunami, not how they form. */
const UNANSWERED_TOPICS: Readonly<Record<string, readonly string[]>> = {
  god_poseidon: ['isthmian'],
  thera_eruption_minoan_tsunami: ['form', 'formed'],
};

/** Whether the entry is known not to answer the question. */
function isUnanswered(text: string, entry: ContentEntry): boolean {
  const aboutHim = refersToPoseidon(text) || namesPoseidon(text);
  const words = [
    ...(UNANSWERED_TOPICS[entry.id] ?? []),
    ...(aboutHim ? (UNANSWERED_WORDS[entry.id] ?? []) : []),
  ];
  return tokenise(text).some((word) => words.includes(word));
}

/** An entry that covers less than this share of the question's words is a loose match. */
export const LOOSE_MATCH_SHARE = 0.5;

/** Shorter questions are never a loose match: "Why do ocean tides happen?" is mostly the name. */
export const LOOSE_MATCH_MIN_WORDS = 4;

/**
 * Whether the search found an entry that probably does not answer the
 * question: it has less than half of the question's words, and the question
 * does not name it the way the museum does ("Titanic"). "Write a short poem
 * about a storm" finds Aeolus, but only for the word "storm". Poseidon's own
 * lines count too, and spelling mistakes are forgiven. A general question
 * about him is never a loose match. A few questions are listed by hand (see
 * UNANSWERED_WORDS).
 */
export function isLooseMatch(text: string, entry: ContentEntry, index: SearchIndex): boolean {
  if (isUnanswered(text, entry)) return true;
  const asked = [...new Set(tokenise(text))];
  if (asked.length < LOOSE_MATCH_MIN_WORDS || asksAboutPoseidonHimself(text)) return false;
  // The words of its suggestion: "What happened to the Titanic?" -> "titanic".
  const name = tokenise(suggestionFor(entry)).filter((word) => !FOLLOW_UP_WORDS.has(word));
  if (name.every((word) => asked.includes(word))) return false;
  const words = tokenise(
    [
      entry.title,
      ...entry.keywords,
      entry.historicalContext,
      entry.poseidonDialogue,
      entry.poseidonMore ?? '',
    ].join(' '),
  );
  const covered = asked.filter((word) => words.some((other) => sameFact(word, other))).length;
  if (covered >= asked.length * LOOSE_MATCH_SHARE) return false;
  const corrected = correctSpelling(index, text);
  return corrected === null || isLooseMatch(corrected, entry, index);
}

/** A reply, marked when the entry it came from is a loose match (see isLooseMatch). */
interface FoundReply extends ChatReply {
  isLoose?: true;
}

/** The entry with this id, or null when the index doesn't have it. */
function entryById(index: SearchIndex, id: string): ContentEntry | null {
  return index.entries.find((item) => item.entry.id === id)?.entry ?? null;
}

/**
 * Whether the visitor apologises: "Sorry", "Sorry for calling you stupid" or
 * "Sorry, who is Zeus?". An insult that starts with "sorry" is not one.
 */
export function isApology(text: string): boolean {
  if (isExplainedApology(text)) return true;
  return !isInsult(text) && splitSmallTalk(text)?.group === 'apology';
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
): FoundReply {
  const care = careTopic(text);
  if (care) {
    return { mode, kind: 'care', text: CARE_TEXT[care][mode], matched: false, citation: null };
  }

  const explained = isExplainedApology(text);
  if (!explained && isInsult(text)) {
    return { mode, kind: 'insult', text: INSULT_TEXT[mode], matched: false, citation: null };
  }

  const afterName = afterIntroduction(text);
  if (afterName) {
    const answer = answerMessage(afterName, mode, index);
    return { ...answer, text: `${INTRODUCTION_LEAD[mode]} ${answer.text}` };
  }

  let smallTalk: SmallTalk | null = splitSmallTalk(text);
  if (explained) smallTalk = { group: 'apology', rest: '' };
  else if (afterName === '') smallTalk = { group: 'introduction', rest: '' };
  if (smallTalk) {
    const reply: ChatReply = {
      mode,
      kind: 'smallTalk',
      text: SMALL_TALK_REPLIES[smallTalk.group][mode],
      matched: false,
      citation: null,
    };
    if (smallTalk.rest === '') return reply;
    const answer = answerMessage(smallTalk.rest, mode, index);
    // "Sorry for not listening": the rest is part of the apology, not a question.
    if (smallTalk.group === 'apology' && answer.kind === 'notFound') return reply;
    const lead = SMALL_TALK_LEADS[smallTalk.group];
    return lead ? { ...answer, text: `${lead[mode]} ${answer.text}` } : answer;
  }

  const withoutThanks = dropTrailingThanks(text);
  if (withoutThanks !== null) return answerMessage(withoutThanks, mode, index);

  if (mode === 'immersion' && asksAboutMusic(text)) {
    return {
      mode,
      kind: 'smallTalk',
      text: FAVOURITE_SONG_TEXT,
      matched: false,
      citation: null,
      song: FAVOURITE_SONG,
    };
  }

  const help = helpTopic(text);
  const broad = help ? null : broadWordText(text, mode, index);
  if (help || broad) {
    const helpText = help ? HELP_TEXT[help][mode] : broad!;
    return { mode, kind: 'help', text: helpText, matched: false, citation: null };
  }

  // Family first: "Which brother do you like most?" is about them, not his favourites.
  const familyId = familyEntryId(text);
  const family = familyId ? entryById(index, familyId) : null;
  if (family) return entryReply(family, mode);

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

  const reply = entryReply(entry, mode);
  if (mode === 'immersion' && entry.poseidonMore && wantsMoreLine(text, entry)) {
    return { ...reply, text: entry.poseidonMore };
  }
  return isLooseMatch(text, entry, index) ? { ...reply, isLoose: true } : reply;
}

/** Words that point back at the last answer: "Who killed her?". */
export const FOLLOW_UP_PRONOUNS: ReadonlySet<string> = new Set([
  'he', 'him', 'his', 'she', 'her', 'hers', 'they', 'them', 'their', 'it', 'its',
]); // prettier-ignore

/** Follow-ups that ask for more of the same, not a new fact: "Tell me more". */
export const MORE_PHRASES: readonly string[] = [
  'tell me more', 'more', 'go on', 'continue', 'another one', 'another', 'next', 'anything else',
  'what else', 'who else', 'what else do you know', 'something else',
]; // prettier-ignore

/** Those that ask for more about the same entry, not for another one ("next"). */
const MORE_OF_SAME: ReadonlySet<string> = new Set([
  'tell me more', 'more', 'go on', 'continue', 'anything else', 'what else',
  'what else do you know',
]); // prettier-ignore

/** General words a follow-up may use about any entry: "When did it happen?". */
const FOLLOW_UP_WORDS: ReadonlySet<string> = new Set([
  'happen', 'happened', 'die', 'died', 'dead', 'death', 'kill', 'killed', 'born', 'live', 'lived',
  'look', 'looked', 'like', 'name', 'called', 'old', 'big', 'famous', 'important', 'real', 'people',
  'many', 'much', 'long', 'first', 'end', 'ended', 'start', 'started', 'cause', 'caused', 'found',
  'child', 'children', 'parents', 'family', 'kids', 'son', 'daughter', 'brother', 'sister', 'father',
  'mother', 'wife', 'husband', 'married', 'power', 'powers', 'age', 'home', 'love', 'hate', 'strong',
  'stronger', 'weak', 'beautiful', 'ugly', 'alive', 'dangerous', 'worse', 'worst', 'better', 'best',
  'getting', 'fixed', 'fix', 'left', 'built', 'made', 'become', 'became', 'king', 'again', 'enemy',
  'dying', 'sink', 'blinded',
  'then', 'after', 'before', 'now', 'today', 'still', 'so', 'but', 'ok', 'thank', 'thanks',
]); // prettier-ignore

/** Whether the message has a word that points back ("him", "it"). */
export function hasPronoun(text: string): boolean {
  return normalise(text)
    .split(' ')
    .some((word) => FOLLOW_UP_PRONOUNS.has(word));
}

/**
 * Whether a message points back at the last answer: every word is a pronoun,
 * fits the last entry or is a general follow-up word. So "When did it sink?"
 * is about the Titanic but "Is it raining?" is not. Without a pronoun ("How
 * many people died?") the caller only uses this when nothing else answered, and
 * a broad word doesn't count: "How many oceans are there?" is not about Triton,
 * although his entry says "ocean".
 *
 * @param mode - Immersion Mode also knows the words Poseidon uses.
 */
export function isFollowUp(text: string, last: ContentEntry, mode: ChatMode = 'learning'): boolean {
  if (helpTopic(text) === 'followUp' || MORE_PHRASES.includes(wholeMessage(text))) return true;
  const pointsBack = hasPronoun(text);
  if (!pointsBack && (refersToPoseidon(text) || tokenise(text).length === 0)) return false;
  const spoken = mode === 'immersion' ? `${last.poseidonDialogue} ${last.poseidonMore ?? ''}` : '';
  const entryWords = tokenise(
    `${last.title} ${last.keywords.join(' ')} ${last.historicalContext} ${spoken}`,
  );
  return tokenise(text).every(
    (word) =>
      FOLLOW_UP_PRONOUNS.has(word) ||
      FOLLOW_UP_WORDS.has(word) ||
      ((pointsBack || !BROAD_WORDS.has(word)) &&
        entryWords.some((entryWord) => sameFact(word, entryWord))),
  );
}

/** Words that ask about the whole entry, not one fact: "What happened to her?". */
const WHOLE_ENTRY_WORDS: ReadonlySet<string> = new Set(['happen', 'happened', 'again']);

/** Whether a follow-up asks about the whole entry: "Who is he?", "Tell me about him". */
function asksForWholeEntry(text: string): boolean {
  return tokenise(text).every(
    (word) => FOLLOW_UP_PRONOUNS.has(word) || WHOLE_ENTRY_WORDS.has(word),
  );
}

/**
 * The sentence that fits the question best, or null. Immersion Mode also looks
 * in `poseidonMore`, which wins a tie: the visitor has just read the short reply.
 */
function factFor(text: string, entry: ContentEntry, mode: ChatMode): string | null {
  if (mode === 'learning' || !entry.poseidonMore) {
    return bestSentence(text, entryText(entry, mode), entry.title);
  }
  // "What happened to the Titanic?" asks for the whole story, not for the word "happened".
  const asked = tokenise(text).filter((word) => !WHOLE_ENTRY_WORDS.has(word));
  return bestSentence(
    asked.join(' '),
    `${entry.poseidonMore} ${entry.poseidonDialogue}`,
    entry.title,
  );
}

/** The names of what to ask next: "Triton; Hera". */
function othersAfter(reply: ChatReply, entryId: string, index: SearchIndex): string {
  const names = entriesNext(reply, entryId, index).map((entry) => shortName(entry.title));
  return names.length > 0 ? names.join('; ') : 'another name';
}

/**
 * A follow-up question about the last entry ("When did it sink?"). Poseidon's
 * family and age have their own replies. Anything else gets the one sentence
 * that fits, the whole entry when no single fact is asked ("Who is he?"), or
 * the "does not say" line (kind "notFound", so the AI fallback may answer it).
 * Immersion Mode looks in the short reply and in `poseidonMore`.
 */
function answerFollowUp(
  text: string,
  mode: ChatMode,
  index: SearchIndex,
  last: ContentEntry,
): ChatReply {
  if (last.id === POSEIDON_ENTRY_ID) {
    const words = normalise(text).split(' ');
    const named = words.filter((word) => !FOLLOW_UP_PRONOUNS.has(word)).join(' ');
    const reply = answerMessage(`${named} poseidon`, mode, index);
    if (reply.kind === 'answer' && reply.text !== entryText(last, mode)) return reply;
  }
  const sentence = factFor(text, last, mode);
  if (sentence !== null) return { ...entryReply(last, mode), text: sentence };
  if (asksForWholeEntry(text)) return entryReply(last, mode);
  const reply: ChatReply = { mode, kind: 'notFound', text: '', matched: false, citation: null };
  const name = shortName(last.title);
  if (bestSentence(text, last.historicalContext, last.title) !== null) {
    return { ...reply, text: factsInLearningText(name) };
  }
  return { ...reply, text: nothingMoreText(name, othersAfter(reply, last.id, index), mode) };
}

/**
 * Answers a message with the last answer's entry in mind.
 *
 * - "What is your source?", "Say that again", "Explain that": about the answer itself.
 * - "Tell me more": lists what to ask next.
 * - A message with a pronoun whose words fit the last entry is about that
 *   entry, even when the search finds another one ("Where did she live?").
 * - The same words without a pronoun only count when nothing else answered.
 */
function answerInContext(
  text: string,
  mode: ChatMode,
  index: SearchIndex,
  lastEntryId: string | null,
): FoundReply {
  const reply = answerMessage(text, mode, index);
  const last = lastEntryId ? entryById(index, lastEntryId) : null;
  if (!last || (reply.kind !== 'answer' && reply.kind !== 'notFound' && reply.kind !== 'help')) {
    return reply;
  }
  const words = wholeMessage(text);
  const about = ABOUT_ANSWER.find((name) => ABOUT_ANSWER_PHRASES[name].includes(words));
  if (about) return { ...entryReply(last, mode), text: aboutAnswerText(about, last, mode) };
  if (reply.kind === 'answer' && !hasPronoun(text)) {
    // "How much did the Titanic weigh?" right after the Titanic: the detail, not the same reply.
    const isSameAgain = mode === 'immersion' && reply.text === last.poseidonDialogue;
    const fact = isSameAgain ? factFor(text, last, mode) : null;
    return fact !== null && last.poseidonMore?.includes(fact)
      ? { ...entryReply(last, mode), text: fact }
      : reply;
  }
  if (!isFollowUp(text, last, mode)) return reply;
  if (MORE_PHRASES.includes(words)) {
    const name = shortName(last.title);
    const list = othersAfter(reply, last.id, index);
    const moreText =
      mode === 'learning'
        ? `That is all the museum holds on ${name}. You could ask about: ${list}.`
        : `Of ${name} I have said all, mortal. Ask instead of ${list}.`;
    return { mode, kind: 'help', text: moreText, matched: false, citation: null };
  }
  return answerFollowUp(text, mode, index, last);
}

/** The entry's title and facts, for the AI fallback. Null when there is no such entry. */
export function lastEntryFacts(
  entryId: string | null,
  index: SearchIndex = getSearchIndex(),
): { title: string; facts: string } | null {
  const entry = entryId ? entryById(index, entryId) : null;
  return entry ? { title: entry.title, facts: entry.historicalContext } : null;
}

/** Whether the question names this entry: "titanic" is in the Titanic entry's title. */
export function namesEntry(
  text: string,
  entryId: string,
  index: SearchIndex = getSearchIndex(),
): boolean {
  const title = tokenise(entryById(index, entryId)?.title ?? '');
  return tokenise(text).some((word) => title.some((other) => sameStart(word, other)));
}

/** The reply and suggestions of the chat body, plus the entry the reply came from. */
export interface ChatAnswer extends Pick<ChatResponse, 'reply' | 'suggestions'> {
  /** The entry the reply came from, in either mode. Null when it wasn't an entry. */
  entryId: string | null;
  /** Set when "Tell me more" got the entry's extra lines, so they are not given twice. */
  gaveMore?: true;
  /** Set when the entry probably misses the question, so the AI may answer instead. */
  isLoose?: true;
  /** Set when every surprise had been told, so the list of told entries starts again. */
  startsAgain?: true;
}

/**
 * The opening line for a message that asks for a surprise: '' for "Surprise me",
 * "Hello!" for "Hi, surprise me". Null when it doesn't ask for a surprise.
 */
export function surpriseLead(text: string, mode: ChatMode): string | null {
  if (wantsSurprise(text)) return '';
  const afterName = afterIntroduction(text);
  if (afterName && wantsSurprise(afterName)) return INTRODUCTION_LEAD[mode];
  const smallTalk = splitSmallTalk(text);
  if (smallTalk && wantsSurprise(smallTalk.rest)) {
    return SMALL_TALK_LEADS[smallTalk.group]?.[mode] ?? '';
  }
  return null;
}

/**
 * The reply, what to ask next, and the entry it came from.
 * In Immersion Mode the reply has no citation, so the entry is found by
 * answering the same text in Learning Mode (the mode never changes the entry).
 *
 * "Surprise me" gets a random entry of those the museum offers that the visitor was not
 * told about yet. Once all were told it starts again, but never with the one just shown.
 *
 * @param lastEntryId - The entry of the visitor's last answer, for follow-ups.
 * @param random - Picks the surprise. Tests pass their own.
 * @param hadMore - Whether "Tell me more" already got the extra lines of the last entry.
 * @param told - The entries the visitor was already told about.
 */
export function respond(
  text: string,
  mode: ChatMode,
  index: SearchIndex = getSearchIndex(),
  lastEntryId: string | null = null,
  random: () => number = Math.random,
  hadMore = false,
  told: readonly string[] = [],
): ChatAnswer {
  const lead = surpriseLead(text, mode);
  if (lead !== null && index.entries.length > 0) {
    const others = index.entries.filter(
      ({ entry }) => isOffered(entry) && entry.id !== lastEntryId,
    );
    const untold = others.filter(({ entry }) => !told.includes(entry.id));
    const choices = untold.length > 0 ? untold : others;
    const { entry } = choices[Math.floor(random() * choices.length)] ?? index.entries[0]!;
    const answer = entryReply(entry, mode);
    const reply = lead ? { ...answer, text: `${lead} ${answer.text}` } : answer;
    return {
      reply,
      suggestions: suggestNext(reply, entry.id, index, untold.length > 0 ? told : []),
      entryId: entry.id,
      ...(untold.length > 0 ? {} : { startsAgain: true }),
    };
  }
  const last = lastEntryId ? entryById(index, lastEntryId) : null;
  if (mode === 'immersion' && !hadMore && last?.poseidonMore) {
    if (MORE_OF_SAME.has(wholeMessage(text))) {
      const reply = { ...entryReply(last, mode), text: last.poseidonMore };
      const suggestions = suggestNext(reply, last.id, index, told);
      return { reply, suggestions, entryId: last.id, gaveMore: true };
    }
  }
  const learning = answerInContext(text, 'learning', index, lastEntryId);
  const { isLoose, ...reply } =
    mode === 'learning' ? learning : answerInContext(text, mode, index, lastEntryId);
  // Only Immersion Mode has an answer when the fact is in Poseidon's own lines about the last entry.
  const found = learning.kind === 'answer' ? learning.citation?.entryId : lastEntryId;
  const entryId = reply.kind === 'answer' ? (found ?? null) : null;
  const suggestions = suggestNext(reply, entryId, index, told);
  const answer: ChatAnswer = { reply, suggestions, entryId };
  if (isLoose) answer.isLoose = true;
  // His extra lines are already the answer, so "Tell me more" must not repeat them.
  if (entryId && reply.text === entryById(index, entryId)?.poseidonMore) answer.gaveMore = true;
  return answer;
}
