/**
 * @module engine/tokenise
 *
 * Turns text into search words ("tokens"). The same function is used for the
 * museum entries and for the visitor's question, so both sides match.
 */

/** Common words that tell us nothing about the topic. They are never indexed. */
export const STOP_WORDS = new Set([
  'a',
  'about',
  'an',
  'and',
  'are',
  'as',
  'at',
  'be',
  'by',
  'can',
  'could',
  'did',
  'do',
  'does',
  'for',
  'from',
  'had',
  'has',
  'have',
  'how',
  'i',
  'in',
  'is',
  'it',
  'its',
  'me',
  'my',
  'of',
  'on',
  'or',
  'please',
  'tell',
  'that',
  'the',
  'their',
  'there',
  'they',
  'this',
  'to',
  'was',
  'were',
  'what',
  'when',
  'where',
  'which',
  'who',
  'why',
  'will',
  'with',
  'would',
  'you',
  'your',
]);

/**
 * Splits text into lowercase tokens, dropping punctuation, stop words and
 * single letters.
 *
 * @example tokenise('Tell me about the Cretan Bull!') // ['cretan', 'bull']
 */
export function tokenise(text: string): string[] {
  const words = text.toLowerCase().split(/[^a-z0-9]+/);
  const tokens: string[] = [];
  for (const word of words) {
    if (word.length < 2) continue;
    if (STOP_WORDS.has(word)) continue;
    tokens.push(word);
  }
  return tokens;
}
