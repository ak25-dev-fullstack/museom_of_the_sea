import type { FamilyTreeFocus } from '@museum/shared';
import { FAMILY_PICTURE, RELATIVES } from '../content/familyTree';
import type { ChatMode } from '../types/museumOfTheSea';
import Trident from './icons/Trident';
import './FamilyTreeInvite.css';

/** Props for {@link FamilyTreeInvite}. */
export interface FamilyTreeInviteProps {
  /** Who the tree will open on. */
  focus: FamilyTreeFocus;
  /** The mode of the reply. In Immersion Mode Poseidon says "my family". */
  mode?: ChatMode;
  /** Called when the visitor wants to see the tree. */
  onOpen: (focus: FamilyTreeFocus) => void;
}

/**
 * The way into Poseidon's family tree, under a reply about his family: a picture
 * of him for the whole tree, or a small button for one relative.
 */
export default function FamilyTreeInvite({ focus, mode, onOpen }: FamilyTreeInviteProps) {
  if (focus !== 'everyone') {
    return (
      <button type="button" className="family-invite-link" onClick={() => onOpen(focus)}>
        <Trident size={14} />
        <span>See {RELATIVES[focus].name} in the family tree</span>
      </button>
    );
  }

  return (
    <button type="button" className="family-invite-picture" onClick={() => onOpen(focus)}>
      <img src={FAMILY_PICTURE} alt="" />
      <span>{mode === 'learning' ? 'See Poseidon’s family tree' : 'See my family'}</span>
    </button>
  );
}
