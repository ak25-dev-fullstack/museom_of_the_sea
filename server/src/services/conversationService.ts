/**
 * @module services/conversationService
 *
 * The conversation layer (change R2 in docs/CONVERSATION_REWORK.md). The chat controller calls
 * {@link respond} for every message, and it decides, in order:
 *
 * 1. **Small talk** ("hi", "how are you", "thanks", "ok"): a short line for the mood. No search.
 * 2. **Follow-up** ("why?", "tell me more"): the next unused `followUps` line of the last entry.
 * 3. **"Another one"**: the first `related` entry of the last entry not seen yet, then the first
 *    unseen entry with the same topic.
 * 4. **"What can I do?"**: the first unseen entry from {@link ACTION_TOPIC}. Every word of that
 *    question is a filler word, so search alone finds nothing.
 * 5. **About Poseidon**: a question that says "you", "your" or his name goes by
 *    {@link aboutPoseidon}: family, trident, horses, enemies and his realm to the entries that
 *    answer them, anything else it names to search, and "who are you?" to his own story. BM25
 *    alone can't: "you" is a filler word and "poseidon" is in most entries, so it scores nothing.
 * 6. **Search**: the best BM25 hit not seen yet. If every hit has been seen, a short reminder,
 *    never the same full text again. If nothing matches, {@link outOfScopeReply} (change R4):
 *    Poseidon says, by mood, that his records don't hold it and names two or three topics, the
 *    ones the suggestions offer (`services/suggestionService.ts`).
 *
 * A message counts as one of steps 1–4 only when it is made of those phrases and filler words
 * alone: "tell me more about coral" goes to search. Small talk wins only when the message has no
 * other phrase, so "ok, tell me more" is a follow-up.
 *
 * Pure functions: no Express, no I/O, no clock, no randomness. {@link respond} never changes the
 * state it is given; it returns a new one. The insult check and lockout (later steps) run in the
 * controller before this layer, which only sees polite messages from a visitor who isn't locked.
 */
import type { MoodLevel, PatienceLevel } from '@museum/shared';
import type { LoreEntry } from '../models/loreSchema.js';
import type { SessionState } from '../models/sessionStore.js';
import { search, type Bm25Index } from './bm25Service.js';
import {
  ABOUT_SELF_PHRASES,
  ABOUT_SELF_STORY,
  ABOUT_SELF_TOPICS,
  ABOUT_SELF_WORDS,
  ACTION,
  ADDRESS,
  ANOTHER,
  asToken,
  FOLLOW_UP,
  SMALL_TALK,
  SMALL_TALK_GROUPS,
  TOPIC_NAMES,
  SELF_WORDS,
  type SmallTalkGroup,
} from './conversationPhrases.js';
import { suggestedEntries, topicOrder } from './suggestionService.js';
import { normalise, STOP_WORDS, tokenize } from './text.js';

/** The topic that answers "what can I do?". */
export const ACTION_TOPIC = 'Ocean Governance & Recovery';

const MOOD_BY_PATIENCE: Record<PatienceLevel, MoodLevel> = {
  3: 'calm',
  2: 'agitated',
  1: 'furious',
  0: 'refusal',
};

/** Poseidon's mood for a patience level. */
export function moodOf(patience: PatienceLevel): MoodLevel {
  return MOOD_BY_PATIENCE[patience];
}

/** The moods Poseidon speaks in. At `refusal` the visitor is locked out and this layer isn't reached. */
export type SpeakingMood = Exclude<MoodLevel, 'refusal'>;

/** The mood Poseidon speaks in: `refusal` counts as furious. */
function speakingMood(state: SessionState): SpeakingMood {
  const mood = moodOf(state.patience);
  return mood === 'refusal' ? 'furious' : mood;
}

/**
 * How the out-of-scope reply begins, by mood. Every out-of-scope reply starts with one of these,
 * so tests can tell it apart from any other reply.
 */
export const OUT_OF_SCOPE_OPENINGS: Readonly<Record<SpeakingMood, string>> = {
  calm: 'My records hold nothing of that, mortal.',
  agitated: 'That is not written in my records.',
  furious: 'My records hold nothing of that, and my patience holds less.',
};

/** "a", "a or b", "a, b or c". */
function orList(items: readonly string[]): string {
  if (items.length <= 1) return items.join('');
  return `${items.slice(0, -1).join(', ')} or ${items.at(-1) ?? ''}`;
}

/**
 * The out-of-scope reply (change R4): in character, by mood, that Poseidon's records don't hold
 * it, then the topics he offers instead.
 *
 * @param mood - Poseidon's mood.
 * @param topics - Two or three lore topics, named with `TOPIC_NAMES`.
 */
