/**
 * @module components/CreaturePopup
 *
 * The picture that pops up in Learning Mode when Poseidon talks about a creature. It sits beside the
 * chat on a wide screen and above the message box on a small one, so it never covers his words. The
 * visitor can keep reading and typing, close it, or click the picture to see it large.
 */
import { useRef } from 'react';
import type { CreaturePicture } from '../content/creaturePictures';
import './CreaturePopup.css';

export interface CreaturePopupProps {
  picture: CreaturePicture;
  /** Called when the visitor closes the picture, or when its file cannot be loaded. */
  onClose: () => void;
}

export function CreaturePopup({ picture, onClose }: CreaturePopupProps) {
  const { src, name, alt, caption, credit } = picture;
  const viewerRef = useRef<HTMLDialogElement>(null);

  return (
    <aside className="creature-popup" aria-label={`Picture: ${name}`}>
      <button
        type="button"
        className="creature-popup__picture"
        onClick={() => viewerRef.current?.showModal()}
      >
        {/* Without its picture the card is no use, so a file that fails to load closes it. */}
        <img src={src} alt={alt} onError={onClose} />
        <span className="visually-hidden">See it larger</span>
      </button>

      <div className="creature-popup__words">
        <p className="creature-popup__name">{name}</p>
        <p className="creature-popup__caption">{caption}</p>
        {credit && (
          <a className="creature-popup__credit" href={credit.href} target="_blank" rel="noreferrer">
            {credit.text}
          </a>
        )}
      </div>

      <button
        type="button"
        className="creature-popup__close"
        aria-label="Close picture"
        onClick={onClose}
      >
        ×
      </button>

      {/* A native dialog: Escape closes it, and the focus goes back to the picture. */}
      <dialog
        ref={viewerRef}
        className="creature-viewer"
        aria-label={name}
        onClick={() => viewerRef.current?.close()}
      >
        <img src={src} alt={alt} />
        <button type="button" className="creature-viewer__close">
          Back to Poseidon
        </button>
      </dialog>
    </aside>
  );
}
