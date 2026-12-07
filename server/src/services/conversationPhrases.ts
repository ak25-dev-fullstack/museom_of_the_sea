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

import { normalise, trimPlural } from './text.js';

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

/** A plain word as `tokenize` leaves it: "brothers" → "brother", "Poseidon's" stays whole. */
export function asToken(word: string): string {
  return trimPlural(normalise(word));
}

function tokenSet(words: readonly string[]): ReadonlySet<string> {
  return new Set(words.map(asToken));
}

/**
 * Whole questions about Poseidon himself made only of filler words ("who are you?"), so the
 * intent check sends them to the about-Poseidon step instead of small talk ("hi, who are you").
 */
export const ABOUT_SELF_PHRASES: readonly string[] = [
  'who are you', 'what are you', 'who art thou', 'what art thou', 'who are u',
]; // prettier-ignore

/**
 * Words that make a question about Poseidon himself: "you" and "your" (always him, since the
 * visitor is talking to him) and his names. Every word list below is written plainly and stored as
 * `tokenize` leaves words ({@link asToken}), so "yours" matches "your".
 */
export const SELF_WORDS: ReadonlySet<string> = tokenSet([
  'you', 'your', 'yourself', 'yourselves', 'u', 'ur', 'thee', 'thou', 'thy', 'thine', 'ye',
  'poseidon', 'neptune', 'earthshaker',
]); // prettier-ignore

/**
 * Words that ask about Poseidon in general (who he is, his story, his powers, his home) without
 * naming anything in the lore. A question about him made only of these and filler words gets
 * his own entry.
 */
export const ABOUT_SELF_WORDS: ReadonlySet<string> = tokenSet([
  // who he is
  'who', 'name', 'named', 'called', 'call', 'identity', 'introduce', 'describe', 'story', 'tale',
  'life', 'history', 'background', 'origin', 'legend', 'myth', 'biography', 'yourself',
  // what he is
  'god', 'deity', 'divine', 'immortal', 'real', 'exist', 'really', 'actually', 'kind', 'character',
  'person', 'being', 'famous', 'known', 'title', 'epithet', 'nickname',
  // what he does
  'power', 'ability', 'domain', 'rule', 'ruler', 'job', 'role', 'duty', 'control', 'command',
  'responsible', 'do', 'does', 'purpose', 'cause', 'caused', 'make', 'made', 'create',
  'created', 'invent', 'invented', 'start', 'started', 'bring', 'brought',
  // how he is
  'old', 'age', 'look', 'appearance', 'like', 'feel', 'think', 'opinion', 'favourite',
  'favorite', 'personality', 'strong', 'strongest', 'powerful', 'great', 'mighty', 'lord',
  // where he is worshipped and lives
  'live', 'home', 'palace', 'house', 'dwell', 'stay', 'worship', 'worshipped', 'temple',
  'sanctuary', 'shrine', 'sacred', 'symbol', 'cult', 'altar', 'pray', 'prayer', 'offering',
  'olympus', 'mount', 'aegae', 'sounion', 'isthmian', 'games',
  // filler a question about him often carries
  'know', 'want', 'learn', 'hear', 'ask', 'explain', 'tell', 'talk', 'speak', 'more', 'something',
  'everything', 'thing', 'anything', 'please', 'oh', 'o', 'hail', 'r', 'hi', 'hello', 'hey',
  'hiya', 'greetings', 'ok', 'okay', 'so', 'well', 'um', 'thanks', 'dear', 'again', 'else',
]); // prettier-ignore

/**
 * What a question about Poseidon asks after, and the entries that answer it in order: the first
 * not seen yet is told. Keys are stored as `tokenize` leaves them ("brothers" is "brother").
 * The first group a word appears in wins. A test checks every id is in the lore.
 */
