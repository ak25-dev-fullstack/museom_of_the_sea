/**
 * @module services/help
 *
 * Replies for messages that are about the museum or the chat, not about the
 * sea: "Help", "What can I ask?", "What is Learning Mode?", "Are you an AI?",
 * "Tell me more" with nothing before it, and a single broad word ("gods",
 * "pollution") that matches too many entries to pick one.
 *
 * The whole message must be one of the listed phrases (after dropping
 * "please" and Poseidon's name), so "Help me find Medusa" still searches.
 * Broad-word replies list real entry titles from the index, so they never
 * name something the museum doesn't have.
 */
import type { ChatMode } from '@museum/shared';
import type { SearchIndex } from '../engine/bm25.js';

/** The kinds of help message. */
export const HELP_TOPICS = [
  'whatCanIAsk',
  'modes',
  'aboutGuide',
  'followUp',
  'helpTheOcean',
] as const;
export type HelpTopic = (typeof HELP_TOPICS)[number];

/** Whole messages for each help topic, lowercase, words only. */
export const HELP_PHRASES: Readonly<Record<HelpTopic, readonly string[]>> = {
  whatCanIAsk: [
    'help', 'help me', 'i need help', 'what can i ask', 'what can i ask you', 'what should i ask',
    'what do you know', 'what do you know about', 'how does this work', 'how do i use this',
    'what is this', 'what is this museum', 'what is this place', 'where am i', 'i m bored',
    'im bored', 'i am bored', 'this is boring', 'boring museum', 'can you help me', 'what can you do', 'what do i do', 'menu', 'options', 'topics',
  ],
  modes: [
    'what is learning mode', 'what is immersion mode', 'switch mode', 'switch modes',
    'change mode', 'switch to immersion mode', 'switch to learning mode', 'switch to immersion',
    'switch to learning', 'what are the modes', 'what is the difference between the modes',
  ],
  aboutGuide: [
    'are you an ai', 'are you ai', 'are you a robot', 'are you a bot', 'are you chatgpt',
    'are you a real ai', 'are you a real person', 'are you human', 'am i talking to an ai',
    'are you claude', 'is this ai', 'who made you', 'who created you',
    'who built you', 'who programmed you', 'how do you work', 'how do you know this',
  ],
  followUp: [
    'tell me more', 'more', 'go on', 'continue', 'another one', 'another', 'and then',
    'and then what happened', 'what happened next', 'then what', 'why', 'how', 'really',
    'who killed her', 'who killed him', 'what about her', 'what about him', 'what about them',
  ],
  helpTheOcean: [
    'what can i do to help the ocean', 'how can i help the ocean', 'how can i help the sea',
    'how can i help', 'what can i do', 'how do i save the ocean', 'how can i save the ocean',
    'how can we save the ocean', 'what can we do',
  ],
}; // prettier-ignore

/** The reply for each help topic. Awaiting content owner approval. */
export const HELP_TEXT: Readonly<Record<HelpTopic, { learning: string; immersion: string }>> = {
  whatCanIAsk: {
    learning:
      'This museum has three halls: the Greek gods around Poseidon, the creatures of myth, and the changing sea today. Ask about a name ("Who is Medusa?"), an event ("What happened to the Titanic?") or a threat ("What is coral bleaching?").',
    immersion:
      'Ask me of my kin on Olympus, of the monsters of the deep, or of what mortals have done to my sea. Name one, and I will speak.',
  },
  modes: {
    learning:
      'Learning Mode gives the museum facts with their sources. Immersion Mode lets Poseidon answer in his own voice, and he has a temper. Use the mode switch below the chat to change.',
    immersion:
      'In Immersion Mode you speak to me, the god, as I am. Learning Mode gives the dry facts and the ancient sources. The switch below the chat changes it.',
  },
  aboutGuide: {
    learning:
      'This is a museum guide built by students. Answers come from the museum’s written entries and their sources. Some replies marked "AI, unverified" are written by an AI model when no entry matches.',
    immersion:
      'I am Poseidon as this museum remembers me: every word I speak comes from its halls and its ancient sources.',
  },
  followUp: {
    learning:
      'Please ask the whole question with a name in it, for example "Tell me more about Medusa" or "Who killed Medusa?".',
    immersion: 'Speak plainly, mortal. Name the one you ask about.',
  },
  helpTheOcean: {
    learning:
      'The museum’s entries on the changing sea show what has helped: the 1986 whaling moratorium, protected areas and cleaner shipping. Ask about one of them, or about a threat like plastic or overfishing.',
    immersion:
      'You wish to help my sea? Then learn what has wounded it. Ask me of plastic, of nets, of the warming waters.',
  },
};

/**
 * Single broad words, and the museum topics whose entries answer them. A
 * message that is only one of these lists a few entries to choose from.
 */
