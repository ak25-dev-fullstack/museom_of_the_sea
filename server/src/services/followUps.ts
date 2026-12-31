/**
 * @module services/followUps
 *
 * Replies to messages about the answer Poseidon just gave: "When did it
 * sink?", "What is your source?", "Say that again", "Explain that simply".
 *
 * A follow-up never repeats the whole entry. It gets the one sentence of the
 * entry that fits the question, or an honest "the museum doesn't say".
 */
import type { ChatMode } from '@museum/shared';
import type { ContentEntry } from '../content/schema.js';
import { tokenise } from '../engine/tokenise.js';
import { shortName } from './suggestions.js';

/** What a message can want from the last answer. */
export const ABOUT_ANSWER = ['source', 'repeat', 'simpler'] as const;
export type AboutAnswer = (typeof ABOUT_ANSWER)[number];

/** Whole messages for each one, lowercase, words only. */
export const ABOUT_ANSWER_PHRASES: Readonly<Record<AboutAnswer, readonly string[]>> = {
  source: [
    'what is your source', 'what s your source', 'what are your sources', 'source', 'sources',
    'where did you get that', 'where did you get that from', 'where is that from',
    'how do you know', 'how do you know that', 'are you sure', 'is that true', 'is this true',
    'that s wrong', 'that is wrong', 'that s not true', 'that is not true', 'prove it',
  ],
  repeat: [
    'what did you say', 'what did you just say', 'say that again', 'repeat that', 'repeat',
    'can you repeat that', 'again', 'pardon', 'come again',
  ],
  simpler: [
    'explain that', 'explain that simply', 'explain it simply', 'explain', 'in simple words',
    'i don t understand', 'i dont understand', 'i do not understand', 'i don t get it',
    'what do you mean', 'what does that mean', 'can you say that shorter', 'shorter', 'simpler',
    'that s too long', 'too long', 'summarise', 'summarize', 'summarise that', 'summarize that',
  ],
}; // prettier-ignore

/** Words that fit many sentences, so they don't show that a sentence answers the question. */
const WEAK_WORDS: ReadonlySet<string> = new Set([
  'like', 'name', 'called', 'first', 'long', 'many', 'much', 'people', 'then', 'after', 'before',
  'now', 'still', 'so', 'but', 'ok', 'he', 'him', 'his', 'she', 'her', 'hers', 'them', 'one',
  'again', 'become', 'became', 'getting', 'left', 'made', 'king',
]); // prettier-ignore

/** Splits on ". " and "? ", so "480 BCE" and "c. 1600 BCE" stay whole. */
export function sentencesOf(text: string): string[] {
  return text.split(/(?<=[^c][.!?])\s+(?=[A-Z])/);
}

/** Whether two words are the same or one starts the other: "sink" and "sinking". */
export function sameStart(a: string, b: string): boolean {
  if (a === b) return true;
  return Math.min(a.length, b.length) >= 4 && (a.startsWith(b) || b.startsWith(a));
}

/** Word pairs `sameStart` misses: a question's word and the forms entries use. */
const WORD_FORMS: Readonly<Record<string, readonly string[]>> = {
  die: ['died', 'dead', 'death', 'deaths', 'killed', 'killing', 'lost', 'lives'],
  died: ['dead', 'death', 'deaths', 'killed', 'killing', 'lost', 'lives'],
  kill: ['slew', 'slain', 'beheaded', 'killed', 'killing'],
  killed: ['slew', 'slain', 'beheaded', 'killing', 'kill'],
  sink: ['sank', 'sinking', 'sunk'],
  live: ['lived', 'dwelt', 'home', 'palace', 'cave'],
  children: ['son', 'sons', 'daughter', 'daughters', 'mother', 'father', 'child'],
  kids: ['son', 'sons', 'daughter', 'daughters', 'children'],
  parents: ['son', 'daughter', 'mother', 'father', 'born'],
  born: ['birth', 'son', 'daughter'],
  blinded: ['blinding', 'blind'],
  weigh: ['tonnes', 'tons'],
  weight: ['tonnes', 'tons'],
  heavy: ['tonnes', 'tons'],
};

/** Whether a word of the entry answers a word of the question: "sink" and "sank". */
export function sameFact(asked: string, word: string): boolean {
  return sameStart(asked, word) || (WORD_FORMS[asked] ?? []).includes(word);
}

/**
 * The sentence of `text` that shares the most telling words with the
 * question, or null when none shares any. The same word counts double, a form
 * of it once. The entry's own name doesn't count.
 */
export function bestSentence(question: string, text: string, title: string): string | null {
  const name = new Set(tokenise(title));
  const asked = tokenise(question).filter((word) => !WEAK_WORDS.has(word) && !name.has(word));
  let best: string | null = null;
  let bestCount = 0;
  for (const sentence of sentencesOf(text)) {
    const words = tokenise(sentence);
    let count = 0;
    for (const word of asked) {
      if (words.some((other) => sameStart(word, other))) count += 2;
      else if (words.some((other) => (WORD_FORMS[word] ?? []).includes(other))) count += 1;
    }
    if (count > bestCount) {
      best = sentence;
      bestCount = count;
    }
  }
  return best;
}

/** The entry's text for a mode. */
export function entryText(entry: ContentEntry, mode: ChatMode): string {
  return mode === 'learning' ? entry.historicalContext : entry.poseidonDialogue;
}

/** Starts the Immersion reply that lists an entry's sources. */
export const SOURCES_LINE = 'You doubt a god? Then ask my witnesses on';

/** The reply to a message about the last answer. */
export function aboutAnswerText(about: AboutAnswer, last: ContentEntry, mode: ChatMode): string {
  const name = shortName(last.title);
  const sources = last.citations.join('; ');
  if (about === 'repeat') return entryText(last, mode);
  if (about === 'simpler') {
    const short = sentencesOf(entryText(last, mode))[0] ?? '';
    return mode === 'learning' ? `In short: ${short}` : `Then hear only this, mortal. ${short}`;
  }
  return mode === 'learning'
    ? `That comes from the museum's entry on ${name}. Sources: ${sources}.`
    : `${SOURCES_LINE} ${name}: ${sources}.`;
}

/** Starts the Immersion line below. lineVariants.ts has other ways to say it. */
export const SILENT_LINE = 'My halls are silent on that, mortal.';

/** Said when nothing fits a follow-up question. `others` are names to ask about. */
export function nothingMoreText(name: string, others: string, mode: ChatMode): string {
  return mode === 'learning'
    ? `I could not find that in the museum's entry on ${name}. You could ask about: ${others}.`
    : `${SILENT_LINE} Ask instead of ${others}.`;
}

/** Said in Immersion Mode when only the Learning Mode text has the answer. */
export function factsInLearningText(name: string): string {
  return `I speak in tales, mortal, not in tallies. Learning Mode keeps the record of ${name}.`;
}
