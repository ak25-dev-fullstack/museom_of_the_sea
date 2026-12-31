import { useEffect, useId, useRef } from 'react';
import type { MouseEvent } from 'react';
import ResetArrow from './icons/ResetArrow';
import './ModeSwitchModal.css';

/** Props for {@link NewAudienceModal}. */
export interface NewAudienceModalProps {
  /** Whether the confirmation is showing. */
  isOpen: boolean;
  /** Called when the visitor chooses to start a new conversation. */
  onConfirm: () => void;
  /** Called when the visitor cancels, including with Escape or a backdrop click. */
  onCancel: () => void;
}

/**
 * Confirmation shown before New Audience clears the conversation.
 *
 * Uses the native `<dialog>` element, like ModeSwitchModal. Cancel comes first, so it has the focus
 * when the dialog opens and a stray Enter clears nothing.
 */
export default function NewAudienceModal({ isOpen, onConfirm, onCancel }: NewAudienceModalProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const descId = useId();

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    if (isOpen && !dialog.open) {
      dialog.showModal();
    } else if (!isOpen && dialog.open) {
      dialog.close();
    }
  }, [isOpen]);

  function handleConfirm() {
    dialogRef.current?.close();
    onConfirm();
  }

  function handleBackdropClick(event: MouseEvent<HTMLDialogElement>) {
    if (event.target === dialogRef.current) onCancel();
  }

  return (
    <dialog
      ref={dialogRef}
      className="mode-modal"
      aria-labelledby={titleId}
      aria-describedby={descId}
      onClose={onCancel}
      onClick={handleBackdropClick}
    >
      <div className="mode-modal-body">
        <div className="mode-modal-badge mode-modal-badge-cyan" aria-hidden="true">
          <ResetArrow size={22} />
        </div>

        <h2 id={titleId} className="mode-modal-title">
          Start a new conversation?
        </h2>

        <p id={descId} className="mode-modal-desc">
          This clears the conversation and anything you have typed. You can&apos;t get it back.
        </p>

        <div className="mode-modal-actions">
          <button type="button" className="mode-modal-btn mode-modal-cancel-btn" onClick={onCancel}>
            Cancel
          </button>
          <button
            type="button"
            className="mode-modal-btn mode-modal-confirm-cyan"
            onClick={handleConfirm}
          >
            Start new conversation
          </button>
        </div>
      </div>
    </dialog>
  );
}
