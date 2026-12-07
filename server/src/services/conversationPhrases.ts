/**
 * @module services/conversationPhrases
 *
 * The phrases the conversation layer recognises before any search. Started from the old
 * `server/content/changing-sea/lexicon.json` on `feat/spoken-retellings` (`smallTalk`, `followUp`
 * and `another`), with changes:
 *
 * - "ta" dropped (too short and easily confused with other words);
 * - the old guide's name replaced by ways of addressing Poseidon ({@link ADDRESS});
 * - {@link ACTION} is new: "what can I do?" is made only of filler words, so search finds nothing;
 * - the `apology` group is new (change R3): it answers the calming suggestion, "I meant no
 *   offence, great Poseidon", which search would otherwise send to the Great Pacific Garbage
 *   Patch.
 *
 * Every phrase is written already normalised (lowercase, a–z and 0–9, single spaces), so it can
 * be compared with `normalise(text)` directly. A test checks this.
 */

/** The small-talk groups, in the order that decides which one answers ("hi, how are you"). */
export const SMALL_TALK_GROUPS = [
  'apology',
  'howAreYou',
  'thanks',
  'bye',
  'greeting',
  'ack',
] as const;

/** A small-talk group: which kind of short line Poseidon answers with. */
export type SmallTalkGroup = (typeof SMALL_TALK_GROUPS)[number];

/** Apologies, greetings, "how are you", thanks, goodbye and short acknowledgements. */
export const SMALL_TALK: Readonly<Record<SmallTalkGroup, readonly string[]>> = {
  apology: [
    'i meant no offence', 'i meant no offense', 'no offence', 'no offense', 'sorry', 'i m sorry',
    'i am sorry', 'so sorry', 'forgive me', 'i apologise', 'i apologize', 'my apologies',
    'apologies', 'pardon me', 'i beg your pardon', 'i didn t mean it', 'i did not mean it',
  ],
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

/**
 * How Poseidon names each lore topic when he offers topics in the out-of-scope reply (change R4).
 * A test checks every topic in the lore has a name here.
 */
export const TOPIC_NAMES: Readonly<Record<string, string>> = {
  Poseidon: 'my own story',
  'Titans & Primordials': 'the Titans of old',
  'Sea Deities': 'the gods of the sea',
  'Minor Deities & Heroes': 'heroes and lesser gods',
  'Olympian Gods': 'the gods of Olympus',
  'Mythological Creatures': 'the beasts of myth',
  'Giants & Cyclopes': 'the giants and the Cyclopes',
  'Divine Steeds & Animals': 'my horses and sacred beasts',
  'Mythic Hybrids & Monsters': 'the hybrids and monsters of myth',
  'Sea Beings & Spirits': 'the spirits of the sea',
  'Sea Monsters': 'the monsters of the deep',
  'Ancient Sea': 'the ancient sea',
  'Catastrophic Sea Events': 'storms and great waves',
  'Deep-Sea Exploration': 'the exploring of the deep',
  'Marine Pollution & Disasters': 'the poisoning of the sea',
  'Overfishing & Ecosystem Shifts': 'the emptying of the sea',
  'Climate & Warming Ocean': 'the warming ocean',
  'Ocean Governance & Recovery': 'the laws that guard the sea',
};
