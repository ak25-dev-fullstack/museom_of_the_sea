import { useEffect, useId, useRef, useState } from 'react';
import type { MouseEvent, SyntheticEvent } from 'react';
import type { ChatMode } from '../types/museumOfTheSea';
import Book from './icons/Book';
import Trident from './icons/Trident';
import './ModeSwitchModal.css';

/** localStorage key that remembers the visitor ticked "Don't ask again". */
export const MODE_SWITCH_SKIP_KEY = 'museum_skip_mode_switch_warning';

/** Saves the "Don't ask again" choice, ignoring storage errors. */
function saveSkipModeSwitchWarning(): void {
  try {
    window.localStorage.setItem(MODE_SWITCH_SKIP_KEY, 'true');
  } catch {
    // Storage can be blocked (private browsing or kiosk browsers); carry on without saving.
  }
}

/** Props for {@link ModeSwitchModal}. */
export interface ModeSwitchModalProps {
  /** Whether the confirmation is showing. */
  isOpen: boolean;
  /** The mode the visitor is about to switch into. */
  targetMode: ChatMode;
  /** Called when the visitor confirms the switch. */
  onConfirm: () => void;
  /** Called when the visitor cancels, including with Escape or a backdrop click. */
  onCancel: () => void;
}

/**
 * Confirmation shown before switching between Learning Mode and Immersion Mode.
 *
 * Uses the native `<dialog>` element with `showModal()`, like the delete
 * confirmation in MessageBubble. The browser keeps keyboard focus inside the
 * dialog, closes it on Escape (which counts as Cancel), and returns focus to
 * the mode toggle button afterwards.
 */
export default function ModeSwitchModal({
  isOpen,
  targetMode,
  onConfirm,
  onCancel,
}: ModeSwitchModalProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [dontAskAgain, setDontAskAgain] = useState(false);
  const titleId = useId();
  const descId = useId();

  // Open and close the native dialog to match the isOpen prop.
  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) {
      return;
    }

    if (isOpen && !dialog.open) {
      setDontAskAgain(false);
      dialog.showModal();
    } else if (!isOpen && dialog.open) {
      dialog.close();
    }
  }, [isOpen]);

  const isSwitchingToImmersion = targetMode === 'immersion';

  function handleConfirm() {
    if (dontAskAgain) {
      saveSkipModeSwitchWarning();
    }
    onConfirm();
  }

  // Escape fires the dialog's cancel event. Stop the browser closing it directly
  // and let the parent set isOpen to false, so React state stays in sync.
  function handleCancel(event: SyntheticEvent<HTMLDialogElement>) {
    event.preventDefault();
    onCancel();
  }

  // A click on the backdrop lands on the <dialog> element itself.
  function handleBackdropClick(event: MouseEvent<HTMLDialogElement>) {
    if (event.target === dialogRef.current) {
      onCancel();
    }
  }

  return (
    <dialog
      ref={dialogRef}
      className="mode-modal"
      aria-labelledby={titleId}
      aria-describedby={descId}
      onCancel={handleCancel}
      onClick={handleBackdropClick}
    >
      <div className="mode-modal-body">
        <div
          className={`mode-modal-badge ${
            isSwitchingToImmersion ? 'mode-modal-badge-gold' : 'mode-modal-badge-cyan'
          }`}
          aria-hidden="true"
        >
          {isSwitchingToImmersion ? <Trident size={22} /> : <Book size={22} />}
        </div>

        <h2 id={titleId} className="mode-modal-title">
          {isSwitchingToImmersion ? 'Switch to Immersion Mode?' : 'Switch to Learning Mode?'}
        </h2>

        <p id={descId} className="mode-modal-desc">
          {isSwitchingToImmersion
            ? 'Poseidon will speak fully in character, and source citations will stay hidden.'
            : 'Poseidon will give calm, factual museum answers, with source citations you can open.'}
        </p>

        <label className="mode-modal-checkbox-row">
          <input
            type="checkbox"
            className="mode-modal-checkbox"
            checked={dontAskAgain}
            onChange={(event) => setDontAskAgain(event.target.checked)}
          />
          <span>Don&apos;t ask again</span>
        </label>

        <div className="mode-modal-actions">
          <button type="button" className="mode-modal-btn mode-modal-cancel-btn" onClick={onCancel}>
            Cancel
          </button>
          <button
            type="button"
            className={`mode-modal-btn ${
              isSwitchingToImmersion ? 'mode-modal-confirm-gold' : 'mode-modal-confirm-cyan'
            }`}
            onClick={handleConfirm}
          >
            {isSwitchingToImmersion ? 'Enter Immersion Mode' : 'Enter Learning Mode'}
          </button>
        </div>
      </div>
    </dialog>
  );
}
