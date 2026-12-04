/**
 * @module App
 *
 */
import type { ChatMessage } from './types/poseiden';
import ChatFeed from './components/ChatFeed';
import Nav from './components/Header';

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


export default function App() {
  return (
    <div className="ocean-bg">
      <div className="ocean-glow" aria-hidden="true" />
      <Nav />
      <ChatFeed messages={DEMO_MESSAGES} />
    </div>
  );
}
