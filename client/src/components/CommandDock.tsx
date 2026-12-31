import type { CSSProperties, KeyboardEvent, MouseEvent } from 'react';
import { useEffect, useId, useRef, useState } from 'react';
import type { Mood } from '@museum/shared';
import { VISIT_COPY } from '../content/guide';
import type { VoiceReturnPhase } from '../hooks/useMuseum';
import type { ChatMode } from '../types/museumOfTheSea';
import { MAX_MESSAGE_LENGTH } from '../utils/messageLimit';
import Book from './icons/Book';
import Trident from './icons/Trident';
import SendPlane from './icons/SendPlane';
import './CommandDock.css';

/** Props for the floating message composer at the bottom of the chat page. */
interface CommandDockProps {
  /** Current conversation mode ('learning' or 'immersion'). */
  mode: ChatMode;
  /** True while waiting for Poseidon's reply from the server. */
  isThinking: boolean;
  /** True while his reply is still appearing. The visitor can type, but not send yet. */
  isSpeaking?: boolean;
  /** True while his voice is playing. Trying to send then gets a sharp answer. */
  isVoicePlaying?: boolean;
  /** True while `state.lockedUntil` is still in the future. */
  isLocked?: boolean;
  /** Poseidon's mood, used for the dock's boiling water layer. */
  mood?: Mood;
  /** The tide-turn phase while an offering is being consecrated. */
  voicePhase?: VoiceReturnPhase;
  /** True on the third and later lockouts, when the wrath is at its fullest. */
  isWrathMode?: boolean;
  /** True during the five second wrath blackout. */
  isWrathBlackout?: boolean;
  /** Called with the trimmed text when the visitor submits a message. */
  onSend: (text: string) => void;
  /** Told whether there is an unsent message. Pass a stable function, such as a state setter. */
  onDraftChange?: (hasDraft: boolean) => void;
  /** Called when the visitor clicks the mode toggle button. */
  onRequestModeChange: (mode: ChatMode) => void;
}

const MIN_TEXTAREA_HEIGHT = 36;
const MAX_TEXTAREA_HEIGHT = 180;

interface DockBubbleSpec {
  id: string;
  left: number;
  size: number;
  dur: number;
  delay: number;
  drift: number;
  travel: number;
  tier: 'simmer' | 'violent';
}

const DOCK_BUBBLES: readonly DockBubbleSpec[] = Array.from({ length: 24 }, (_, i) => ({
  id: `dock-bubble-${i}`,
  left: Number((2 + ((i * 19 + 5) % 94)).toFixed(1)),
  size: 7 + ((i * 5) % 12),
  dur: Number((1.75 + (i % 5) * 0.28).toFixed(2)),
  delay: Number((-((i * 0.31) % 2.1)).toFixed(2)),
  drift: (i % 2 === 0 ? 1 : -1) * (5 + (i % 4) * 3),
  travel: -(74 + (i % 4) * 6),
  tier: i % 2 === 0 ? 'simmer' : 'violent',
}));

/**
 * Floating message composer with mode toggle, auto-expanding textarea,
 * boiling water layer and lockout seal. Stays usable during a lockout so
 * visitors can apologise or reach care replies; only sinks and goes inert
 * during the wrath blackout or offering tide turn.
 */
