/**
 * @module MessageBubble
 *
 * A single row in the chat feed: either a visitor's message or Poseidon's reply.
 */

import { GUIDE_NAME } from '../content/guide';
import type { ChatMessage } from '../types/poseiden';
import FactCard from './FactCard';
import Trident from './icons/Trident';

/** Labels for the guide's kind of speech, so myth and history are never confused. */
const KIND_LABELS = { myth: 'Myth', history: 'Historical record' } as const;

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
 * appear on the left with a gold trident badge and a Copy button, a Myth or
 * Historical record badge, any "AI, unverified" label, a list of matching
 * events, and a card for each fact the reply is based on.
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
        {(message.factKind || message.label) && (
          <div className="message-badges">
            {message.factKind && (
              <span className={`kind-badge kind-badge-${message.factKind}`}>
                {KIND_LABELS[message.factKind]}
              </span>
            )}
            {message.label && <span className="kind-badge kind-badge-ai">{message.label}</span>}
          </div>
        )}

        <p className="message-text">{message.text}</p>

        {message.list && message.list.items.length > 0 && (
          <ol className="event-list">
            {message.list.items.map((item) => (
              <li key={item.eventId}>
                {item.event} <span className="event-list-year">({item.year})</span>
              </li>
            ))}
            {message.list.total > message.list.items.length && (
              <li className="event-list-more">
                and {message.list.total - message.list.items.length} more
              </li>
            )}
          </ol>
        )}

        {message.facts?.map((fact) => (
          <FactCard key={fact.eventId} fact={fact} />
        ))}

        <div className="poseidon-actions">
          <button
            type="button"
            className="copy-icon-btn"
            onClick={() => onCopy?.(message.text)}
            aria-label={`Copy ${GUIDE_NAME}'s reply`}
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
