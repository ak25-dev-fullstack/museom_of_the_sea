/**
 * @module services/lineVariants
 *
 * Other ways to say the fixed lines, so "How are you?" asked twice gets two
 * different answers. The content owner edits the lines here.
 *
 * Each group starts with the line the rest of the code uses. The chat route
 * swaps that line for a random one from its group, never one this visitor
 * saw recently. Everything else in the reply stays the same.
 */
import type { ChatMode } from '@museum/shared';
import { FALLBACK_TEXT } from './chatService.js';
import { SILENT_LINE } from './followUps.js';
import { INSULT_LINES } from './patience.js';
import { SMALL_TALK_REPLIES, type SmallTalkGroup } from './selfReplies.js';

type ExtraLines = Readonly<Record<ChatMode, readonly string[]>>;

/** More lines for each small-talk group. */
export const MORE_SMALL_TALK: Readonly<Record<SmallTalkGroup, ExtraLines>> = {
  apology: {
    immersion: [
      'An apology. The sea has heard fewer of those than you would think.',
      'Very well. I shall call the waves back to heel.',
      'Forgiven, mortal. Water forgets quickly. I do not, but I shall try.',
    ],
    learning: [
      'That is all right. What would you like to know?',
      'No harm done. Ask about a god, a creature or an ocean event.',
    ],
  },
  howAreYou: {
    immersion: [
      'Calm on the surface, mortal. Do not ask what moves beneath.',
      'The tides are high and my horses are swift. I am well.',
      'As deep and as dark as ever. What brings you to my waters?',
      'Well enough. No sailor has angered me yet today.',
    ],
    learning: [
      'All well, thank you. Which part of the museum would you like to explore?',
      'Doing well, and ready for your questions about the sea.',
    ],
  },
  thanks: {
    immersion: [
      'Good manners. Odysseus could have used some.',
      'You honour me, mortal. Ask again if you dare.',
      'Keep your thanks, and keep my waters clean.',
    ],
    learning: ['Happy to help. What next?', 'My pleasure. Ask me anything else about the sea.'],
  },
  bye: {
    immersion: [
      'Fair winds, mortal. I decide how fair.',
      'Until the next tide, then.',
      'Leave if you must. The sea always calls its visitors back.',
    ],
    learning: ['Goodbye. Come back soon.', 'See you next time, and thank you for visiting.'],
  },
  greeting: {
    immersion: [
      'You stand before the Earth-shaker. Ask your question.',
      'Welcome to my halls, mortal. Mind the wet floor.',
      'Ah, a visitor. The deep has been quiet today. Speak.',
    ],
    learning: [
      'Welcome! Ask about a god, a sea creature or the ocean today.',
      'Hi there. What would you like to know about the sea?',
    ],
  },
  ack: {
    immersion: [
      'Is that all? Even the gulls have more to say. Ask.',
      'Good. Now ask me something worthy of a god.',
      'The tide does not wait, mortal. What else would you know?',
    ],
    learning: [
      'What would you like to explore next?',
      'Ready when you are. Ask about anything here.',
    ],
  },
  introduction: {
    immersion: [
      'I have heard ten thousand names shouted over the waves. I will try to keep yours.',
      'A name freely given. Brave. Now ask your question, mortal.',
    ],
    learning: [
      'Welcome! What would you like to know about the sea?',
      'Good to meet you. Ask about a god, a creature or an ocean event.',
    ],
  },
  kindness: {
    immersion: [
      'Sailors once brought me bulls to say as much. Your words will do.',
      'The tide just rose a little. Think nothing of it.',
      'Careful, mortal. Amphitrite hears everything down here.',
    ],
    learning: [
      'Thank you! Which god, creature or ocean event is next?',
      'Glad you are enjoying it. Ask me anything about the sea.',
    ],
  },
};

/** More "not found" lines. */
export const MORE_FALLBACK: ExtraLines = {
  immersion: [
    'My nets came up empty on that one, mortal. Try a god, a monster or a shipwreck.',
    'Not even the Old Man of the Sea could answer that. Ask me of the deep instead.',
    'That lies beyond my shores. Ask of my family, my beasts or my wounded waters.',
    'I rule the sea, not every idle thought. Ask me something with salt in it.',
  ],
  learning: [
    'The museum has nothing on that yet. You could ask about a Greek god, a sea monster or a threat to the ocean.',
    'That is outside this collection. Try a name, such as Medusa, or an event, such as the Titanic.',
    'No entry matches that question. Asking with a name in it usually works best.',
  ],
};

/** More replies to an Immersion Mode insult, by mood. */
export const MORE_INSULT_LINES: Readonly<Record<keyof typeof INSULT_LINES, readonly string[]>> = {
  calm: [
    'Bold words from someone made mostly of water. My water.',
    'Odysseus mocked me once. He was ten years late for dinner. Choose your next words well.',
  ],
  agitated: [
    'The floor is trembling, mortal. That is not the plumbing. Mind your tongue.',
    'I feel a storm coming, and you are standing in it. Do not go on.',
  ],
  furious: [
    'SILENCE! The sea closes over your words. Come back when you have found your manners.',
    'I HAVE HEARD ENOUGH. The waves take this conversation. Return humbler, or not at all.',
  ],
};

/** More ways to start "my halls are silent on that" after a follow-up question. */
export const MORE_SILENT_LINES: readonly string[] = [
  'No tale in my halls tells of that.',
  'The poets left that part out, and so do I.',
  'Even the deep keeps some secrets.',
];

const MODES = ['learning', 'immersion'] as const;

/** Every group of lines that mean the same. The first is the one the code uses. */
export const LINE_GROUPS: readonly (readonly string[])[] = [
  ...(Object.keys(MORE_SMALL_TALK) as SmallTalkGroup[]).flatMap((group) =>
    MODES.map((mode) => [SMALL_TALK_REPLIES[group][mode], ...MORE_SMALL_TALK[group][mode]]),
  ),
  ...MODES.map((mode) => [FALLBACK_TEXT[mode], ...MORE_FALLBACK[mode]]),
  [SILENT_LINE, ...MORE_SILENT_LINES],
  ...(Object.keys(MORE_INSULT_LINES) as (keyof typeof INSULT_LINES)[]).map((mood) => [
    INSULT_LINES[mood],
    ...MORE_INSULT_LINES[mood],
  ]),
];

/** How many shown lines a session remembers. */
export const RECENT_LINES = 12;

/**
 * Swaps a fixed line in `text` for a random one that means the same.
 *
 * @param recent - Lines this visitor saw, oldest first. Lines not in it are
 *   preferred; when all were shown, only the newest is ruled out.
 * @param random - 0 up to 1, like Math.random. Tests pass their own.
 * @returns The new text and the line to remember, or null when nothing was swapped.
 */
export function varyLine(
  text: string,
  recent: readonly string[],
  random: () => number = Math.random,
): { text: string; line: string | null } {
  const group = LINE_GROUPS.find((lines) => text.includes(lines[0]!));
  if (!group) return { text, line: null };
  const unseen = group.filter((line) => !recent.includes(line));
  const newest = recent.findLast((line) => group.includes(line));
  const choices = unseen.length > 0 ? unseen : group.filter((line) => line !== newest);
  const line = choices[Math.floor(random() * choices.length)] ?? group[0]!;
  return { text: text.replace(group[0]!, () => line), line };
}