export function outOfScopeReply(mood: SpeakingMood, topics: readonly string[]): string {
  const list = orList(topics.map((topic) => TOPIC_NAMES[topic] ?? topic.toLowerCase()));
  const opening = OUT_OF_SCOPE_OPENINGS[mood];
  switch (mood) {
    case 'calm':
      return `${opening} Ask me instead of ${list}.`;
    case 'agitated':
      return `${opening} Ask of ${list}, and be quick.`;
    case 'furious':
      return `${opening} Choose: ${list}.`;
  }
}

/**
 * The topics the out-of-scope reply names: those of the suggested entries first, so the words
 * match the chips, then others in `topicOrder` until there are at least two. At most three.
 */
export function topicsToOffer(index: Bm25Index, state: SessionState): string[] {
  const topics = [...new Set(suggestedEntries(index, state).map((entry) => entry.topic))];
  for (const topic of topicOrder(index)) {
    if (topics.length >= 2) break;
    if (!topics.includes(topic)) topics.push(topic);
  }
  return topics.slice(0, 3);
}

/**
 * Small-talk lines by group and mood. Each group's lines are used in turn, so saying "ok" twice
 * gets two different lines.
 */
export const SMALL_TALK_LINES: Readonly<
  Record<SmallTalkGroup, Readonly<Record<SpeakingMood, readonly string[]>>>
> = {
  apology: {
    calm: ['There is nothing to forgive, mortal. Ask on.'],
    agitated: ['Hm. Your words are heard. Choose the next ones better.'],
    furious: ['Words cost you little. Still, I will hear you, for now.'],
  },
  greeting: {
    calm: [
      'Greetings, mortal. Ask, and the sea will answer.',
      'You hail me again. I am still here, as the tide is.',
    ],
    agitated: ['Yes, yes, greetings. Ask what you came to ask.'],
    furious: ['Spare me your greetings. Speak plainly or be gone.'],
  },
  howAreYou: {
    calm: [
      'I am as the sea is: restless, deep and older than your kind. Ask me of it.',
      'Still vast, still watching. Ask me of my realm.',
    ],
    agitated: ['Restless. Your questions had better be worth my while.'],
    furious: ['Wrathful, and you are not helping. Ask, and be quick.'],
  },
  thanks: {
    calm: [
      'Your thanks are noted, mortal. The sea remembers courtesy.',
      'Gratitude suits you. Ask more, if you wish.',
    ],
    agitated: ['Hm. Thanks are cheap. Ask something worthy.'],
    furious: ['Keep your thanks. Mind your tongue instead.'],
  },
  bye: {
    calm: ['Go, then. The tide will be here when you return.', 'Farewell, mortal. Mind the waves.'],
    agitated: ['Go, then.'],
    furious: ['Begone.'],
  },
  ack: {
    calm: [
      'Ask on, mortal. My realm holds many tales, of myth and of history.',
      'Good. What else would you know of the sea?',
      'Then ask me of something new: a god, a beast, or the changing sea.',
    ],
    agitated: ['Well? Ask, then.'],
    furious: ['Do not waste my time.'],
  },
};

/** Reply when a follow-up comes before Poseidon has told anything. */
export const NOTHING_TO_FOLLOW_REPLY =
  'Of what would you hear more? Ask me first of the sea, its gods or its changes.';

/** Reply when "another one" comes before Poseidon has told anything. */
export const NOTHING_LIKE_IT_REPLY =
  'Another of what? Ask me first of the sea, its gods or its changes.';

/** What kind of reply {@link respond} chose. */
export type ReplyStep =
  | 'smallTalk'
  | 'followUp'
  | 'noMoreFollowUps'
  | 'another'
  | 'action'
  | 'aboutPoseidon'
  | 'search'
  | 'reminder'
  | 'nothingToFollow'
  | 'outOfScope';

/** The reply {@link respond} chose, before the controller turns it into a message. */
export interface ConversationReply {
  step: ReplyStep;
  text: string;
  /** The entry the reply is about. Its `kind` labels the reply as myth or history. */
  entry?: LoreEntry;
}

/** What {@link respond} returns. */
export interface ConversationResult {
  reply: ConversationReply;
  /** The session after this reply. A new object: the input state is never changed. */
  state: SessionState;
}

/** What a message is, from its phrases. `search` means none of steps 1–4. */
type Intent =
  | { kind: 'smallTalk'; group: SmallTalkGroup }
  | { kind: 'followUp' | 'another' | 'action' | 'search' };

