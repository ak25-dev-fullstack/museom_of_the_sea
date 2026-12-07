/**
 * @module services/conversationPhrases
 *
 * The phrases the conversation layer recognises before any search. Started from the old
 * `server/content/changing-sea/lexicon.json` on `feat/spoken-retellings` (`smallTalk`, `followUp`
 * and `another`), with changes:
 *
 * - "ta" dropped (too short and easily confused with other words);
 * - the old guide's name replaced by ways of addressing Poseidon ({@link ADDRESS});
 * - {@link ACTION} is new: "what can I do?" is made only of filler words, so search finds nothing.
 *
 * Every phrase is written already normalised (lowercase, a–z and 0–9, single spaces), so it can
 * be compared with `normalise(text)` directly. A test checks this.
 */

/** The small-talk groups, in the order that decides which one answers ("hi, how are you"). */
export const SMALL_TALK_GROUPS = ['howAreYou', 'thanks', 'bye', 'greeting', 'ack'] as const;

/** A small-talk group: which kind of short line Poseidon answers with. */
export type SmallTalkGroup = (typeof SMALL_TALK_GROUPS)[number];

/** Greetings, "how are you", thanks, goodbye and short acknowledgements. */
export const SMALL_TALK: Readonly<Record<SmallTalkGroup, readonly string[]>> = {
  greeting: [
    'hello', 'hi', 'hey', 'hiya', 'howdy', 'greetings', 'good morning', 'good afternoon',
    'good evening', 'good day', 'ahoy', 'what s up',
  ],
  howAreYou: [
    'how are you', 'how are u', 'how r u', 'how is it going', 'how s it going', 'how are things',
    'how do you do', 'how have you been', 'are you well', 'are you ok', 'you ok',
    'how are you doing',
  ],
  thanks: [
    'thanks', 'thank you', 'thank u', 'thx', 'cheers', 'much appreciated', 'appreciate it',
    'many thanks', 'thank you so much', 'thanks so much', 'thanks a lot', 'thank you very much',
    'thanks very much',
  ],
  bye: [
    'bye', 'goodbye', 'good bye', 'see you', 'see ya', 'farewell', 'good night', 'see you later',
    'catch you later', 'later',
  ],
  ack: [
    'ok', 'okay', 'alright', 'all right', 'cool', 'nice', 'great', 'good', 'fine', 'wow',
    'interesting', 'fascinating', 'i see', 'got it', 'understood', 'noted', 'awesome', 'amazing',
    'brilliant', 'lovely', 'sounds good', 'makes sense', 'oh', 'ah', 'hmm', 'lol', 'haha', 'ha',
    'nice one', 'neat', 'right',
  ],
}; // prettier-ignore

/** "Tell me more" about the entry Poseidon told last. */
export const FOLLOW_UP: readonly string[] = [
  'tell me more', 'more', 'explain', 'expand', 'elaborate', 'why', 'how come', 'go on',
  'continue', 'and then', 'what happened next', 'what next', 'then what', 'more details',
  'say more', 'details',
]; // prettier-ignore

/** Another entry like the one Poseidon told last. */
export const ANOTHER: readonly string[] = [
  'another one', 'another', 'something else', 'next one', 'one more', 'another event',
]; // prettier-ignore

/** What the visitor can do for the sea. Answered from the Ocean Governance & Recovery topic. */
export const ACTION: readonly string[] = [
  'what can i do', 'what can we do', 'what should i do', 'what should we do', 'how can i help',
  'how can we help', 'what can be done', 'how do i help', 'how can i save the ocean',
  'how can i save the sea', 'how can we save the ocean', 'how can we save the sea',
  'what can i do to help', 'what can we do to help',
]; // prettier-ignore

/**
 * Ways of addressing Poseidon. They may come with any phrase above ("thanks, great Poseidon")
 * without making it a question about him.
 */
export const ADDRESS: readonly string[] = [
  'poseidon', 'lord poseidon', 'great poseidon', 'mighty poseidon', 'earth shaker', 'my lord',
  'lord',
]; // prettier-ignore