export const BROAD_TOPICS: Readonly<Record<string, readonly string[]>> = {
  sea: ['Sea Deities', 'Sea Monsters', 'Climate & Warming Ocean'],
  ocean: ['Sea Deities', 'Sea Monsters', 'Climate & Warming Ocean'],
  god: ['Olympian Gods', 'Sea Deities'],
  gods: ['Olympian Gods', 'Sea Deities'],
  'greek gods': ['Olympian Gods', 'Sea Deities'],
  'greek god': ['Olympian Gods', 'Sea Deities'],
  olympians: ['Olympian Gods'],
  'sea gods': ['Sea Deities'],
  'sea monsters': ['Sea Monsters'],
  'sea creatures': ['Sea Monsters', 'Divine Steeds & Animals'],
  'greek myths': ['Olympian Gods', 'Sea Monsters'],
  'greek mythology': ['Olympian Gods', 'Sea Monsters'],
  mythology: ['Olympian Gods', 'Sea Monsters'],
  giants: ['Giants & Cyclopes'],
  heroes: ['Minor Deities & Heroes'],
  'deep sea': ['Deep-Sea Exploration'],
  shipwrecks: ['Catastrophic Sea Events'],
  ships: ['Catastrophic Sea Events', 'Marine Pollution & Disasters'],
  titans: ['Titans & Primordials'],
  monster: ['Sea Monsters', 'Mythic Hybrids & Monsters'],
  monsters: ['Sea Monsters', 'Mythic Hybrids & Monsters'],
  creatures: ['Sea Monsters', 'Divine Steeds & Animals'],
  myth: ['Olympian Gods', 'Sea Monsters'],
  myths: ['Olympian Gods', 'Sea Monsters'],
  fish: ['Overfishing & Ecosystem Shifts'],
  fishing: ['Overfishing & Ecosystem Shifts'],
  pollution: ['Marine Pollution & Disasters'],
  climate: ['Climate & Warming Ocean'],
  'climate change': ['Climate & Warming Ocean'],
  'global warming': ['Climate & Warming Ocean'],
  disasters: ['Catastrophic Sea Events', 'Marine Pollution & Disasters'],
};

/**
 * Broad words answered by entry id, because no topic fits: the museum's
 * topics hold gods and goddesses together.
 */
export const BROAD_ENTRY_IDS: Readonly<Record<string, readonly string[]>> = {
  goddess: ['god_amphitrite', 'god_athena', 'god_demeter', 'god_aphrodite'],
  goddesses: ['god_amphitrite', 'god_athena', 'god_demeter', 'god_aphrodite'],
};

/** How many entry titles a broad-word reply lists, split by semicolons (titles have commas). */
export const BROAD_CHOICES = 4;

/** Words that may surround a help phrase without changing it. */
const POLITE_WORDS = ['please', 'poseidon', 'lord poseidon', 'great poseidon', 'ok', 'so'];

/** Openers that may come before a broad word: "Tell me about the gods". */
const BROAD_OPENERS = [
  'tell me about', 'show me', 'what are', 'who are', 'the', 'all', 'list', 'name', 'how many',
  'what', 'which',
]; // prettier-ignore

/** Endings that may come after a broad word: "What monsters do you have?". */
const BROAD_ENDINGS = ['do you have', 'do you know', 'are there', 'are here'];

/** "Help, please!" -> "help": lowercase words, polite words dropped from both ends. */
export function wholeMessage(text: string): string {
  let words = text
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter(Boolean)
    .join(' ');
  let changed = true;
  while (changed) {
    changed = false;
    for (const polite of POLITE_WORDS) {
      if (words.startsWith(`${polite} `)) {
        words = words.slice(polite.length + 1);
        changed = true;
      }
      if (words.endsWith(` ${polite}`)) {
        words = words.slice(0, -(polite.length + 1));
        changed = true;
      }
    }
  }
  return words;
}

/** The help topic of a whole message, or null when it isn't a help message. */
export function helpTopic(text: string): HelpTopic | null {
  const words = wholeMessage(text);
  return HELP_TOPICS.find((topic) => HELP_PHRASES[topic].includes(words)) ?? null;
}

/** Whole messages that ask for anything at all. They get a random entry. */
export const SURPRISE_PHRASES: readonly string[] = [
  'surprise me', 'tell me a story', 'tell me a tale', 'tell me something', 'tell me something interesting',
  'tell me a fact', 'tell me a fun fact', 'fun fact', 'random fact', 'give me a random fact',
  'give me a fact', 'what should i see first', 'where should i start', 'where do i start',
  'tell me anything', 'anything', 'you choose', 'you decide', 'pick one', 'i don t know', 'i dont know',
  'i don t know what to ask', 'idk',
]; // prettier-ignore

/** Whether the visitor wants Poseidon to choose. */
export function wantsSurprise(text: string): boolean {
  return SURPRISE_PHRASES.includes(wholeMessage(text));
}

/** "tell me about the gods" -> "gods": openers dropped from the start, endings from the end. */
function dropOpeners(words: string): string {
  const opener = BROAD_OPENERS.find((phrase) => words.startsWith(`${phrase} `));
  if (opener) return dropOpeners(words.slice(opener.length + 1));
  const ending = BROAD_ENDINGS.find((phrase) => words.endsWith(` ${phrase}`));
  return ending ? words.slice(0, -(ending.length + 1)) : words;
}

/** The titles a broad word can list, or none when it isn't a broad word. */
function broadTitles(word: string, index: SearchIndex): string[] {
  const entries = index.entries.map((item) => item.entry);
  // hasOwn: a plain lookup of "constructor" would find JavaScript's built-in one.
  const ids = Object.hasOwn(BROAD_ENTRY_IDS, word) ? (BROAD_ENTRY_IDS[word] ?? []) : [];
  const topics = Object.hasOwn(BROAD_TOPICS, word) ? (BROAD_TOPICS[word] ?? []) : [];
  return [
    ...ids.flatMap((id) => entries.filter((entry) => entry.id === id)),
    ...topics.flatMap((topic) => entries.filter((entry) => entry.topic === topic)),
  ].map((entry) => entry.title);
}

/**
 * A reply listing a few entries for a single broad word ("gods"), or null
 * when the message is not one broad word. Openers are fine ("Tell me about the gods").
 */
export function broadWordText(text: string, mode: ChatMode, index: SearchIndex): string | null {
  const titles = broadTitles(dropOpeners(wholeMessage(text)), index).slice(0, BROAD_CHOICES);
  if (titles.length === 0) return null;
  const list = titles.join('; ');
  return mode === 'learning'
    ? `The museum has a lot on that. Pick one to start: ${list}.`
    : `Many tales lie in my halls, mortal. Choose: ${list}.`;
}
