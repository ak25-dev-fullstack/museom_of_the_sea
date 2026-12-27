/**
 * @module App
 *
 * Root component. Shows the storm intro first, then the conversation with the
 * guide. Both share one storm, so its sound carries on from one to the other.
 */
import { useEffect, useState } from 'react';
import { StormAudio } from './audio/stormAudio';
import { IntroPage } from './pages/IntroPage';
import { ChatPage } from './pages/ChatPage';

type Screen = { name: 'intro' } | { name: 'visit'; soundOn: boolean };

export default function App() {
  const [screen, setScreen] = useState<Screen>({ name: 'intro' });
  const [storm] = useState(() => new StormAudio());
  useEffect(() => () => storm.stop(), [storm]);

  switch (screen.name) {
    case 'visit':
      return <ChatPage storm={storm} startsWithSound={screen.soundOn} />;
    case 'intro':
      return (
        <IntroPage storm={storm} onBegin={(soundOn) => setScreen({ name: 'visit', soundOn })} />
      );
  }
}
