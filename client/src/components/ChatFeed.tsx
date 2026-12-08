/**
 * @module ChatFeed
 *
 * The centred chat column that lists every message in the conversation.
 */

import { useEffect, useRef } from 'react';
import { GUIDE_NAME } from '../content/guide';
import type { ChatMessage } from '../types/museumOfTheSea';
import MessageBubble from './MessageBubble';
import './ChatFeed.css';

/** Whether the visitor has asked the OS to reduce motion. */
const reducedMotion = () =>
  window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;

interface ChatFeedProps {
  /** The messages to display, in order. */
  messages: ChatMessage[];
  /** Passed down to each message so the Copy button can copy a reply. */
  onCopy?: (text: string) => void;
}

export default function ChatFeed({ messages, onCopy }: ChatFeedProps) {
  const endRef = useRef<HTMLDivElement>(null);

  // Keep the newest message in view.
  useEffect(() => {
    endRef.current?.scrollIntoView?.({
      behavior: reducedMotion() ? 'auto' : 'smooth',
      block: 'end',
    });
  }, [messages.length]);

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
      <div ref={endRef} />
    </main>
  );
}
