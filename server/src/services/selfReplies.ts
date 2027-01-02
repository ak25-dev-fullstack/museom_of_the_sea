/**
 * @module services/selfReplies
 *
 * Poseidon's short replies that do not come from a museum entry. The content
 * owner edits the lines here; chatService.ts holds the logic.
 *
 * - SELF_REPLIES: general questions about Poseidon, picked by a topic word
 *   ("How old are you?" -> age). Learning lines use only facts from the
 *   god_poseidon entry and its citations, which the reply cites.
 * - FAMILY_ENTRIES: questions about his family or his animals ("Who is your
 *   father?") are answered with that museum entry (god_kronos). His children
 *   are too many for one entry, so they are a topic in SELF_REPLIES.
 * - SMALL_TALK_REPLIES: apologies, "how are you", thanks, goodbyes,
 *   greetings, short replies like "ok" or "cool", and introductions ("My
 *   name is Sam"). They are not museum answers, so they have no citation.
 *
 * The phrase lists come from the old fix/poseidon-self-questions branch
 * (df2007c, conversationPhrases.ts). Keep them apart from the insult list.
 */
import type { ChatMode } from '@museum/shared';

/** One line for each mode. */
export type ModeLines = Readonly<Record<ChatMode, string>>;

/** What a general question about Poseidon can ask after. */
export const SELF_TOPICS = [
  'children',
  'favourite',
  'food',
  'sleep',
  'friends',
  'enemies',
  'looks',
  'temper',
  'immortal',
  'humans',
  'age',
  'domain',
  'home',
  'names',
] as const;

/** One of SELF_TOPICS. */
export type SelfTopic = (typeof SELF_TOPICS)[number];

/**
 * The words that pick each topic, written as `tokenise` leaves them. Every
 * word must also be in ABOUT_SELF_WORDS (chatService.ts). A test checks this.
 */
export const SELF_TOPIC_WORDS: Readonly<Record<SelfTopic, readonly string[]>> = {
  children: ['child', 'children', 'kid', 'kids', 'sons', 'daughters'],
  favourite: ['favourite', 'favorite', 'favourites', 'favorites'],
  food: ['eat', 'food', 'drink', 'hungry'],
  sleep: ['sleep', 'dream', 'tired'],
  friends: ['friend', 'friends'],
  enemies: ['enemy', 'enemies', 'rival', 'rivals'],
  looks: ['look', 'looks', 'beard', 'hair', 'tall'],
  temper: ['angry', 'mad', 'anger', 'temper', 'evil', 'cruel', 'grumpy'],
  immortal: ['immortal', 'die', 'dead', 'alive', 'mortal'],
  humans: ['humans', 'human', 'mortals', 'people'],
  age: ['old', 'age'],
  domain: ['god', 'deity', 'power', 'powers'],
  home: ['live', 'home', 'dwell'],
  names: ['name', 'called'],
};

/**
 * Questions about himself that need more than one topic word, or a word that
 * is a museum name too: "How do you make an earthquake?". Each has a list of
 * words that must all be there, and they win over SELF_TOPIC_WORDS.
 */
export const SELF_QUESTIONS: readonly { topic: SelfTopic; words: readonly string[] }[] = [
  { topic: 'domain', words: ['earth', 'shaker'] },
  { topic: 'domain', words: ['earthshaker'] },
  { topic: 'domain', words: ['earthquake'] },
  { topic: 'domain', words: ['earthquakes'] },
  { topic: 'names', words: ['same', 'neptune'] },
  // "Which of your children is your favourite?" asks for a favourite, not how many.
  { topic: 'favourite', words: ['children', 'favourite'] },
  { topic: 'favourite', words: ['children', 'favorite'] },
  { topic: 'favourite', words: ['kids', 'favourite'] },
  { topic: 'favourite', words: ['kids', 'favorite'] },
];

/** Words that may stand next to the words of a self question: "MAKE an earthquake". */
export const SELF_QUESTION_FILLER: readonly string[] = [
  'make', 'create', 'cause', 'start', 'same', 'person', 'known',
]; // prettier-ignore

