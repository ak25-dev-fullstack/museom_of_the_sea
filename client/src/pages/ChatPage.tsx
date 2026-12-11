/**
 * @module pages/ChatPage
 *
 * The conversation with the guide. A demo for now: the team's chat UI
 * (header, feed, bubbles, starter chips) with a fixed set of messages, until
 * the chat state is built.
 */
import { useState } from 'react';
import ChatFeed from '../components/ChatFeed';
import CommandDock from '../components/CommandDock';
import ModeSwitchModal, { MODE_SWITCH_SKIP_KEY } from '../components/ModeSwitchModal';
import Nav from '../components/Header';
import StarterChips from '../components/StarterChips';
import type { ChatMessage, ChatMode } from '../types/museumOfTheSea';
import './ChatPage.css';

const DEMO_MESSAGES: ChatMessage[] = [
  {
    id: 'demo-1',
    sender: 'poseidon',
    text: 'Speak, mortal. Ask of the deep ocean or the myths of Olympus.',
    timestamp: '1',
    modeAtCreation: 'immersion',
  },
  {
    id: 'demo-2',
    sender: 'user',
    text: 'How deep is the Mariana Trench?',
    timestamp: '2',
    modeAtCreation: 'immersion',
  },
  {
    id: 'demo-3',
    sender: 'poseidon',
    text: 'The Challenger Deep plunges nearly 11,000 metres beneath the waves, darker than any cavern on land.',
    timestamp: '3',
    modeAtCreation: 'immersion',
  },
];

/**True when the visitor ticked "Don't ask again". Storage errors count as "not skipped".  */
function shouldSkipModeSwitchWarning(): boolean {
  try {
    return window.localStorage.getItem(MODE_SWITCH_SKIP_KEY) === 'true';
  } catch {
    return false;
  }
}

const DEMO_PROMPTS = [
  'Who are you, Poseidon?',
  'How deep is the Mariana Trench?',
  'Tell me about the Odyssey',
  'Why do ocean tides happen?',
];

export function ChatPage() {
  const [mode, setMode] = useState<ChatMode>('learning');
  const [messages, setMessages] = useState<ChatMessage[]>(DEMO_MESSAGES);
  const [pendingMode, setPendingMode] = useState<ChatMode | null>(null);

  //CommandDock's mode toggle calls this. Ask for confirmation first, unless the
  // visitor has ticked "Don't ask again" earlier.
  function handleRequestModeChange(newMode: ChatMode) {
    if (shouldSkipModeSwitchWarning()) {
      setMode(newMode);
      return;
    }
    setPendingMode(newMode);
  }

  function handleConfirmModeSwitch() {
    if (pendingMode) {
      setMode(pendingMode);
    }
    setPendingMode(null);
  }

  function handleSend(text: string) {
    console.info(`[${mode}] Sent:`, text);
  }

  function handleCopy(text: string) {
    navigator.clipboard?.writeText(text).catch((error: unknown) => {
      console.error('Copy failed:', error);
    });
  }

  function handleEdit(messageId: string, newText: string) {
    const index = messages.findIndex((msg) => msg.id === messageId);
    if (index === -1) {
      return;
    }

    const updatedHistory = messages
      .slice(0, index + 1)
      .map((msg) =>
        msg.id === messageId ? { ...msg, text: newText, timestamp: Date.now() } : msg,
      );

    const newReply: ChatMessage = {
      id: `demo-reply-${Date.now()}`,
      sender: 'poseidon',
      text: `The tides shift with your revised words: "${newText}".`,
      timestamp: Date.now(),
      mode: 'immersion',
    };

    setMessages([...updatedHistory, newReply]);
  }

  function handleDelete(messageId: string) {
    const index = messages.findIndex((msg) => msg.id === messageId);
    if (index === -1) {
      return;
    }

    setMessages((prev) =>
      prev.filter(
        (msg, i) => msg.id !== messageId && !(i === index + 1 && msg.sender === 'poseidon'),
      ),
    );
  }

  return (
    <div className="ocean-bg visit">
      <div className="ocean-glow" aria-hidden="true" />
      <Nav />
      <div className="visit__scroll">
        <ChatFeed
          messages={messages}
          onCopy={handleCopy}
          onEdit={handleEdit}
          onDelete={handleDelete}
        />
      </div>
      <footer className="visit-dock">
        <StarterChips prompts={DEMO_PROMPTS} />
        <CommandDock
          mode={mode}
          isThinking={false}
          onSend={handleSend}
          onRequestModeChange={handleRequestModeChange}
        />
      </footer>
      <ModeSwitchModal
        isOpen={pendingMode !== null}
        targetMode={pendingMode ?? 'learning'}
        onConfirm={handleConfirmModeSwitch}
        onCancel={() => setPendingMode(null)}
      />
    </div>
  );
}