/** Every phrase with what it means, longest first, so "tell me more" goes before "more". */
const PHRASES: readonly { words: string; means: string }[] = [
  ...SMALL_TALK_GROUPS.flatMap((group) =>
    SMALL_TALK[group].map((words) => ({ words, means: group })),
  ),
  ...FOLLOW_UP.map((words) => ({ words, means: 'followUp' })),
  ...ANOTHER.map((words) => ({ words, means: 'another' })),
  ...ACTION.map((words) => ({ words, means: 'action' })),
  ...ADDRESS.map((words) => ({ words, means: 'address' })),
  ...ABOUT_SELF_PHRASES.map((words) => ({ words, means: 'self' })),
].sort((a, b) => b.words.length - a.words.length);

/**
 * Finds the intent of a message. It must be made only of known phrases and filler words;
 * any other word ("coral") sends it to search.
 */
export function intentOf(text: string): Intent {
  let rest = ` ${normalise(text)} `;
  const found = new Set<string>();
  for (const { words, means } of PHRASES) {
    while (rest.includes(` ${words} `)) {
      found.add(means);
      rest = rest.replace(` ${words} `, ' ');
    }
  }
  found.delete('address');
  // "Who are you?" is made of filler words, but it is a question: never small talk.
  if (found.has('self')) return { kind: 'search' };
  const leftOver = rest.split(' ').filter((word) => word !== '' && !STOP_WORDS.has(word));
  if (found.size === 0 || leftOver.length > 0) return { kind: 'search' };

  if (found.has('followUp')) return { kind: 'followUp' };
  if (found.has('another')) return { kind: 'another' };
  if (found.has('action')) return { kind: 'action' };
  const group = SMALL_TALK_GROUPS.find((g) => found.has(g));
  return group ? { kind: 'smallTalk', group } : { kind: 'search' };
}

/** The entry with this id, if the index holds it. */
function entryById(index: Bm25Index, id: string | null): LoreEntry | undefined {
  if (id === null) return undefined;
  return index.docs.find((doc) => doc.entry.id === id)?.entry;
}

/** The state after telling an entry's full text: it is seen and becomes the last entry. */
function told(state: SessionState, entry: LoreEntry): SessionState {
  return {
    ...state,
    lastEntryId: entry.id,
    seenEntryIds: state.seenEntryIds.includes(entry.id)
      ? state.seenEntryIds
      : [...state.seenEntryIds, entry.id],
  };
}

function tell(step: ReplyStep, state: SessionState, entry: LoreEntry): ConversationResult {
  return { reply: { step, text: entry.poseidonDialogue, entry }, state: told(state, entry) };
}

function smallTalk(state: SessionState, group: SmallTalkGroup): ConversationResult {
  const lines = SMALL_TALK_LINES[group][speakingMood(state)];
  const count = state.smallTalkTold[group] ?? 0;
  return {
    reply: { step: 'smallTalk', text: lines[count % lines.length] ?? '' },
    state: { ...state, smallTalkTold: { ...state.smallTalkTold, [group]: count + 1 } },
  };
}

function followUp(index: Bm25Index, state: SessionState): ConversationResult {
  const entry = entryById(index, state.lastEntryId);
  if (!entry) return { reply: { step: 'nothingToFollow', text: NOTHING_TO_FOLLOW_REPLY }, state };

  const used = state.followUpsTold[entry.id] ?? 0;
  const line = entry.followUps[used];
  if (line === undefined) {
    // Out of lines on a part of his own story: go on with the next part.
    const next = ABOUT_SELF_STORY.includes(entry.id)
      ? firstUnseen(index, state, ABOUT_SELF_STORY)
      : undefined;
    if (next?.unseen) return tell('aboutPoseidon', state, next.entry);
    return {
      reply: { step: 'noMoreFollowUps', text: `That is all I will say of ${entry.title}.`, entry },
      state,
    };
  }
  return {
    reply: { step: 'followUp', text: line, entry },
    state: { ...state, followUpsTold: { ...state.followUpsTold, [entry.id]: used + 1 } },
  };
}

function another(index: Bm25Index, state: SessionState): ConversationResult {
  const last = entryById(index, state.lastEntryId);
  if (!last) return { reply: { step: 'nothingToFollow', text: NOTHING_LIKE_IT_REPLY }, state };

  const unseen = (entry: LoreEntry | undefined): entry is LoreEntry =>
    entry !== undefined && !state.seenEntryIds.includes(entry.id);
  const next =
    last.related.map((id) => entryById(index, id)).find(unseen) ??
    index.docs.map((doc) => doc.entry).find((e) => e.topic === last.topic && unseen(e));
  if (next) return tell('another', state, next);
  return {
    reply: {
      step: 'reminder',
      text: `I have told you every tale I hold like ${last.title}.`,
      entry: last,
    },
    state,
  };
}

function action(index: Bm25Index, state: SessionState): ConversationResult {
  const inTopic = index.docs.map((doc) => doc.entry).filter((e) => e.topic === ACTION_TOPIC);
  const next = inTopic.find((e) => !state.seenEntryIds.includes(e.id));
  if (next) return tell('action', state, next);
  const first = inTopic[0];
  if (!first) return outOfScope(index, state);
  return reminder(state, first);
}