/** Poseidon's reply for each topic. Awaiting content owner approval. */
export const SELF_REPLIES: Readonly<Record<SelfTopic, ModeLines>> = {
  children: {
    immersion:
      'Dozens, mortal. The poets lost count, and so did I. Triton carries my voice, Pegasus took to the sky, and Polyphemus lost his only eye to Odysseus.',
    learning:
      'There is no single number: ancient writers name dozens of children, and their lists differ. The best known include Triton, the Cyclops Polyphemus, the winged horse Pegasus, and the giants Orion and Antaeus.',
  },
  favourite: {
    immersion:
      'A god with favourites makes enemies, mortal. But the first horse sprang from my own trident, and nothing on Olympus runs like it. Draw your own conclusions.',
    learning:
      'The ancient sources name no favourite. They do link Poseidon most closely with horses: Greeks worshipped him as Hippios, Lord of horses.',
  },
  food: {
    immersion:
      'Ambrosia on Olympus, and the smoke of bulls burned on the shore for me. I do not eat the fish. They are my subjects.',
    learning:
      'In Homer the gods eat ambrosia and drink nectar, not human food. People honoured Poseidon with sacrifices, often bulls.',
  },
  sleep: {
    immersion:
      'The sea never lies still, so why should I? Once I looked away to visit the Ethiopians, and Odysseus slipped onto the waves. I have been careful since.',
    learning:
      'Homer shows gods sleeping, but no well-known myth is about Poseidon asleep. In the Odyssey he is away with the Ethiopians when the other gods agree to let Odysseus go home.',
  },
  friends: {
    immersion:
      'Friends? I have tides, horses and a very large family. Delphin the dolphin once pleaded for me and won me a queen. That is friendship. I set him among the stars.',
    learning:
      'Myths speak of allies rather than friends. The dolphin Delphin persuaded Amphitrite to marry Poseidon and was made a constellation. At Troy Poseidon sided with the Greeks, as Hera and Athena did.',
  },
  enemies: {
    immersion:
      'Odysseus, who blinded my son and then boasted of it. Laomedon, who cheated me of my wages at Troy. I have a long memory and a great deal of water.',
    learning:
      "Poseidon's best-known enemy is Odysseus, who blinded his son Polyphemus. He also punished King Laomedon of Troy for refusing to pay for the city walls, and lost Athens to Athena in a contest.",
  },
  looks: {
    immersion:
      'Dark-haired and bearded, with a trident in my hand and bronze-hoofed horses before me. Look at the sea in a storm. That is close enough.',
    learning:
      'Greek art shows Poseidon as a strong, bearded man holding a trident. Homer calls him the dark-haired god.',
  },
  temper: {
    immersion:
      'I am the sea, mortal. Calm for a hundred days, and remembered for the one storm. Give me respect and you will find me gentle enough.',
    learning:
      'Greeks explained storms and earthquakes as the anger of Poseidon. The same god was thanked for calm seas and safe voyages, so he was feared and honoured at once.',
  },
  immortal: {
    immersion:
      'Gods do not die. I have been swallowed whole by my own father and walked out again. What is a century to me?',
    learning:
      'In Greek myth the gods are immortal: they can be hurt or imprisoned, but they do not die or grow old. Kronos swallowed Poseidon at birth, and he still came back.',
  },
  humans: {
    immersion:
      'You build ships of tin and call them unsinkable. You fill my waters with plastic, then weep for the turtles. And yet you keep coming back to the shore to stare at me. I am fond of that.',
    learning:
      'In myth Poseidon both helps and punishes humans: he gave them the horse and safe voyages, and sent floods and monsters when they offended him.',
  },
  age: {
    immersion:
      'I was old before Olympus had a king. Kronos swallowed me at birth, and I waited in his belly until Zeus set me free. Count my years in tides, mortal, not candles.',
    learning:
      'In Greek myth Poseidon is a son of the Titans Kronos and Rhea. Kronos swallowed his children at birth, and Zeus later made him bring them back up (Hesiod, Theogony 453–497). His name, Po-se-da-o, is already on Bronze Age Linear B tablets from Pylos and Knossos.',
  },
  domain: {
    immersion:
      'The sea is mine, every wave and every wreck. I shake the earth when I am angry, I draw springs from dry rock, and I gave mortals the horse.',
    learning:
      'Poseidon was the Greek god of the sea, storms, earthquakes, freshwater springs and horses. Greeks called him Ennosigaios (Earth-shaker) and Hippios (Lord of horses), and sailors prayed to him for safe voyages.',
  },
  home: {
    immersion:
      'My palace lies beneath the waves at Aegae, all gold, with bronze-hoofed horses in its stables. When Zeus calls I take my seat on Olympus, but the deep is my home.',
    learning:
      "In Homer's Iliad (Book 13), Poseidon lives in a golden palace under the sea at Aegae and also takes his seat on Mount Olympus. His great sanctuaries included Cape Sounion and the Isthmus of Corinth.",
  },
  names: {
    immersion:
      'Mortals call me Earth-shaker, Lord of Horses and Saviour of Ships. Rome called me Neptune. Choose one, and say it with respect.',
    learning:
      'Poseidon appears as Po-se-da-o on Mycenaean Linear B tablets. His epithets include Ennosigaios (Earth-shaker), Hippios (Lord of horses) and Asphaleios (the steady one). The Romans linked him with Neptune.',
  },
};

