/**
 * @module engine/spelling
 *
 * Forgives small spelling mistakes in names: "Posiedon" -> "poseidon",
 * "Titanik" -> "titanic", "Meduza" -> "medusa".
 *
 * Only words the museum doesn't know are changed, only by one letter, and
 * only into a word from an entry title. Short words are left alone, and a
 * word with two equally close names is left alone too, so a guess is never
 * a coin toss.
 */
import { BROAD_WORDS, type SearchIndex } from './bm25.js';
import { tokenise } from './tokenise.js';

/** Words shorter than this are never corrected ("sea", "war", "ox"). */
export const MIN_WORD_LENGTH = 4;

/**
 * How many single-letter edits turn one word into the other. Swapping two
 * letters next to each other counts as one edit ("posiedon" -> "poseidon").
 */
export function editDistance(a: string, b: string): number {
  const rows = a.length + 1;
  const cols = b.length + 1;
  const d: number[][] = Array.from({ length: rows }, (_, i) =>
    Array.from({ length: cols }, (_, j) => (i === 0 ? j : j === 0 ? i : 0)),
  );
  for (let i = 1; i < rows; i++) {
    for (let j = 1; j < cols; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      d[i]![j] = Math.min(d[i - 1]![j]! + 1, d[i]![j - 1]! + 1, d[i - 1]![j - 1]! + cost);
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) {
        d[i]![j] = Math.min(d[i]![j]!, d[i - 2]![j - 2]! + 1);
      }
    }
  }
  return d[a.length]![b.length]!;
}

/**
 * The most edits allowed. One edit catches a wrong, missing, extra or swapped
 * letter. Two would turn "president" into "present" (from a title).
 */
export const MAX_EDITS = 1;

/** Common misspellings that are more than one letter away from the name. */
export const MISSPELLINGS: Readonly<Record<string, string>> = {
  posiden: 'poseidon',
  posideon: 'poseidon',
  posidan: 'poseidon',
  poseidan: 'poseidon',
  afrodite: 'aphrodite',
  afrodity: 'aphrodite',
  minotor: 'minotaur',
  minitor: 'minotaur',
  tsunamy: 'tsunami',
  sunami: 'tsunami',
  dionisus: 'dionysus',
  hefestus: 'hephaestus',
  cronos: 'kronos',
  pegasis: 'pegasus',
};

/** Real words one letter away from a name ("boring" and "boxing"). They are never corrected. */
export const REAL_WORDS: ReadonlySet<string> = new Set([
  'boring', 'worse', 'live', 'lives', 'like', 'house', 'hours', 'wives', 'wave', 'here', 'hero',
  'heroes', 'giants', 'seven', 'thing', 'rules', 'lose', 'loses', 'side', 'mind', 'wing', 'sing',
  'steps', 'horror', 'bigger', 'time', 'mine', 'sorry', 'story', 'laws', 'late', 'rice', 'race',
]); // prettier-ignore

/** Every word in every entry title, except broad words: the names a visitor may misspell. */
export function titleWords(index: SearchIndex): Set<string> {
  const words = new Set<string>();
  for (const item of index.entries) {
    for (const word of tokenise(item.entry.title)) {
      if (word.length >= MIN_WORD_LENGTH && !BROAD_WORDS.has(word)) words.add(word);
    }
  }
  return words;
}

/**
 * The title word a misspelt word was meant to be, or null when the word is
 * known, too short, too far from every title word, or equally close to two.
 */
export function correctWord(word: string, index: SearchIndex, names: Set<string>): string | null {
  if (word.length < MIN_WORD_LENGTH || index.docFrequency.has(word)) return null;
  if (Object.hasOwn(MISSPELLINGS, word)) return MISSPELLINGS[word] ?? null;
  if (REAL_WORDS.has(word)) return null;
  let best: string | null = null;
  let bestDistance = MAX_EDITS + 1;
  let tie = false;
  for (const name of names) {
    if (Math.abs(name.length - word.length) > MAX_EDITS) continue;
    const distance = editDistance(word, name);
    if (distance < bestDistance) {
      best = name;
      bestDistance = distance;
      tie = false;
    } else if (distance === bestDistance) {
      tie = true;
    }
  }
  return best !== null && !tie ? best : null;
}

/**
 * The question with its misspelt names corrected, or null when no word
 * needed correcting.
 *
 * @example correctSpelling(index, 'Who is Posiedon?') // 'who is poseidon'
 */
export function correctSpelling(index: SearchIndex, text: string): string | null {
  const names = titleWords(index);
  const words = text
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter(Boolean);
  let changed = false;
  const corrected = words.map((word) => {
    const fixed = correctWord(word, index, names);
    if (fixed === null) return word;
    changed = true;
    return fixed;
  });
  return changed ? corrected.join(' ') : null;
}
