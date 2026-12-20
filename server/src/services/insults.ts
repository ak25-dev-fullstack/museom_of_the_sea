/**
 * @module services/insults
 *
 * Spots a message that insults Poseidon ("You are stupid", "Shut up") and
 * holds his replies to one.
 *
 * Rule: a rude phrase ("shut up") always counts. An insult word ("stupid")
 * counts only when it comes right after "you", "your" or "Poseidon is",
 * with only small words between ("you are SO stupid", "you're a fake god").
 * So "Why was King Minos so stupid?", "Is your trident fake?" and "You are
 * not boring" are not insults. A question to him ("Were you weak against
 * Zeus?") only counts with a plain insult ("Are you stupid?"), not with a
 * word that can be a fair question (weak, fake, boring).
 */

/** Phrases that are rude on their own, whoever they are aimed at. */
export const RUDE_PHRASES: readonly string[] = [
  'shut up', 'go away', 'get lost', 'i hate you', 'you suck', 'nobody cares',
  'better than you', 'stronger than you', 'shut it',
]; // prettier-ignore

/** Insult words. They only count when the message is aimed at Poseidon. */
export const INSULT_WORDS: readonly string[] = [
  'boring', 'dumb', 'fake', 'fool', 'idiot', 'lame', 'loser', 'moron', 'pathetic', 'rubbish',
  'stupid', 'suck', 'sucks', 'trash', 'ugly', 'useless', 'weak', 'worthless', 'annoying',
  'cringe', 'liar', 'coward',
]; // prettier-ignore

/**
 * Insult words that can also be a fair question ("Were you weak against
 * Zeus?", "Are you fake?"). They count only in a statement ("You are weak").
 */
export const DESCRIBING_WORDS: readonly string[] = [
  'boring', 'fake', 'lame', 'weak', 'ugly', 'annoying',
]; // prettier-ignore

/** Small words allowed between the aim and the insult word: "you are SO stupid". */
export const BETWEEN_WORDS: readonly string[] = [
  'are', 're', 'r', 'so', 'such', 'a', 'an', 'the', 'very', 'really', 'too', 'just', 'most',
  'totally', 'kinda', 'big',
]; // prettier-ignore

/** Words that turn "you ..." into a question to him: "WERE you weak?". */
export const QUESTION_WORDS: readonly string[] = [
  'are', 'were', 'was', 'is', 'am', 'do', 'did', 'does', 'can', 'could', 'will', 'would',
  'should', 'have', 'had',
]; // prettier-ignore

/** Words and phrases that show the message is aimed at Poseidon himself. */
export const AIMED_AT_POSEIDON: readonly string[] = [
  'you', 'your', 'yours', 'yourself', 'u', 'ur', 'poseidon is', 'poseidon s', 'neptune is',
]; // prettier-ignore

/**
 * Poseidon's reply to an insult. In Immersion Mode the route swaps in the
 * line for his mood (see patience.ts); this one is the calm line.
 */
export const INSULT_TEXT: { learning: string; immersion: string } = {
  learning:
    "Learning Mode keeps Poseidon calm, so insults have no effect here. Switch to Immersion Mode if you wish to test the Sea God's temper.",
  immersion: 'Careful, mortal. I have drowned cities for less. Speak again with respect.',
};

/** " you re stupid " from "You're STUPID!": spaces at both ends, so " fool " matches whole words. */
function toWordString(text: string): string {
  const words = text
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter(Boolean);
  return ` ${words.join(' ')} `;
}

/** Whether `words` has `phrase` (one or more words) starting at `at`. */
function startsAt(words: readonly string[], at: number, phrase: string): boolean {
  return phrase.split(' ').every((word, offset) => words[at + offset] === word);
}

/**
 * Whether an insult word comes right after an aim ("you are so stupid"), with
 * only BETWEEN_WORDS in the gap. After a question word ("Were you weak?")
 * DESCRIBING_WORDS do not count.
 */
function insultAimedAtHim(words: readonly string[]): boolean {
  const aims = [...AIMED_AT_POSEIDON, 'youre'];
  for (let at = 0; at < words.length; at++) {
    const aim = aims.find((phrase) => startsAt(words, at, phrase));
    if (aim === undefined) continue;
    let next = at + aim.split(' ').length;
    while (BETWEEN_WORDS.includes(words[next] ?? '')) next++;
    const word = words[next] ?? '';
    if (!INSULT_WORDS.includes(word)) continue;
    const asked = QUESTION_WORDS.includes(words[at - 1] ?? '');
    if (asked && DESCRIBING_WORDS.includes(word)) continue;
    return true;
  }
  return false;
}

/** Whether the message insults Poseidon. */
export function isInsult(text: string): boolean {
  const words = toWordString(text);
  const has = (phrase: string): boolean => words.includes(` ${phrase} `);
  if (RUDE_PHRASES.some(has)) return true;
  return insultAimedAtHim(words.trim().split(' '));
}