export default function CommandDock({
  mode,
  isThinking,
  isSpeaking = false,
  isVoicePlaying = false,
  isLocked = false,
  mood = 'calm',
  voicePhase = 'idle',
  isWrathMode = false,
  isWrathBlackout = false,
  onSend,
  onDraftChange,
  onRequestModeChange,
}: CommandDockProps) {
  const [inputText, setInputText] = useState<string>('');
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const dockCardRef = useRef<HTMLDivElement | null>(null);

  const waitingHintId = useId();
  /** Counts the times he has started to speak, so the waiting lines take turns. */
  const [speeches, setSpeeches] = useState(0);
  const [wasPlaying, setWasPlaying] = useState(false);
  /** True once the visitor has tried to send while he speaks. */
  const [hasInterrupted, setHasInterrupted] = useState(false);
  if (isVoicePlaying !== wasPlaying) {
    setWasPlaying(isVoicePlaying);
    setHasInterrupted(false);
    if (isVoicePlaying) setSpeeches(speeches + 1);
  }

  const isLearning = mode === 'learning';
  const hasText = inputText.trim().length > 0;
  const dockUnavailable = isWrathBlackout || voicePhase !== 'idle';
  const dockSubmerged = isWrathBlackout || voicePhase === 'consecrating';
  const isVoiceBlocked = isThinking || dockUnavailable;
  const canSend = hasText && !isVoiceBlocked && !isSpeaking && !isVoicePlaying;
  const wouldInterrupt = hasText && !isVoiceBlocked && isVoicePlaying;
  const waitingLine = VISIT_COPY.waiting[Math.max(0, speeches - 1) % VISIT_COPY.waiting.length];
  const sealCopy = isLocked
    ? 'The abyss has swallowed your voice'
    : voicePhase === 'consecrating'
      ? 'The abyss receives your offering'
      : voicePhase === 'surfacing'
        ? 'The abyss returns your voice'
        : '';

  useEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = 'auto';
    const nextHeight = Math.min(
      Math.max(el.scrollHeight, MIN_TEXTAREA_HEIGHT),
      MAX_TEXTAREA_HEIGHT,
    );
    el.style.height = `${nextHeight}px`;
  }, [inputText]);

  useEffect(() => {
    const card = dockCardRef.current;
    if (!card) return;
    if (dockUnavailable) {
      card.setAttribute('inert', '');
      card.setAttribute('aria-hidden', 'true');
    } else {
      card.removeAttribute('inert');
      card.removeAttribute('aria-hidden');
    }
  }, [dockUnavailable]);

  useEffect(() => {
    if (!isVoiceBlocked) textareaRef.current?.focus();
  }, [isVoiceBlocked]);

  useEffect(() => {
    onDraftChange?.(hasText);
  }, [hasText, onDraftChange]);

  function handleSendMessage() {
    if (wouldInterrupt) setHasInterrupted(true);
    if (!canSend) return;

    onSend(inputText.trim());
    setInputText('');

    if (textareaRef.current) {
      textareaRef.current.style.height = `${MIN_TEXTAREA_HEIGHT}px`;
      textareaRef.current.focus();
    }
  }

  function handleTextareaKeyDown(e: KeyboardEvent<HTMLTextAreaElement>) {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSendMessage();
    }
  }

  function handleModeClick(event: MouseEvent<HTMLButtonElement>) {
    if (isVoiceBlocked) return;
    event.currentTarget.focus();
    const nextMode: ChatMode = isLearning ? 'immersion' : 'learning';
    onRequestModeChange(nextMode);
  }

  return (
    <div
      className="floating-dock-outer"
      data-locked={isLocked ? 'true' : 'false'}
      data-mode={mode}
      data-mood={mood}
      data-wrath={isWrathMode ? 'true' : 'false'}
      data-voice-ripped={dockSubmerged ? 'true' : 'false'}
      data-voice-phase={voicePhase}
      data-wrath-blackout={isWrathBlackout ? 'true' : 'false'}
    >
      <div className="floating-dock-wrapper">
        <div className="dock-boil-layer" aria-hidden="true">
          <div className="dock-boil-underglow" />
          {DOCK_BUBBLES.map((bubble) => (
            <span
              key={bubble.id}
              className={`dock-bubble dock-bubble-${bubble.tier}`}
              style={
                {
                  '--bubble-left': `${bubble.left}%`,
                  '--bubble-size': `${bubble.size}px`,
                  '--bubble-dur': `${bubble.dur}s`,
                  '--bubble-delay': `${bubble.delay}s`,
                  '--bubble-drift': `${bubble.drift}px`,
                  '--bubble-travel': `${bubble.travel}px`,
                } as CSSProperties
              }
            />
          ))}
        </div>

        {/* There as soon as he speaks, because screen readers only announce changes to a status they know. */}
        {isVoicePlaying && (
          <span className="visually-hidden" role="status">
            {hasInterrupted && `${VISIT_COPY.interrupted} ${VISIT_COPY.waitingHint}`}
          </span>
        )}
        {hasInterrupted && (
          <p className="voice-swallow-seal voice-interrupted" aria-hidden="true">
            {VISIT_COPY.interrupted}
          </p>
        )}

        {sealCopy && !hasInterrupted && (
          <p className="voice-swallow-seal" role="status" aria-live="polite" aria-atomic="true">
            {sealCopy}
          </p>
        )}

        <div className="command-dock-card" ref={dockCardRef}>
          <div className="command-dock-slots">
            {/* Left Slot: Mode Switch Button */}
            <div className="dock-slot-left">
              <button
                type="button"
                className={`dock-mode-btn mode-${mode}`}
                disabled={isVoiceBlocked}
                onClick={handleModeClick}
                title={
                  isLearning
                    ? 'Learning Mode active. Click to switch to Immersion Mode'
                    : 'Immersion Mode active. Click to switch to Learning Mode'
                }
                aria-label={
                  isLearning
                    ? 'Learning Mode active. Switch to Immersion Mode'
                    : 'Immersion Mode active. Switch to Learning Mode'
                }
              >
                {isLearning ? <Book size={16} /> : <Trident size={16} />}
              </button>
            </div>

            {/* Centre Slot: Auto-Expanding Textarea */}
            <div className="dock-slot-center">
              <textarea
                ref={textareaRef}
                rows={1}
                maxLength={MAX_MESSAGE_LENGTH}
                className="dock-textarea"
                value={inputText}
                onChange={(e) => setInputText(e.target.value)}
                onKeyDown={handleTextareaKeyDown}
                placeholder={
                  dockUnavailable
                    ? voicePhase === 'surfacing'
                      ? 'The abyss returns your voice...'
                      : 'The abyss has swallowed your voice...'
                    : isLocked
                      ? 'Offer an apology, or speak if you need help...'
                      : isVoicePlaying
                        ? waitingLine
                        : isLearning
                          ? 'Ask about Greek myth or marine science...'
                          : 'Speak to Poseidon...'
                }
                readOnly={isThinking}
                disabled={dockUnavailable}
                aria-label="Message Poseidon"
                aria-describedby={isVoicePlaying ? waitingHintId : undefined}
              />
              {isVoicePlaying && (
                <span id={waitingHintId} hidden>
                  {VISIT_COPY.waitingHint}
                </span>
              )}
            </div>

            {/* Right Slot: Optical Centred Send Button */}
            <div className="dock-slot-right">
              <button
                type="button"
                className={`dock-send-btn${canSend ? ' dock-send-btn-active' : ''}`}
                disabled={!canSend && !wouldInterrupt}
                aria-disabled={wouldInterrupt || undefined}
                aria-describedby={wouldInterrupt ? waitingHintId : undefined}
                onClick={handleSendMessage}
                title="Send message"
                aria-label="Send message"
              >
                <SendPlane className="dock-send-icon" />
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
