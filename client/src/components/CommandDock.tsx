import { useEffect, useRef, useState } from 'react';
import type { KeyboardEvent } from 'react';
import type { ChatMode } from '../types/museumOfTheSea';
import Book from './icons/Book';
import Trident from './icons/Trident';
import SendPlane from './icons/SendPlane';
import './CommandDock.css';

interface CommandDockProps {
  mode: ChatMode;
  isThinking: boolean;
  onSend: (text: string) => void;
  onRequestModeChange: (mode: ChatMode) => void;
}

const MIN_TEXTAREA_HEIGHT = 36;
const MAX_TEXTAREA_HEIGHT = 180;

export default function CommandDock({
  mode,
  isThinking,
  onSend,
  onRequestModeChange,
}: CommandDockProps) {
  const [inputText, setInputText] = useState<string>('');
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);

  const isLearning = mode === 'learning';
  const hasText = inputText.trim().length > 0;
  const canSend = hasText && !isThinking;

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

  function handleSendMessage() {
    const trimmed = inputText.trim();
    if (!trimmed || isThinking) return;

    onSend(trimmed);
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

  function handleModeClick() {
    if (isThinking) return;
    const nextMode: ChatMode = isLearning ? 'immersion' : 'learning';
    onRequestModeChange(nextMode);
  }

  return (
    <footer className="floating-dock-outer">
      <div className="floating-dock-wrapper">
        <div className="command-dock-card">
          <div className="command-dock-slots">
            {/* Left Slot: Mode Switch Button */}
            <div className="dock-slot-left">
              <button
                type="button"
                className={`dock-mode-btn mode-${mode}`}
                disabled={isThinking}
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
                className="dock-textarea"
                value={inputText}
                onChange={(e) => setInputText(e.target.value)}
                onKeyDown={handleTextareaKeyDown}
                placeholder={
                  isLearning ? 'Ask about Greek myth or marine science...' : 'Speak to Poseidon...'
                }
                readOnly={isThinking}
                aria-label="Message Poseidon"
              />
            </div>

            {/* Right Slot: Optical Centred Send Button */}
            <div className="dock-slot-right">
              <button
                type="button"
                className={`dock-send-btn${canSend ? ' dock-send-btn-active' : ''}`}
                disabled={!canSend}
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
    </footer>
  );
}