/**
 * Family words, and the entry that answers "Who is your <word>?" or "Who is
 * Poseidon's <word>?". Every id must be a real entry. A test checks this.
 */
export const FAMILY_ENTRIES: Readonly<Record<string, string>> = {
  father: 'god_kronos',
  dad: 'god_kronos',
  mother: 'god_rhea',
  mum: 'god_rhea',
  mom: 'god_rhea',
  parents: 'god_rhea',
  siblings: 'god_rhea',
  sibling: 'god_rhea',
  family: 'god_rhea',
  relatives: 'god_rhea',
  ancestors: 'god_rhea',
  lineage: 'god_rhea',
  genealogy: 'god_rhea',
  grandmother: 'god_gaia',
  uncle: 'god_oceanus',
  brother: 'god_zeus',
  brothers: 'god_zeus',
  sister: 'god_hera',
  sisters: 'god_hera',
  wife: 'god_amphitrite',
  married: 'god_amphitrite',
  queen: 'god_amphitrite',
  daughter: 'god_amphitrite',
  son: 'god_triton',
  animal: 'creature_first_horse',
  animals: 'creature_first_horse',
  pet: 'creature_first_horse',
};

/**
 * Whole messages that ask for his family tree without saying "your". Written as
 * `wholeMessage` leaves them: lowercase, with no punctuation.
 */
export const FAMILY_TREE_PHRASES: readonly string[] = [
  'family', 'the family', 'family tree', 'the family tree', 'show family tree',
  'show me family tree', 'show me the family tree', 'show the family tree', 'open the family tree',
  'see the family tree', 'can i see the family tree', 'i want to see the family tree',
]; // prettier-ignore

/** The small-talk groups, in the order that decides which one answers. */
export const SMALL_TALK_GROUPS = [
  'apology',
  'howAreYou',
  'thanks',
  'bye',
  'greeting',
  'ack',
  'introduction',
  'kindness',
] as const;

/** One of SMALL_TALK_GROUPS. */
export type SmallTalkGroup = (typeof SMALL_TALK_GROUPS)[number];

/**
 * Whole messages that are small talk. Written lowercase with single spaces
 * and no punctuation ("I'm sorry" is "i m sorry"), as chatService compares them.
 */
