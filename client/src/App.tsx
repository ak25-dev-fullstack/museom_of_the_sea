/**
 * @module App
 *
 * Root component. Shows the storm intro first, then the visit (the conversation
 * with the guide). The visit's state lives here, in {@link useVisit}, so the
 * intro's buttons can start the request straight from the click.
 */
import { useState } from 'react';
import { IntroPage } from './pages/IntroPage';
import { VisitPage } from './pages/VisitPage';
import { loadVisitId } from './state/savedVisit';
import { useVisit } from './state/useVisit';

export default function App() {
  const visit = useVisit();
  const [screen, setScreen] = useState<'intro' | 'visit'>('intro');
  const [soundOn, setSoundOn] = useState(false);
  // Read once: a visit saved before this page loaded can be continued.
  const [savedId] = useState(loadVisitId);

  const enter = (withSound: boolean, start: () => Promise<void>) => {
    setSoundOn(withSound);
    setScreen('visit');
    void start();
  };

  if (screen === 'visit') return <VisitPage visit={visit} soundOn={soundOn} />;

  return (
    <IntroPage
      onBegin={(withSound) => enter(withSound, visit.begin)}
      onContinue={
        savedId ? (withSound) => enter(withSound, () => visit.resume(savedId)) : undefined
      }
    />
  );
}
