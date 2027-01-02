import { useEffect, useId, useRef, useState } from 'react';
import type { CSSProperties, KeyboardEvent } from 'react';
import type { Mood } from '@museum/shared';
import { VISIT_COPY } from '../content/guide';
import type { VoiceReturnPhase } from '../hooks/useMuseum';
import type { ChatMode } from '../types/museumOfTheSea';
import { charactersLeft, isCountShown } from '../utils/messageLimit';
import SendPlane from './icons/SendPlane';
import MessageLength from './MessageLength';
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
  /** Seconds until he answers again by himself, shown while `isLocked`. */
  lockoutSeconds?: number;
  /** True once he has accepted an apology. Another one won't end a lockout. */
  isApologySpent?: boolean;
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
  /** Called when the visitor chooses the other conversation mode. */
  onRequestModeChange: (mode: ChatMode) => void;
}

const MIN_TEXTAREA_HEIGHT = 36;
const MAX_TEXTAREA_HEIGHT = 180;

interface ModeOption {
  value: ChatMode;
  label: string;
  description: string;
}

const MODE_OPTIONS: readonly ModeOption[] = [
  {
    value: 'learning',
    label: 'Learning',
    description: 'Factual answers with citations',
  },
  {
    value: 'immersion',
    label: 'Immersion',
    description: 'Poseidon speaks in character',
  },
];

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
 * Floating message composer with mode picker, auto-expanding textarea,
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
  lockoutSeconds = 0,
  isApologySpent = false,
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
  const [isOpened, setIsOpened] = useState(false);
  const composerRef = useRef<HTMLDivElement | null>(null);
  const [isModeMenuOpen, setIsModeMenuOpen] = useState(false);
  const modeMenuRef = useRef<HTMLDivElement | null>(null);
  const modeTriggerRef = useRef<HTMLButtonElement | null>(null);
  const modeOptionRefs = useRef<Partial<Record<ChatMode, HTMLButtonElement | null>>>({});

  const waitingHintId = useId();
  const lengthId = useId();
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
  const activeOption = MODE_OPTIONS.find((option) => option.value === mode)!;
  const hasText = inputText.trim().length > 0;
  const isTooLong = charactersLeft(inputText) < 0;
  const descriptionIds = [isVoicePlaying && waitingHintId, isCountShown(inputText) && lengthId]
    .filter(Boolean)
    .join(' ');
  const isExpanded = isOpened || inputText.length > 0;
  const dockUnavailable = isWrathBlackout || voicePhase !== 'idle';
  const dockSubmerged = isWrathBlackout || voicePhase === 'consecrating';
  const isVoiceBlocked = isThinking || dockUnavailable;
  const canSend = hasText && !isTooLong && !isVoiceBlocked && !isSpeaking && !isVoicePlaying;
  const wouldInterrupt = hasText && !isVoiceBlocked && isVoicePlaying;
  const waitingLine = VISIT_COPY.waiting[Math.max(0, speeches - 1) % VISIT_COPY.waiting.length];
  // Once the dock sinks, an apology can't be typed, so the ways out are not shown.
  const showWaysOut = isLocked && !dockUnavailable;
  const sealCopy = isLocked
    ? showWaysOut
      ? VISIT_COPY.lockedSeal
      : 'The abyss has swallowed your voice'
    : voicePhase === 'consecrating'
      ? 'The abyss receives your offering'
      : voicePhase === 'surfacing'
        ? 'The abyss returns your voice'
        : '';

  const placeholder = dockUnavailable
    ? voicePhase === 'surfacing'
      ? 'The abyss returns your voice...'
      : 'The abyss has swallowed your voice...'
    : isLocked
      ? isApologySpent
        ? 'Speak if you need help...'
        : 'Offer an apology, or speak if you need help...'
      : isVoicePlaying
        ? waitingLine
        : isLearning
          ? 'Ask about Greek myth or marine science...'
          : 'Speak to Poseidon...';

  useEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = 'auto';
    const nextHeight = Math.min(
      Math.max(el.scrollHeight, MIN_TEXTAREA_HEIGHT),
      MAX_TEXTAREA_HEIGHT,
    );
    el.style.height = `${nextHeight}px`;
  }, [inputText, isExpanded, placeholder]);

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

  useEffect(() => {
    if (!isOpened) return;
    function handleOutsideClick(event: MouseEvent) {
      const isInside = event
        .composedPath()
        .some((node) => node === composerRef.current || node instanceof HTMLDialogElement);
      if (!isInside) setIsOpened(false);
    }
    document.addEventListener('click', handleOutsideClick);
    return () => document.removeEventListener('click', handleOutsideClick);
  }, [isOpened]);

  if (isVoiceBlocked && isModeMenuOpen) setIsModeMenuOpen(false);

  useEffect(() => {
    if (!isModeMenuOpen) return;
    modeOptionRefs.current[mode]?.focus();
  }, [isModeMenuOpen, mode]);

  useEffect(() => {
    if (!isModeMenuOpen) return;
    function handleOutsidePress(event: Event) {
      const { target } = event;
      if (!(target instanceof Node)) return;
      if (modeMenuRef.current?.contains(target) || modeTriggerRef.current?.contains(target)) return;
      setIsModeMenuOpen(false);
    }
    document.addEventListener('mousedown', handleOutsidePress);
    document.addEventListener('pointerdown', handleOutsidePress);
    return () => {
      document.removeEventListener('mousedown', handleOutsidePress);
      document.removeEventListener('pointerdown', handleOutsidePress);
    };
  }, [isModeMenuOpen]);

  function handleSendMessage() {
    if (wouldInterrupt) setHasInterrupted(true);
    if (!canSend) return;

    onSend(inputText.trim());
    setInputText('');
    setIsOpened(false);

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

  function closeModeMenu() {
    setIsModeMenuOpen(false);
    modeTriggerRef.current?.focus();
  }

  function toggleModeMenu() {
    if (isVoiceBlocked) return;
    if (isModeMenuOpen) closeModeMenu();
    else setIsModeMenuOpen(true);
  }

  function selectMode(nextMode: ChatMode) {
    closeModeMenu();
    if (nextMode !== mode) onRequestModeChange(nextMode);
  }

  function handleModeMenuKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    if (event.key === 'Escape') {
      event.preventDefault();
      closeModeMenu();
      return;
    }

    if (event.key === 'Tab') {
      closeModeMenu();
      return;
    }

    const focusedIndex = MODE_OPTIONS.findIndex(
      (option) => modeOptionRefs.current[option.value] === document.activeElement,
    );
    const last = MODE_OPTIONS.length - 1;
    let nextIndex: number;
    switch (event.key) {
      case 'ArrowDown':
        nextIndex = focusedIndex < 0 ? 0 : (focusedIndex + 1) % MODE_OPTIONS.length;
        break;
      case 'ArrowUp':
        nextIndex =
          focusedIndex < 0 ? last : (focusedIndex - 1 + MODE_OPTIONS.length) % MODE_OPTIONS.length;
        break;
      case 'Home':
        nextIndex = 0;
        break;
      case 'End':
        nextIndex = last;
        break;
      default:
        return;
    }
    event.preventDefault();
    modeOptionRefs.current[MODE_OPTIONS[nextIndex]!.value]?.focus();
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

        {showWaysOut && (
          <div className="lockout-guide">
            <p role="status">
              {isApologySpent ? VISIT_COPY.lockedHowToEndApologySpent : VISIT_COPY.lockedHowToEnd}
            </p>
            {/* On its own, so screen readers don't read out every second. */}
            <p role="timer">
              Or wait {lockoutSeconds} {lockoutSeconds === 1 ? 'second' : 'seconds'}.
            </p>
          </div>
        )}

        <div className="dock-composer" ref={composerRef}>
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

          <div
            ref={modeMenuRef}
            className="dock-mode-layer"
            hidden={!isModeMenuOpen}
            onKeyDown={handleModeMenuKeyDown}
          >
            <div className="dock-mode-scrim" onClick={closeModeMenu} />
            <div
              className={`dock-mode-menu mode-${mode}`}
              role="menu"
              aria-label="Conversation mode"
            >
              {MODE_OPTIONS.map((option) => {
                const isSelected = option.value === mode;
                return (
                  <button
                    key={option.value}
                    type="button"
                    role="menuitemradio"
                    aria-checked={isSelected}
                    tabIndex={-1}
                    className="dock-mode-option"
                    ref={(element) => {
                      modeOptionRefs.current[option.value] = element;
                    }}
                    onClick={() => selectMode(option.value)}
                  >
                    <span className="dock-mode-option-text">
                      <span className="dock-mode-option-title">{option.label}</span>
                      <span className="dock-mode-option-description">{option.description}</span>
                    </span>
                    {isSelected && (
                      <svg
                        className="dock-mode-option-check"
                        viewBox="0 0 24 24"
                        width="20"
                        height="20"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth={2}
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        aria-hidden="true"
                      >
                        <path d="M20 6 9 17l-5-5" />
                      </svg>
                    )}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="command-dock-card" data-expanded={isExpanded} ref={dockCardRef}>
            <div className="dock-slot-center">
              <textarea
                ref={textareaRef}
                rows={1}
                className="dock-textarea"
                value={inputText}
                onChange={(e) => setInputText(e.target.value)}
                onClick={() => setIsOpened(true)}
                onKeyDown={handleTextareaKeyDown}
                placeholder={placeholder}
                readOnly={isThinking}
                disabled={dockUnavailable}
                aria-label="Message Poseidon"
                aria-invalid={isTooLong || undefined}
                aria-describedby={descriptionIds || undefined}
              />
              {isVoicePlaying && (
                <span id={waitingHintId} hidden>
                  {VISIT_COPY.waitingHint}
                </span>
              )}
            </div>
            <MessageLength text={inputText} id={lengthId} />

            <button
              type="button"
              ref={modeTriggerRef}
              className="dock-mode-btn"
              disabled={isVoiceBlocked}
              aria-haspopup="menu"
              aria-expanded={isModeMenuOpen}
              aria-label={`Conversation mode: ${activeOption.label}`}
              onClick={toggleModeMenu}
              onFocus={() => setIsOpened(true)}
            >
              <span>{activeOption.label}</span>
              <svg
                className="dock-mode-btn-chevron"
                viewBox="0 0 24 24"
                width="18"
                height="18"
                fill="none"
                stroke="currentColor"
                strokeWidth={2}
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <path d="m6 9 6 6 6-6" />
              </svg>
            </button>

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
  );
}