function reminder(state: SessionState, entry: LoreEntry): ConversationResult {
  return {
    reply: {
      step: 'reminder',
      text: `I have already spoken of ${entry.title}. Ask me of something new.`,
      entry,
    },
    // The visitor can still ask "tell me more" about it.
    state: { ...state, lastEntryId: entry.id },
  };
}

/** Nothing in the lore matches: say so in character and offer topics (change R4). */
function outOfScope(index: Bm25Index, state: SessionState): ConversationResult {
  const text = outOfScopeReply(speakingMood(state), topicsToOffer(index, state));
  return { reply: { step: 'outOfScope', text }, state };
}

function searchLore(index: Bm25Index, state: SessionState, text: string): ConversationResult {
  const hits = search(index, text);
  const best = hits[0];
  if (!best) return outOfScope(index, state);
  const unseen = hits.find((hit) => !state.seenEntryIds.includes(hit.entry.id));
  return unseen ? tell('search', state, unseen.entry) : reminder(state, best.entry);
}

/** The first entry of these ids not seen yet, else the first that exists. */
function firstUnseen(
  index: Bm25Index,
  state: SessionState,
  ids: readonly string[],
): { entry: LoreEntry; unseen: boolean } | undefined {
  const entries = ids.map((id) => entryById(index, id)).filter((e): e is LoreEntry => !!e);
  const unseen = entries.find((e) => !state.seenEntryIds.includes(e.id));
  if (unseen) return { entry: unseen, unseen: true };
  const first = entries[0];
  return first ? { entry: first, unseen: false } : undefined;
}

/**
 * Answers a question about Poseidon himself, or returns `undefined` when the message doesn't
 * say "you", "your" or his name (search handles it then).
 *
 * The words left once his names and filler words are gone decide:
 * - a word naming something in the lore ("hades", "medusa", "coral") goes to search, so "your
 *   brother Hades" is Hades and "what do you think of coral" is coral. A topic word in the same
 *   question ("brother") picks, among the hits, an entry it points to;
 * - else a topic word ("father", "trident", "wife") tells the first unseen entry for it;
 * - else, when only general words are left ("who are you", "your story", "where do you live"),
 *   the next part of his own story ({@link ABOUT_SELF_STORY}), starting with his own entry;
 * - else (a word nothing in the lore holds, "what is your favourite football team") the
 *   out-of-scope reply.
 */
export function aboutPoseidon(
  index: Bm25Index,
  state: SessionState,
  text: string,
): ConversationResult | undefined {
  // Checked before filler words are dropped: "you" and "your" are filler words.
  const words = normalise(text).split(' ');
  if (!words.some((word) => SELF_WORDS.has(asToken(word)))) return undefined;

  const content = tokenize(text).filter((token) => !SELF_WORDS.has(token));
  const topicIds = [...new Set(content.flatMap((token) => ABOUT_SELF_TOPICS[token] ?? []))];
  const named = content.filter(
    (token) => ABOUT_SELF_TOPICS[token] === undefined && !ABOUT_SELF_WORDS.has(token),
  );

  if (named.length > 0) {
    const hits = search(index, content.join(' '));
    const unseenHits = hits.filter((hit) => !state.seenEntryIds.includes(hit.entry.id));
    const best = unseenHits.find((hit) => topicIds.includes(hit.entry.id)) ?? unseenHits[0];
    if (best) return tell('aboutPoseidon', state, best.entry);
    if (hits[0]) return reminder(state, hits[0].entry);
    if (topicIds.length === 0) return outOfScope(index, state);
  }

  const pick = firstUnseen(index, state, topicIds.length > 0 ? topicIds : ABOUT_SELF_STORY);
  if (!pick) return outOfScope(index, state);
  return pick.unseen ? tell('aboutPoseidon', state, pick.entry) : reminder(state, pick.entry);
}

/**
 * Chooses Poseidon's reply to a polite message from a visitor who isn't locked out.
 *
 * @param index - The lore, from `buildIndex`.
 * @param state - The visitor's session. Not changed.
 * @param text - What the visitor typed.
 * @returns The reply and the session after it.
 */
export function respond(index: Bm25Index, state: SessionState, text: string): ConversationResult {
  const intent = intentOf(text);
  switch (intent.kind) {
    case 'smallTalk':
      return smallTalk(state, intent.group);
    case 'followUp':
      return followUp(index, state);
    case 'another':
      return another(index, state);
    case 'action':
      return action(index, state);
    case 'search':
      return aboutPoseidon(index, state, text) ?? searchLore(index, state, text);
  }
}
