/**
 * @module ChatFeed
 *
 * The centred chat column that lists every message in the conversation.
 */

import { useCallback, useEffect, useRef } from 'react';
import type { FamilyTreeFocus } from '@museum/shared';
import { GUIDE_NAME } from '../content/guide';
import type { OfferingItem } from '../content/tributes';
import type { Regeneration } from '../hooks/useMuseum';
import type { ChatMessage } from '../types/museumOfTheSea';
import { reducedMotion } from '../utils/reducedMotion';
import MessageBubble from './MessageBubble';
import { ConsecrationShelf, OfferingShelf } from './PoseidonRitual';
import ThinkingIndicator from './ThinkingIndicator';
import './ChatFeed.css';

/** Closer to the end than this (in px) counts as being at the end. */
const NEAR_END = 4;

/** The page scrolls the feed, so this is the scrolling element around it. */
const scrollerOf = (feed: HTMLElement | null) => feed?.closest('.visit__scroll') ?? null;

interface ChatFeedProps {
  /** The messages to display, in order. */
  messages: ChatMessage[];
  /** Passed down to each message so the Copy button can copy its text. Resolves to whether it worked. */
  onCopy?: (text: string) => Promise<boolean>;
  /** Passed down to each message so the Edit action can save a new text. */
  onEdit?: (messageId: string, newText: string) => void;
  /** Passed down to each message so the Delete action can remove it. */
  onDelete?: (messageId: string) => void;
  /** Passed down to each message so the Learning Mode reply can switch back to Immersion. */
  onSwitchToImmersion?: () => void;
  /** Passed down to each message so a reply about his family can open the family tree. */
  onOpenFamilyTree?: (focus: FamilyTreeFocus) => void;
  /** The latest reply, when the visitor can ask for a better one. */
  regeneration?: Regeneration | null;
  /** Called when the visitor says the latest reply is not what they asked. */
  onRegenerate?: () => void;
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
  /** True while a reply is still appearing word by word, or Poseidon is saying it. */
  isSpeaking?: boolean;
  /** The reply Poseidon speaks, if it has a recording. Null while his voice is off. */
  speakingId?: string | null;
  /** Called with a message id once the whole reply is showing. */
  onSpoken?: (messageId: string) => void;
  /** Called when his voice starts and stops, but never for a care reply. Must be stable. */
  onVoiceChange?: (isPlaying: boolean) => void;
  /** The reply whose song is playing. */
  openSongId?: string | null;
  /** Called with a message id when the visitor plays or stops its song. */
  onToggleSong?: (messageId: string) => void;
}

export default function ChatFeed({
  messages,
  onCopy,
  onEdit,
  onDelete,
  onSwitchToImmersion,
  onOpenFamilyTree,
  regeneration = null,
  onRegenerate,
  isLocked = false,
  isWrathBlackout = false,
  wrathMode = false,
  offerings = [],
  onSelectOffering,
  consecratingOffering = null,
  isThinking = false,
  isSpeaking = false,
  speakingId = null,
  onSpoken,
  onVoiceChange,
  openSongId = null,
  onToggleSong,
}: ChatFeedProps) {
  const feedRef = useRef<HTMLElement>(null);

  // False once the visitor scrolls up, so a reply that is still appearing does not pull them back.
  const isFollowing = useRef(true);

  useEffect(() => {
    const scroller = scrollerOf(feedRef.current);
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
    const scroller = scrollerOf(feedRef.current);
    if (!scroller || !isFollowing.current) return;
    const end = scroller.scrollHeight - scroller.clientHeight;
    // Only ever down, so a new word never pulls the page back up.
    if (scroller.scrollTop < end) scroller.scrollTop = end;
  }, []);

  // Keep the newest message in view.
  useEffect(() => {
    isFollowing.current = true;
    const scroller = scrollerOf(feedRef.current);
    scroller?.scrollTo?.({
      top: scroller.scrollHeight,
      behavior: reducedMotion() ? 'auto' : 'smooth',
    });
  }, [messages.length, isLocked, consecratingOffering, isThinking]);

  return (
    <main className="chat-feed-wrapper" ref={feedRef}>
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
            onOpenFamilyTree={onOpenFamilyTree}
            onGrow={keepInView}
            onSpoken={onSpoken}
            onVoiceChange={onVoiceChange}
            isVoiceOn={message.id === speakingId}
            isSongOpen={message.id === openSongId}
            onToggleSong={onToggleSong}
            onRegenerate={
              regeneration?.messageId === message.id && regeneration.canAsk
                ? onRegenerate
                : undefined
            }
            hasNoBetterReply={regeneration?.messageId === message.id && regeneration.hasFailed}
            isBusy={isThinking || isSpeaking}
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
    </main>
  );
}
