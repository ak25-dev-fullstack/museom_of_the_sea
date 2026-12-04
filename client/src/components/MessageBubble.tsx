/**
 * @module MessageBubble
 *
 * A single row in the chat feed: either a visitor's message or Poseidon's reply.
 */

import type { ChatMessage } from '../types/poseiden';
import Trident from './icons/Trident';

interface MessageBubbleProps {
  /** The chat message to display. */
  message: ChatMessage;
  /** Called with the reply text when the Copy button is clicked. Optional until clipboard copying is wired in. */
  onCopy?: (text: string) => void;
}

/**
 * Renders one chat message.
 *
 * Visitor messages appear as a right-aligned blue pill. Poseidon's replies
 * appear on the left with a gold trident badge and a Copy button.
 *
 * @param props - The component props.
 * @param props.message - The message to render.
 * @param props.onCopy - Optional callback fired when the Copy button is clicked.
 * @returns The message row.
 */

export default function MessageBubble({ message, onCopy }: MessageBubbleProps) {
  if (message.sender === 'user') {
    return (
      <div className="message-row message-row-user">
        <div className="user-bubble">
          <p className="message-text">{message.text}</p>
        </div>
      </div>
    );
  }

  return (
    <div className="message-row message-row-poseidon">
      <div className="poseidon-avatar">
        <Trident className="poseidon-avatar-icon" size={18} />
      </div>

      <div className="poseidon-body">
        <p className="message-text">{message.text}</p>

        <div className="poseidon-actions">
          <button
            type="button"
            className="copy-icon-btn"
            onClick={() => onCopy?.(message.text)}
            aria-label="Copy Poseidon's reply"
            title="Copy reply"
          >
            <svg
              width="16"
              height="16"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <rect x="9" y="9" width="13" height="13" rx="2" ry="2" />
              <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1" />
            </svg>
          </button>
        </div>
      </div>
    </div>
  );
}
