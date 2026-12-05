/**
 * @module ChatFeed
 *
 * The centred chat column that lists every message in the conversation.
 */

import { useEffect, useRef, type ReactNode } from 'react';
import { GUIDE_NAME } from '../content/guide';
import type { ChatMessage } from '../types/poseiden';
import MessageBubble from './MessageBubble';

/** Whether the visitor has asked the OS to reduce motion. */
const reducedMotion = () =>
  window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;

interface ChatFeedProps {
  /** The messages to display, in order. */
  messages: ChatMessage[];
  /** Passed down to each message so the Copy button can copy a reply. */
  onCopy?: (text: string) => void;
  /** Shown after the messages, outside the live log: choices, the thinking indicator, errors. */
  children?: ReactNode;
}

/**
 * Renders the conversation with Poseidon as an accessible chat log.
 *
 * @param props - The component props.
 * @param props.messages - The messages to render, in order.
 * @param props.onCopy - Optional callback passed through to each message's Copy button.
 * @param props.children - Anything to show under the messages (choices, the thinking indicator).
 * @returns The chat feed.
 */

export default function ChatFeed({ messages, onCopy, children }: ChatFeedProps) {
  const endRef = useRef<HTMLDivElement>(null);

  // Keep the newest message in view.
  useEffect(() => {
    endRef.current?.scrollIntoView?.({
      behavior: reducedMotion() ? 'auto' : 'smooth',
      block: 'end',
    });
  }, [messages.length, children]);

  return (
    <main className="chat-feed-wrapper">
      <div
        className="chat-feed"
        role="log"
        aria-live="polite"
        aria-label={`Conversation with ${GUIDE_NAME}`}
      >
        {messages.map((message) => (
          <MessageBubble key={message.id} message={message} onCopy={onCopy} />
        ))}
      </div>
      {children}
      <div ref={endRef} />
    </main>
  );
}
