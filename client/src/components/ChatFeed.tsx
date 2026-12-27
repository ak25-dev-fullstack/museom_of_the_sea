/**
 * @module ChatFeed
 *
 * The centred chat column that lists every message in the conversation.
 */

import { useCallback, useEffect, useRef } from 'react';
import { GUIDE_NAME } from '../content/guide';
import type { OfferingItem } from '../content/tributes';
import type { ChatMessage } from '../types/museumOfTheSea';
import { reducedMotion } from '../utils/reducedMotion';
import MessageBubble from './MessageBubble';
import { ConsecrationShelf, OfferingShelf } from './PoseidonRitual';
import ThinkingIndicator from './ThinkingIndicator';
import './ChatFeed.css';

/** Closer to the end than this (in px) counts as reading the newest message. */
const NEAR_END = 60;

interface ChatFeedProps {
  /** The messages to display, in order. */
  messages: ChatMessage[];
  /** Passed down to each message so the Copy button can copy a reply. */
  onCopy?: (text: string) => void;
  /** Passed down to each message so the Edit action can save a new text. */
  onEdit?: (messageId: string, newText: string) => void;
  /** Passed down to each message so the Delete action can remove it. */
  onDelete?: (messageId: string) => void;
  /** Passed down to each message so the Learning Mode reply can switch back to Immersion. */
  onSwitchToImmersion?: () => void;
  /** True while Poseidon has swallowed the visitor's voice. */
  isLocked?: boolean;
  /** Lighting from the wrath blackout; hides the shelf while it plays. */
  isWrathBlackout?: boolean;
  /** True on the third and later lockouts. */
  wrathMode?: boolean;
  /** Genuine offerings and the cursed fourth chip for this lockout. */
  offerings?: OfferingItem[];
  /** Called when the visitor picks an offering from the shelf. */
  onSelectOffering?: (offering: OfferingItem) => void;
  /** The gift being consecrated in the tide turn, if any. */
  consecratingOffering?: OfferingItem | null;
  /** True while a reply is on its way, so the live region can announce it. */
  isThinking?: boolean;
}

export default function ChatFeed({
  messages,
  onCopy,
  onEdit,
  onDelete,
  onSwitchToImmersion,
  isLocked = false,
  isWrathBlackout = false,
  wrathMode = false,
  offerings = [],
  onSelectOffering,
  consecratingOffering = null,
  isThinking = false,
}: ChatFeedProps) {
  const endRef = useRef<HTMLDivElement>(null);

  // False once the visitor scrolls up, so a reply that is still appearing does not pull them back.
  const isFollowing = useRef(true);

  useEffect(() => {
    // The page scrolls the feed, so listen on the scrolling element around it.
    const scroller = endRef.current?.closest('.visit__scroll');
    if (!scroller) return undefined;
    let lastTop = scroller.scrollTop;
    const handleScroll = () => {
      const { scrollTop, scrollHeight, clientHeight } = scroller;
      if (scrollHeight - scrollTop - clientHeight < NEAR_END) isFollowing.current = true;
      else if (scrollTop < lastTop) isFollowing.current = false;
      lastTop = scrollTop;
    };
    scroller.addEventListener('scroll', handleScroll, { passive: true });
    return () => scroller.removeEventListener('scroll', handleScroll);
  }, []);

  const keepInView = useCallback(() => {
    if (isFollowing.current) endRef.current?.scrollIntoView?.({ behavior: 'auto', block: 'end' });
  }, []);

  // Keep the newest message in view.
  useEffect(() => {
    isFollowing.current = true;
    endRef.current?.scrollIntoView?.({
      behavior: reducedMotion() ? 'auto' : 'smooth',
      block: 'end',
    });
  }, [messages.length, isLocked, consecratingOffering, isThinking]);

  return (
    <main className="chat-feed-wrapper">
      <div
        className="chat-feed"
        role="log"
        aria-live="polite"
        aria-label={`Conversation with ${GUIDE_NAME}`}
      >
        {messages.map((message) => (
          <MessageBubble
            key={message.id}
            message={message}
            onCopy={onCopy}
            onEdit={onEdit}
            onDelete={onDelete}
            onSwitchToImmersion={onSwitchToImmersion}
            onGrow={keepInView}
          />
        ))}

        {isLocked && !isWrathBlackout && offerings.length > 0 && (
          <OfferingShelf
            offerings={offerings}
            wrathMode={wrathMode}
            onSelectOffering={onSelectOffering ?? (() => undefined)}
          />
        )}

        {consecratingOffering && !isWrathBlackout && (
          <ConsecrationShelf offering={consecratingOffering} />
        )}

        {isThinking && <ThinkingIndicator />}
      </div>
      <div ref={endRef} />
    </main>
  );
}