export const ABOUT_SELF_TOPICS: Readonly<Record<string, readonly string[]>> = (() => {
  const groups: readonly [readonly string[], readonly string[]][] = [
    // his parents, his birth and being swallowed by Kronos
    [
      ['father', 'dad', 'daddy', 'papa', 'parent', 'born', 'birth', 'childhood', 'young', 'youth',
        'swallowed', 'swallow', 'belly', 'titan', 'kronos', 'cronus', 'saturn'],
      ['god_kronos', 'god_rhea'],
    ],
    [['mother', 'mom', 'mum', 'mommy', 'mummy', 'mama', 'ma', 'rhea'], ['god_rhea', 'god_kronos']],
    [['grandmother', 'grandma', 'grandfather', 'grandpa', 'grandparent', 'ancestor', 'gaia', 'earth'],
      ['god_gaia']],
    // his brothers, sisters and the whole family
    [['brother'], ['god_zeus', 'god_hades']],
    [['sister'], ['god_hera', 'god_demeter', 'god_hestia']],
    [['sibling', 'family', 'relative', 'related', 'olympian'],
      ['god_kronos', 'god_zeus', 'god_hades', 'god_hera', 'god_demeter', 'god_hestia',
        'god_amphitrite', 'creature_triton']],
    // the lots drawn for sky, sea and underworld
    [['lot', 'lots', 'drew', 'draw', 'share', 'divided', 'zeus', 'jupiter', 'king'],
      ['god_zeus', 'god_hades']],
    // his wife and his love
    [['wife', 'queen', 'consort', 'spouse', 'married', 'marry', 'marriage', 'wedding', 'husband',
      'partner', 'love', 'lover', 'loved', 'girlfriend', 'romance', 'amphitrite', 'salacia'],
      ['god_amphitrite', 'creature_delphin']],
    // his children
    [['son', 'child', 'children', 'kid', 'offspring', 'heir', 'descendant', 'baby', 'babies'],
      ['creature_triton', 'creature_polyphemus', 'creature_pegasus', 'creature_chrysaor',
        'creature_orion', 'creature_aloadae', 'creature_antaeus', 'creature_amycus']],
    [['herald', 'messenger', 'conch', 'shell', 'triton'], ['creature_triton']],
    // his trident
    [['trident', 'weapon', 'spear', 'fork', 'forged', 'forge', 'got', 'get', 'cyclopes'],
      ['creature_elder_cyclopes', 'god_poseidon']],
    // his horses and creatures
    [['horse', 'steed', 'stallion', 'mare', 'foal', 'chariot', 'ride', 'riding', 'hippios'],
      ['creature_first_horse', 'creature_hippocampus', 'creature_arion', 'creature_pegasus']],
    [['dolphin', 'pet', 'animal', 'companion', 'friend', 'creature', 'beast'],
      ['creature_delphin', 'creature_hippocampus']],
    [['monster', 'servant', 'punish', 'punishment', 'punished', 'curse', 'cursed', 'sent'],
      ['creature_trojan_cetus', 'creature_ethiopian_cetus', 'creature_bull_of_hippolytus',
        'creature_cretan_bull']],
    // his enemies, rivals and grudges
    [['enemy', 'enemies', 'rival', 'foe', 'grudge', 'hate', 'hated', 'revenge', 'vengeance',
      'fight', 'fought', 'war', 'battle', 'odysseus', 'ulysses'],
      ['creature_polyphemus', 'god_athena', 'god_hera']],
    [['athena', 'athens', 'olive', 'acropolis', 'contest', 'city', 'lost', 'lose'],
      ['god_athena', 'creature_first_horse']],
    // his earthquakes and storms: the myth first, then the real ones
    [['earthquake', 'quake', 'shake', 'shaking', 'shaker', 'tremor', 'storm', 'tempest',
      'flood', 'tsunami'],
      ['god_poseidon', 'lisbon_earthquake_tsunami_1755', 'tohoku_tsunami_2011']],
    // his realm today, his anger and what he thinks of mortals
    [['sea', 'ocean', 'realm', 'kingdom', 'water', 'wave', 'happening', 'changing', 'today',
      'now', 'angry', 'anger', 'wrath', 'rage', 'mad', 'upset', 'sad', 'worried', 'worry',
      'human', 'mortal', 'people', 'humanity', 'mankind', 'us'],
      ['the_changing_sea_overview', 'humpback_whale_conservation_recovery']],
  ]; // prettier-ignore
  const topics: Record<string, readonly string[]> = {};
  for (const [words, ids] of groups) for (const word of words) topics[asToken(word)] ??= ids;
  return topics;
})();

/**
 * Poseidon's own story, told one entry at a time when the visitor asks about him in general
 * ("who are you?", then "tell me more about yourself"): who he is, his birth, the lots drawn
 * with his brothers, his trident, his queen, his gift of the horse. A test checks every id is
 * in the lore.
 */
export const ABOUT_SELF_STORY: readonly string[] = [
  'god_poseidon',
  'god_kronos',
  'god_zeus',
  'creature_elder_cyclopes',
  'god_amphitrite',
  'creature_first_horse',
];
