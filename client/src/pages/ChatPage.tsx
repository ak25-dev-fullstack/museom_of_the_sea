/**
 * @module pages/ChatPage
 *
 * The conversation with the guide. A demo for now: the team's chat UI
 * (header, feed, bubbles, starter chips) with a fixed set of messages, until
 * the chat state is built. The starter chips are real: on load the page asks
 * the server for a fresh audience and shows its suggestions.
 */
import { useEffect, useState } from 'react';
import { resetConversation } from '../api/client';
import ChatFeed from '../components/ChatFeed';
import CommandDock from '../components/CommandDock';
import Nav from '../components/Header';
import StarterChips from '../components/StarterChips';
import type { ChatMessage, ChatMode } from '../types/poseiden';
import './ChatPage.css';

const DEMO_MESSAGES: ChatMessage[] = [
  {
    id: 'demo-1',
    sender: 'poseidon',
    text: 'Speak, mortal. Ask of the deep ocean or the myths of Olympus.',
    timestamp: 1,
    mode: 'immersion',
  },
  {
    id: 'demo-2',
    sender: 'user',
    text: 'How deep is the Mariana Trench?',
    timestamp: 2,
    mode: 'immersion',
  },
  {
    id: 'demo-3',
    sender: 'poseidon',
    text: 'The Challenger Deep plunges nearly 11,000 metres beneath the waves, darker than any cavern on land.',
    timestamp: 3,
    mode: 'immersion',
  },
];

export function ChatPage() {
  const [mode, setMode] = useState<ChatMode>('learning');
  const [suggestions, setSuggestions] = useState<string[]>([]);

  // The server's suggestions for a fresh audience. If it can't be reached, no chips are shown.
  useEffect(() => {
    const controller = new AbortController();
    resetConversation({}, controller.signal)
      .then((response) => setSuggestions(response.suggestions))
      .catch(() => setSuggestions([]));
    return () => controller.abort();
  }, []);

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
        <StarterChips prompts={suggestions} onSelectPrompt={handleSend} />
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
