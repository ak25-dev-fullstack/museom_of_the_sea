/**
 * @module App
 *
 * Root component. Shows the storm intro first, then the conversation with the
 * guide. The visit screen is a demo for now (see VisitPage).
 */
import { useState } from 'react';
import { IntroPage } from './pages/IntroPage';
import { VisitPage } from './pages/VisitPage';

type Screen = { name: 'intro' } | { name: 'visit' };

export default function App() {
  const [screen, setScreen] = useState<Screen>({ name: 'intro' });

  switch (screen.name) {
    case 'visit':
      return <VisitPage />;
    case 'intro':
      return <IntroPage onBegin={() => setScreen({ name: 'visit' })} />;
  }
}
