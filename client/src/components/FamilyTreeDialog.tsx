import { useEffect, useRef } from 'react';
import type { FamilyTreeFocus } from '@museum/shared';
import { FAMILY_TREE_COPY } from '../content/familyTree';
import type { ChatMode } from '../types/museumOfTheSea';
import FamilyTree from './FamilyTree';
import './FamilyTreeDialog.css';

/** Props for {@link FamilyTreeDialog}. */
export interface FamilyTreeDialogProps {
  /** Who the tree opens on, or null while it is closed. */
  focus: FamilyTreeFocus | null;
  /** The visitor's mode. */
  mode: ChatMode;
  /** Called when the visitor closes the tree, including with Escape. */
  onClose: () => void;
}

/**
 * Poseidon's family tree over the whole chat.
 *
 * Uses the native `<dialog>` element, like ModeSwitchModal, so the focus stays inside it and goes
 * back to the reply when it closes.
 */
export default function FamilyTreeDialog({ focus, mode, onClose }: FamilyTreeDialogProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    if (focus && !dialog.open) {
      dialog.showModal();
    } else if (!focus && dialog.open) {
      dialog.close();
    }
  }, [focus]);

  return (
    <dialog
      ref={dialogRef}
      className="family-tree-dialog"
      aria-label={FAMILY_TREE_COPY.label}
      onClose={onClose}
    >
      <button type="button" className="family-tree-dialog__close" onClick={onClose}>
        {FAMILY_TREE_COPY.close}
      </button>
      {focus && <FamilyTree key={focus} focus={focus} mode={mode} />}
    </dialog>
  );
}
