/**
 * @module services/animations
 *
 * Adds an animation to the replies that have one. The server only sends its name
 * and the client plays it: Odysseus's wanted poster drops into the chat.
 *
 * Like a recording, an animation belongs to an entry's `poseidonDialogue`, not to a
 * question: "Who is Odysseus?" and "Why did you punish Ulysses?" both get the poster.
 * Learning Mode has none, because the poster is in Poseidon's own words ("my son").
 */
import type { ChatReply, ReplyAnimation } from '@museum/shared';
import { getContent } from '../content/loadContent.js';

/** The entries with an animation, by entry id. */
const ENTRY_ANIMATIONS: Readonly<Record<string, ReplyAnimation>> = {
  god_odysseus: 'wantedPoster',
};

/** The reply with its animation, or unchanged when it has none. Call it once the text is final. */
export function withAnimation(reply: ChatReply): ChatReply {
  if (reply.mode !== 'immersion' || reply.kind !== 'answer') return reply;
  // An opening may come before his answer ("Greetings, mortal. Odysseus. He blinded...").
  const entry = getContent().entries.find(
    ({ id, poseidonDialogue }) => id in ENTRY_ANIMATIONS && reply.text.endsWith(poseidonDialogue),
  );
  const animation = entry && ENTRY_ANIMATIONS[entry.id];
  return animation ? { ...reply, animation } : reply;
}
