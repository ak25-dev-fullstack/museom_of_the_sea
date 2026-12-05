/**
 * @module App
 *
 * Root component. Shows the storm intro first, then the room choice, then the chosen
 * room: the visit (the conversation with the guide) for the changing sea, or the empty
 * room page for a room still being prepared. "Continue your visit" goes straight back
 * to the saved changing sea visit. The visit's state lives here, in {@link useVisit},
 * so the buttons can start the request straight from the click.
 */
import { useState } from 'react';
import type { RoomId } from './content/rooms';
import { IntroPage } from './pages/IntroPage';
import { PreparingRoomPage } from './pages/PreparingRoomPage';
import { RoomsPage } from './pages/RoomsPage';
import { VisitPage } from './pages/VisitPage';
import { loadVisitId } from './state/savedVisit';
import { useVisit } from './state/useVisit';

/** The screen being shown. */
type Screen =
  { name: 'intro' } | { name: 'rooms' } | { name: 'visit' } | { name: 'preparing'; room: RoomId };

export default function App() {
  const visit = useVisit();
  const [screen, setScreen] = useState<Screen>({ name: 'intro' });
  const [soundOn, setSoundOn] = useState(false);
  // Read once: a visit saved before this page loaded can be continued.
  const [savedId] = useState(loadVisitId);

  const startVisit = (start: () => Promise<void>) => {
    setScreen({ name: 'visit' });
    void start();
  };

  const chooseRoom = (room: RoomId) => {
    if (room === 'changing-sea') startVisit(visit.begin);
    else setScreen({ name: 'preparing', room });
  };

  switch (screen.name) {
    case 'visit':
      return <VisitPage visit={visit} soundOn={soundOn} />;
    case 'rooms':
      return <RoomsPage onChoose={chooseRoom} />;
    case 'preparing':
      return <PreparingRoomPage room={screen.room} onBack={() => setScreen({ name: 'rooms' })} />;
    case 'intro':
      return (
        <IntroPage
          onBegin={(withSound) => {
            setSoundOn(withSound);
            setScreen({ name: 'rooms' });
          }}
          onContinue={
            savedId
              ? (withSound) => {
                  setSoundOn(withSound);
                  startVisit(() => visit.resume(savedId));
                }
              : undefined
          }
        />
      );
  }
}
