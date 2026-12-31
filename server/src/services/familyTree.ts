/**
 * @module services/familyTree
 *
 * Decides when a reply comes with Poseidon's family tree, and who the tree opens on.
 *
 * - A question about his family ("Tell me about your family", "Who are your
 *   brothers?") gets the whole tree.
 * - A question about one relative ("Who is Athena?", "Who is your father?") gets
 *   the tree opened on that relative.
 * - Everything else gets none. Care replies, insults and a locked Poseidon never do.
 *
 * The tree itself is in the client: `client/src/components/FamilyTree.tsx`.
 */
import type { ChatReply, FamilyTreeFocus, ReplyKind } from '@museum/shared';
import { namesEntry, namesPoseidon, refersToPoseidon } from './chatService.js';
import { wholeMessage } from './help.js';
import { FAMILY_TREE_PHRASES } from './selfReplies.js';

/** The museum entries about someone in the tree. */
export const RELATIVE_ENTRIES: Readonly<Record<string, FamilyTreeFocus>> = {
  god_kronos: 'kronos',
  god_rhea: 'rhea',
  god_hestia: 'hestia',
  god_demeter: 'demeter',
  god_hera: 'hera',
  god_hades: 'hades',
  god_zeus: 'zeus',
  god_amphitrite: 'amphitrite',
  god_triton: 'triton',
  god_athena: 'athena',
  god_ares: 'ares',
  god_apollo: 'apollo',
  god_artemis: 'artemis',
  creature_medusa: 'medusa',
  creature_pegasus: 'pegasus',
  creature_polyphemus: 'polyphemus',
};

/** Relatives in the tree with no museum entry of their own, found by name. */
const RELATIVES_WITHOUT_ENTRY: readonly FamilyTreeFocus[] = ['theseus', 'thoosa', 'aethra'];

/** Words for several relatives at once. "Father" and "wife" have their own entry instead. */
const FAMILY_WORDS: ReadonlySet<string> = new Set([
  'family', 'relatives', 'ancestors', 'lineage', 'genealogy', 'parents', 'siblings', 'brothers',
  'sisters', 'children', 'kids', 'sons', 'daughters',
]); // prettier-ignore

/** "My family" is the visitor's own. */
const VISITORS_OWN: ReadonlySet<string> = new Set(['my', 'our']);

/** The kinds of reply the tree may come with. */
const KINDS_WITH_TREE: ReadonlySet<ReplyKind> = new Set(['answer', 'ai', 'notFound']);

/** Whether the question is about Poseidon's family as a whole. */
export function asksAboutHisFamily(text: string): boolean {
  if (FAMILY_TREE_PHRASES.includes(wholeMessage(text))) return true;
  if (!refersToPoseidon(text) && !namesPoseidon(text)) return false;
  const words = text.toLowerCase().split(/[^a-z]+/);
  return words.some((word, i) => FAMILY_WORDS.has(word) && !VISITORS_OWN.has(words[i - 1] ?? ''));
}

/**
 * Who the family tree should open on, or null when the reply gets no tree.
 *
 * @param text - What the visitor typed.
 * @param kind - The kind of reply they got.
 * @param entryId - The museum entry the reply came from, or null.
 * @example familyTreeFor('Who is Athena?', 'answer', 'god_athena') // 'athena'
 * @example familyTreeFor('Who are your brothers?', 'answer', 'god_zeus') // 'everyone'
 */
export function familyTreeFor(
  text: string,
  kind: ReplyKind,
  entryId: string | null,
): FamilyTreeFocus | null {
  if (!KINDS_WITH_TREE.has(kind)) return null;
  const relative = entryId ? (RELATIVE_ENTRIES[entryId] ?? null) : null;
  if (entryId && relative && namesEntry(text, entryId)) return relative;
  const words = text.toLowerCase().split(/[^a-z]+/);
  const named = RELATIVES_WITHOUT_ENTRY.find((name) => words.includes(name));
  if (named) return named;
  return asksAboutHisFamily(text) ? 'everyone' : relative;
}

/** The reply with the family tree, or unchanged when it gets none. See `familyTreeFor`. */
export function withFamilyTree(reply: ChatReply, text: string, entryId: string | null): ChatReply {
  const familyTree = familyTreeFor(text, reply.kind, entryId);
  return familyTree ? { ...reply, familyTree } : reply;
}
