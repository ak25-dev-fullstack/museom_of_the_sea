/**
 * @module services/introductions
 *
 * Splits "Hi, my name is [name], how are you?" into the introduction and the
 * question after it. The name itself is never stored.
 */

const GREETING = '(?:(?:hi|hello|hey|hiya|greetings|good (?:morning|afternoon|evening))[,.! ]+)?';
const NAME = "[a-z][a-z'’-]*(?: [a-z][a-z'’-]*){0,2}";

/** "my name is Sam": the words after it are a name, whatever they are. */
const NAMED = new RegExp(
  `^${GREETING}(?:my name is|my name's|i am called|i'm called) (${NAME})(?:[,.!;]+ *(.*))?$`,
  'i',
);

/** "my name is sam how are you": no comma, so the question word ends the name. */
const NAMED_NO_COMMA = new RegExp(
  `^${GREETING}(?:my name is|my name's) [a-z'’-]+ ((?:who|what|when|where|why|how|tell|can|do|did|are|is)\\b.*)$`,
  'i',
);

/** "I'm [name]": only one word with a capital letter, so "I'm lost" is not a name. */
const I_AM = new RegExp(`^${GREETING}(?:i am|i'm|im) (\\S+?)(?:[,.!;]+ *(.*))?$`, 'i');

/** Words that follow "I'm" without being a name, even with a capital letter. */
const NOT_NAMES: ReadonlySet<string> = new Set([
  'back', 'bored', 'cold', 'confused', 'fine', 'good', 'happy', 'here', 'hungry', 'lost', 'ok',
  'ready', 'sad', 'scared', 'sorry', 'sure', 'tired', 'angry', 'sick', 'curious', 'not',
]); // prettier-ignore

/**
 * What follows an introduction: '' when the message is only an introduction,
 * or null when it isn't one.
 *
 * @example afterIntroduction('My name is Sam, who is Zeus?') // 'who is Zeus?'
 */
export function afterIntroduction(text: string): string | null {
  const message = text.trim().replace(/’/g, "'").replace(/\s+/g, ' ');
  const noComma = NAMED_NO_COMMA.exec(message);
  if (noComma) return noComma[1]!;
  const named = NAMED.exec(message);
  if (named) return named[2] ?? '';
  const iAm = I_AM.exec(message);
  if (iAm && /^[A-Z][a-z'-]+$/.test(iAm[1]!) && !NOT_NAMES.has(iAm[1]!.toLowerCase())) {
    return iAm[2] ?? '';
  }
  return null;
}
