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

const DEMO_PROMPTS = [
  'Who are you, Poseidon?',
  'How deep is the Mariana Trench?',
  'Tell me about the Odyssey',
  'Why do ocean tides happen?',
];

export function ChatPage() {
  const [mode, setMode] = useState<ChatMode>('learning');

  function handleSend(text: string) {
    console.info(`[${mode}] Sent:`, text);
  }

  return (
    <div className="ocean-bg visit">
      <div className="ocean-glow" aria-hidden="true" />
      <Nav />
      <div className="visit__scroll">
        <ChatFeed messages={DEMO_MESSAGES} />
      </div>
      <footer className="visit-dock">
        <StarterChips prompts={DEMO_PROMPTS} />
        <CommandDock
          mode={mode}
          isThinking={false}
          onSend={handleSend}
          onRequestModeChange={setMode}
        />
      </footer>
    </div>
  );
}
