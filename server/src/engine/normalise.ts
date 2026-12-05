/**
 * @module engine/normalise
 *
 * Text normalising and whole-word matching from spec §6.1. The engine normalises what the
 * visitor types before matching; lexicon entries are stored already normalised, which the content
 * loader checks with {@link isNormalised}. Pure functions with no imports.
 */

/**
 * Normalises text for matching (spec §6.1): lowercase, remove accents, turn every run of
 * characters other than `a–z` and `0–9` into one space, then trim.
 *
 * @example normalise("Any El Niño news in 2020?") === "any el nino news in 2020"
 * @param text - Any text, e.g. what the visitor typed.
 * @returns The normalised text (possibly empty).
 */
export function normalise(text: string): string {
  return text
    .toLowerCase()
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

/**
 * Whole-word or whole-phrase match (spec §6.1): `term` matches only where it is surrounded by
 * spaces or the ends of the text, so "hell" does not match "hello".
 *
 * @param text - Normalised text.
 * @param term - A normalised word or phrase.
 * @returns `true` if `term` appears in `text` as whole words.
 */
export function containsTerm(text: string, term: string): boolean {
  if (term === '') return false;
  return ` ${text} `.includes(` ${term} `);
}

/**
 * Checks whether a string is already in normalised form.
 *
 * @param text - A lexicon entry, for example.
 * @returns `true` if `normalise(text) === text` and it isn't empty.
 */
export function isNormalised(text: string): boolean {
  return text !== '' && normalise(text) === text;
}

/**
 * Removes every whole-word occurrence of `term` from normalised text (spec §6.2 steps 0 and 1).
 * A `replacement` such as `"|"` keeps the words on either side from joining into a new phrase.
 *
 * @example removeTerm('how many storms', 'how many') === 'storms'
 * @param text - Normalised text.
 * @param term - A normalised word or phrase.
 * @param replacement - What to put in its place (default: nothing).
 * @returns The text without the term, with spaces collapsed.
 */
export function removeTerm(text: string, term: string, replacement = ' '): string {
  if (term === '') return text;
  // Split on " term " repeatedly: back-to-back occurrences share a space, so one pass can miss one.
  let padded = ` ${text} `;
  let previous = '';
  while (previous !== padded) {
    previous = padded;
    padded = padded.split(` ${term} `).join(` ${replacement} `);
  }
  return padded.replace(/\s+/g, ' ').trim();
}
