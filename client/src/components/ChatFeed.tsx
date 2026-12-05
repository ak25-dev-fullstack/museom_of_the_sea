/**
 * @module ChatFeed
 *
 * The centred chat column that lists every message in the conversation.
 */

import type { ChatMessage } from '../types/poseiden';
import MessageBubble from './MessageBubble';

interface ChatFeedProps {
  /** The messages to display, in order. */
  messages: ChatMessage[];
  /** Passed down to each message so the Copy button can copy a reply. */
  onCopy?: (text: string) => void;
}

/**
 * Renders the conversation with Poseidon as an accessible chat log.
 *
 * @param props - The component props.
 * @param props.messages - The messages to render, in order.
 * @param props.onCopy - Optional callback passed through to each message's Copy button.
 * @returns The chat feed.
 */

export default function ChatFeed({ messages, onCopy }: ChatFeedProps) {
  return (
    <main className="chat-feed-wrapper">
      <div
        className="chat-feed"
        role="log"
        aria-live="polite"
        aria-label="Conversation with Poseidon"
      >
        {messages.map((message) => (
          <MessageBubble key={message.id} message={message} onCopy={onCopy} />
        ))}
      </div>
    </main>
  );
}