export const SMALL_TALK: Readonly<Record<SmallTalkGroup, readonly string[]>> = {
  apology: [
    'i meant no offence', 'i meant no offense', 'no offence', 'no offense', 'sorry', 'i m sorry',
    'i am sorry', 'so sorry', 'forgive me', 'i apologise', 'i apologize', 'my apologies',
    'apologies', 'please forgive me', 'i m so sorry', 'i am so sorry', 'i m really sorry',
    'i m very sorry', 'i take it back', 'pardon me', 'i beg your pardon', 'i didn t mean it', 'i did not mean it',
  ],
  howAreYou: [
    'how are you', 'how are u', 'how r u', 'how is it going', 'how s it going', 'how are things',
    'how do you do', 'how have you been', 'are you well', 'are you ok', 'you ok',
    'how are you doing', 'how are you today', 'how are you doing today', 'how is your day',
    'are you angry', 'are you mad', 'are you happy', 'are you sad',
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
  greeting: [
    'hello', 'hi', 'hey', 'hiya', 'howdy', 'greetings', 'good morning', 'good afternoon',
    'good evening', 'good day', 'ahoy', 'what s up', 'hi there', 'hello there', 'hey there',
    'hail', 'all hail', 'nice to meet you', 'pleased to meet you', 'nice to meet u',
  ],
  ack: [
    'ok', 'okay', 'k', 'cool', 'wow', 'lol', 'haha', 'yes', 'yeah', 'yep', 'no', 'nope', 'nah',
    'i see', 'oh', 'ah', 'hmm', 'nice', 'interesting', 'got it', 'sure', 'alright',
    'fair enough', 'amazing', 'awesome',
  ],
  introduction: ['my name is', 'my name s', 'i am called', 'i m called', 'call me'],
  kindness: [
    'i love you', 'love you', 'i like you', 'you are cool', 'you re cool', 'you are amazing',
    'you re amazing', 'you are awesome', 'you re awesome', 'you are the best', 'you re the best',
    'you are great', 'you re great', 'you are funny', 'you re funny', 'you are beautiful',
    'you re beautiful', 'you are strong', 'well done', 'good job', 'good answer', 'great answer',
    'this is cool', 'this is fun', 'i love this', 'i love this museum', 'will you marry me',
    'i pray to you', 'i worship you', 'bless me',
  ],
}; // prettier-ignore

/**
 * Groups that may come before a question ("Hello, who is Zeus?", "Ok, and
 * Medusa?"). The rest of the message is answered as a question.
 */
export const STARTS_QUESTIONS: readonly SmallTalkGroup[] = ['apology', 'thanks', 'greeting', 'ack'];

/**
 * Groups whose phrase is followed by a name, not a question ("My name is
 * Sam"). Up to this many words may follow; the name itself is not used.
 */
export const NAME_WORDS_ALLOWED = 3;

/**
 * Ways of addressing Poseidon. They are removed before the small-talk check,
 * so "Thanks, great Poseidon" is thanks. Longest first.
 */
export const ADDRESS_WORDS: readonly string[] = [
  'lord poseidon', 'great poseidon', 'mighty poseidon', 'earth shaker', 'my lord', 'poseidon',
  'lord',
]; // prettier-ignore

/** Poseidon's reply for each small-talk group. Awaiting content owner approval. */
export const SMALL_TALK_REPLIES: Readonly<Record<SmallTalkGroup, ModeLines>> = {
  apology: {
    immersion: 'Your words are heard. The waters calm, for now.',
    learning: 'No problem. Ask about Poseidon, sea creatures or the changing ocean.',
  },
  howAreYou: {
    immersion: 'Restless, as the sea always is. Few mortals think to ask.',
    learning: "I'm ready to help. Ask about Poseidon, sea creatures or the changing ocean.",
  },
  thanks: {
    immersion: 'Your gratitude is noted, mortal. The sea gives freely, for now.',
    learning: "You're welcome. Ask about another god, creature or ocean event.",
  },
  bye: {
    immersion: 'Go, then. The tide will remember you.',
    learning: 'Goodbye, and thanks for visiting.',
  },
  greeting: {
    immersion: 'Speak, mortal. The ocean listens.',
    learning: 'Hello! Ask about Poseidon, sea creatures or the changing ocean.',
  },
  ack: {
    immersion: 'The sea is patient, mortal, but not endless. Ask me something.',
    learning: 'Ask about Poseidon, the other gods, sea creatures or the changing ocean.',
  },
  introduction: {
    immersion: 'Mortals come and go like foam on the waves. Still, I will hear you. Ask.',
    learning: 'Nice to meet you! Ask about Poseidon, sea creatures or the changing ocean.',
  },
  kindness: {
    immersion: 'Flattery, mortal. I am a god, so I shall allow it.',
    learning: 'That is kind, thank you. What would you like to ask next?',
  },
};

/** Put in front of the answer to "My name is Sam, who is Zeus?". */
export const INTRODUCTION_LEAD: ModeLines = {
  immersion: 'Well met, mortal.',
  learning: 'Nice to meet you!',
};

/**
 * Short lines put in front of an answer when small talk starts a question
 * ("Thank you, who are you?"). A group with a lead-in can start a question;
 * a group without one only counts as a whole message ("How do you do
 * earthquakes?" is a question, not "how do you do"). Awaiting content owner
 * approval.
 */
export const SMALL_TALK_LEADS: Readonly<Partial<Record<SmallTalkGroup, ModeLines>>> = {
  apology: {
    immersion: 'Your words are heard, mortal.',
    learning: 'No problem.',
  },
  thanks: {
    immersion: 'You are welcome, mortal.',
    learning: "You're welcome.",
  },
  greeting: {
    immersion: 'Greetings, mortal.',
    learning: 'Hello!',
  },
};
