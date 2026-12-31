/**
 * @module services/insults
 *
 * Spots a message that insults Poseidon ("You are stupid", "Shut up") and
 * holds his replies to one.
 *
 * Rule: a rude phrase ("shut up") or a swear word always counts, and so does a
 * message that is only an insult ("stupid god"). An insult word ("stupid")
 * counts only when it comes right after "you", "your" or "Poseidon is",
 * with only small words between ("you are SO stupid", "you're a fake god").
 * So "Why was King Minos so stupid?", "Is your trident fake?" and "You are
 * not boring" are not insults. A question to him ("Were you weak against
 * Zeus?") only counts with a plain insult ("Are you stupid?"), not with a
 * word that can be a fair question (weak, fake, boring).
 */

/** Phrases that are rude on their own, whoever they are aimed at. */
export const RUDE_PHRASES: readonly string[] = [
  'shut up', 'go away', 'get lost', 'i hate you', 'you suck', 'nobody cares', 'shut it',
  'nobody likes you',
]; // prettier-ignore

/** Rude in a statement ("Zeus is better than you"), fair in a question ("Is he stronger than you?"). */
export const COMPARING_PHRASES: readonly string[] = ['better than you', 'stronger than you'];

/** Rude only when they are the whole message: "Why does Athena hate you?" is a fair question. */
export const RUDE_MESSAGES: readonly string[] = [
  'hate you', 'you smell', 'you stink', 'you are nothing', 'you re nothing', 'f you',
  'you are not a real god', 'you re not a real god', 'i will kill you', 'i ll kill you',
]; // prettier-ignore

/** Swear words. They always count, whoever they are aimed at. */
export const SWEAR_WORDS: readonly string[] = [
  'fuck', 'fucking', 'fucker', 'shit', 'shitty', 'bullshit', 'bitch', 'bastard', 'asshole',
  'arsehole', 'cunt', 'dickhead', 'twat', 'wanker', 'wtf', 'stfu',
]; // prettier-ignore

/** Words that may stand next to an insult word when that is the whole message: "stupid god". */
const ALONE_WORDS: readonly string[] = ['god', 'poseidon', 'neptune', 'old', 'lol', 'haha', 'a'];

/** Words that start a question about someone else: "WHO is stronger than you?". */
const ASKING_WORDS: readonly string[] = ['who', 'what', 'which', 'why', 'how'];

/** Insult words. They only count when the message is aimed at Poseidon. */
export const INSULT_WORDS: readonly string[] = [
  'boring', 'dumb', 'fake', 'fool', 'idiot', 'lame', 'loser', 'moron', 'pathetic', 'rubbish',
  'stupid', 'suck', 'sucks', 'trash', 'ugly', 'useless', 'weak', 'worthless', 'annoying',
  'cringe', 'liar', 'coward', 'terrible',
]; // prettier-ignore

/**
 * Insult words that can also be a fair question ("Were you weak against
 * Zeus?", "Are you fake?"). They count only in a statement ("You are weak").
 */
export const DESCRIBING_WORDS: readonly string[] = [
  'boring', 'fake', 'lame', 'weak', 'ugly', 'annoying', 'terrible',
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
    // "Tell me about your terrible storms" is about the storms, not about him.
    const after = words[next + 1];
    if (aim === 'your' && word === 'terrible' && after && !ALONE_WORDS.includes(after)) continue;
    return true;
  }
  return false;
}

/** Whether the message insults Poseidon. */
export function isInsult(text: string): boolean {
  const words = toWordString(text);
  const has = (phrase: string): boolean => words.includes(` ${phrase} `);
  if (RUDE_PHRASES.some(has) || SWEAR_WORDS.some(has)) return true;
  if (RUDE_MESSAGES.includes(words.trim())) return true;
  const list = words.trim().split(' ');
  const asks = [...QUESTION_WORDS, ...ASKING_WORDS].includes(list[0] ?? '');
  if (!asks && COMPARING_PHRASES.some(has)) return true;
  if (
    list.some((word) => INSULT_WORDS.includes(word)) &&
    list.every((word) => INSULT_WORDS.includes(word) || ALONE_WORDS.includes(word))
  ) {
    return true;
  }
  return insultAimedAtHim(list);
}
