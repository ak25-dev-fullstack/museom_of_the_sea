/**
 * @module services/text
 *
 * Turns text into the words BM25 compares. Pure functions with no imports, so the lore index and
 * a visitor's message are always cut up the same way.
 *
 * `normalise` comes from the old engine (`server/src/engine/normalise.ts` on
 * `feat/spoken-retellings`), unchanged.
 */

/**
 * Lowercases, removes accents, turns every run of characters other than `a–z` and `0–9` into one
 * space, then trims.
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
 * Filler words that say nothing about the topic. They are dropped before scoring, so a question
 * made only of them ("how is it?") matches nothing instead of matching everything a little.
 * Topic words such as "sea", "ocean" and "poseidon" are kept: BM25 already weights them low
 * because so many entries use them.
 */
export const STOP_WORDS: ReadonlySet<string> = new Set([
  'a', 'about', 'after', 'all', 'also', 'am', 'an', 'and', 'any', 'are', 'as', 'at', 'be',
  'been', 'before', 'being', 'but', 'by', 'can', 'could', 'did', 'do', 'does', 'for', 'from',
  'had', 'has', 'have', 'he', 'her', 'his', 'how', 'i', 'if', 'in', 'into', 'is', 'it', 'its',
  'me', 'more', 'my', 'no', 'not', 'of', 'on', 'or', 'our', 'over', 'please', 's', 'she', 'so',
  'some', 'tell', 'than', 'that', 'the', 'their', 'them', 'then', 'there', 'these', 'they',
  'this', 'those', 'to', 'too', 'up', 'very', 'was', 'we', 'were', 'what', 'when', 'where',
  'which', 'who', 'whom', 'why', 'will', 'with', 'would', 'you', 'your',
]); // prettier-ignore

/**
 * Trims a plural ending so "corals" matches "coral": "-ies" becomes "-y" ("fisheries" →
 * "fishery"), and a final "s" is dropped. Words ending in "ss", "us" or "is" keep their "s", so
 * "polyphemus", "atlantis" and "glass" stay whole. Short words and numbers are never changed.
 * It is rough on purpose ("species" → "specy"): the lore and the visitor's words go through the
 * same trim, so they still match.
 *
 * @param word - One normalised word.
 * @returns The word without a plural ending.
 */
export function trimPlural(word: string): string {
  if (word.length <= 3 || /\d/.test(word)) return word;
  if (word.endsWith('ies') && word.length > 4) return `${word.slice(0, -3)}y`;
  if (/(ss|us|is)$/.test(word)) return word;
  if (word.endsWith('s')) return word.slice(0, -1);
  return word;
}

/**
 * Splits text into the words BM25 scores: normalised, filler words dropped, plurals trimmed.
 *
 * @example tokenize("What about the corals?") → ["coral"]
 * @param text - Any text.
 * @returns The words, in order, repeats kept (BM25 counts them).
 */
export function tokenize(text: string): string[] {
  const normalised = normalise(text);
  if (normalised === '') return [];
  return normalised
    .split(' ')
    .filter((word) => !STOP_WORDS.has(word))
    .map(trimPlural);
}
