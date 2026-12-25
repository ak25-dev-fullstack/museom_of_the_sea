/**
 * @module pages/ChatPage
 *
 * The conversation with the guide. Chat state comes from `useMuseumChat`,
 * which sends questions to `/api/chat`. Switching mode asks for confirmation
 * first (ModeSwitchModal) unless the visitor chose "Don't ask again".
 */
import { useState } from 'react';
import ChatFeed from '../components/ChatFeed';
import CommandDock from '../components/CommandDock';
import ModeSwitchModal, { MODE_SWITCH_SKIP_KEY } from '../components/ModeSwitchModal';
import Nav from '../components/Header';
import { PoseidonMoodBackdrop } from '../components/PoseidonMoodBackdrop';
import { WrathBlackout } from '../components/PoseidonRitual';
import StarterChips from '../components/StarterChips';
import ThinkingIndicator from '../components/ThinkingIndicator';
import { useMuseumChat } from '../hooks/useMuseum';
import type { ChatMode } from '../types/museumOfTheSea';
import './ChatPage.css';

/**True when the visitor ticked "Don't ask again". Storage errors count as "not skipped".  */
function shouldSkipModeSwitchWarning(): boolean {
  try {
    return window.localStorage.getItem(MODE_SWITCH_SKIP_KEY) === 'true';
  } catch {
    return false;
  }
}

const STARTER_PROMPTS = [
  'Who are you, Poseidon?',
  'How deep is the Mariana Trench?',
  'Tell me about the Odyssey',
  'Why do ocean tides happen?',
];

export function ChatPage() {
  const {
    mode,
    messages,
    isThinking,
    mood,
    isLocked,
    offerings,
    wrathMode,
    isWrathBlackout,
    voicePhase,
    consecratingOffering,
    sendMessage,
    selectOffering,
    editMessage,
    deleteMessage,
    switchMode,
    resetChat,
  } = useMuseumChat();
  const [pendingMode, setPendingMode] = useState<ChatMode | null>(null);

  //CommandDock's mode toggle calls this. Ask for confirmation first, unless the
  // visitor has ticked "Don't ask again" earlier.
  function handleRequestModeChange(newMode: ChatMode) {
    if (shouldSkipModeSwitchWarning()) {
      switchMode(newMode);
      return;
    }
    setPendingMode(newMode);
  }

  function handleConfirmModeSwitch() {
    if (pendingMode) {
      switchMode(pendingMode);
    }
    setPendingMode(null);
  }

  function handleCopy(text: string) {
    navigator.clipboard?.writeText(text).catch((error: unknown) => {
      console.error('Copy failed:', error);
    });
  }

  const dockSubmerged = isLocked || voicePhase === 'consecrating';

  return (
    <div
      className="ocean-bg visit poseidon-page"
      data-mode={mode}
      data-mood={mood}
      data-locked={isLocked ? 'true' : 'false'}
      data-wrath={wrathMode ? 'true' : 'false'}
      data-voice-ripped={dockSubmerged ? 'true' : 'false'}
      data-voice-phase={voicePhase}
      data-wrath-blackout={isWrathBlackout ? 'true' : 'false'}
    >
      <div className="ocean-glow" aria-hidden="true" />
      <PoseidonMoodBackdrop
        mood={mood}
        isLocked={isLocked}
        isWrathMode={wrathMode}
        isWrathBlackout={isWrathBlackout}
      />
      <Nav onNewAudience={resetChat} />
      <div className="visit__scroll">
        <ChatFeed
          messages={messages}
          onCopy={handleCopy}
          onEdit={editMessage}
          onDelete={deleteMessage}
          onSwitchToImmersion={() => handleRequestModeChange('immersion')}
          isLocked={isLocked}
          isWrathBlackout={isWrathBlackout}
          wrathMode={wrathMode}
          offerings={offerings}
          onSelectOffering={selectOffering}
          consecratingOffering={consecratingOffering}
        />
        {isThinking && (
          <div className="visit__thinking">
            <ThinkingIndicator />
          </div>
        )}
      </div>
      <footer className="visit-dock">
        {!isLocked && !isWrathBlackout && voicePhase === 'idle' && (
          <StarterChips
            prompts={STARTER_PROMPTS}
            onSelectPrompt={sendMessage}
            disabled={isThinking}
          />
        )}
        <CommandDock
          mode={mode}
          isThinking={isThinking}
          isLocked={isLocked}
          mood={mood}
          voicePhase={voicePhase}
          isWrathMode={wrathMode}
          isWrathBlackout={isWrathBlackout}
          onSend={sendMessage}
          onRequestModeChange={handleRequestModeChange}
        />
      </footer>
      {isWrathBlackout && <WrathBlackout />}
      <ModeSwitchModal
        isOpen={pendingMode !== null}
        targetMode={pendingMode ?? 'learning'}
        onConfirm={handleConfirmModeSwitch}
        onCancel={() => setPendingMode(null)}
      />
    </div>
  );
}
