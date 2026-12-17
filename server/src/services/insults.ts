/**
 * @module services/insults
 *
 * Spots a message that insults Poseidon ("You are stupid", "Shut up") and
 * holds his replies to one.
 *
 * Rule: a rude phrase ("shut up") always counts. An insult word ("stupid")
 * counts only when it is aimed at Poseidon: the message says "you", "your",
 * "Poseidon is" or "than you". So "Why was King Minos so stupid?" is not an
 * insult, and nor is a question about a weak or fake thing in the museum.
 */

/** Phrases that are rude on their own, whoever they are aimed at. */
export const RUDE_PHRASES: readonly string[] = [
  'shut up', 'go away', 'get lost', 'i hate you', 'you suck', 'nobody cares', 'who cares',
  'better than you', 'stronger than you', 'shut it',
]; // prettier-ignore

/** Insult words. They only count when the message is aimed at Poseidon. */
export const INSULT_WORDS: readonly string[] = [
  'boring', 'dumb', 'fake', 'fool', 'idiot', 'lame', 'loser', 'moron', 'pathetic', 'rubbish',
  'stupid', 'suck', 'sucks', 'trash', 'ugly', 'useless', 'weak', 'worthless', 'annoying',
  'cringe', 'liar', 'coward',
]; // prettier-ignore

/** Words and phrases that show the message is aimed at Poseidon himself. */
export const AIMED_AT_POSEIDON: readonly string[] = [
  'you', 'your', 'yours', 'yourself', 'u', 'ur', 'poseidon is', 'poseidon s', 'neptune is',
]; // prettier-ignore

/** Poseidon's reply to an insult. */
export const INSULT_TEXT: { learning: string; immersion: string } = {
  learning:
    "Learning Mode keeps Poseidon calm, so insults have no effect here. Switch to Immersion Mode if you wish to test the Sea God's temper.",
  immersion:
    'Careful, mortal. I have drowned cities for less. Speak again with respect, or not at all.',
};

/** " you re stupid " from "You're STUPID!": spaces at both ends, so " fool " matches whole words. */
function toWordString(text: string): string {
  const words = text
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter(Boolean);
  return ` ${words.join(' ')} `;
}

/** Whether the message insults Poseidon. */
export function isInsult(text: string): boolean {
  const words = toWordString(text);
  const has = (phrase: string): boolean => words.includes(` ${phrase} `);
  if (RUDE_PHRASES.some(has)) return true;
  return AIMED_AT_POSEIDON.some(has) && INSULT_WORDS.some(has);
}
