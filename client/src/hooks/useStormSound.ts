/**
 * @module hooks/useStormSound
 *
 * The storm heard during the visit. It follows Poseidon's anger, can be turned on and off, and is
 * silent while the page is in the background.
 */
import { useEffect, useState } from 'react';
import type { StormAudio } from '../audio/stormAudio';
import type { StormLevel } from '../audio/stormLevels';

/**
 * Keeps the storm at the right level.
 *
 * @param storm - The storm started on the intro, so it carries on without a break.
 * @param level - How angry the storm sounds, from `chooseStormLevel`.
 * @param startsOn - Whether the visitor left the sound on in the intro.
 * @param isHeld - Whether to hold the storm, while a song plays.
 * @returns Whether the sound is on, and a function that turns it on or off.
 */
export function useStormSound(
  storm: StormAudio,
  level: StormLevel,
  startsOn: boolean,
  isHeld = false,
) {
  const [soundOn, setSoundOn] = useState(startsOn);

  useEffect(() => storm.setLevel(level), [storm, level]);

  useEffect(() => {
    const update = () => storm.setPaused(document.hidden || isHeld);
    update();
    document.addEventListener('visibilitychange', update);
    return () => document.removeEventListener('visibilitychange', update);
  }, [storm, isHeld]);

  /** Must be called from a click, because browsers only allow sound after one. */
  function toggleSound() {
    if (!soundOn) storm.start();
    storm.setMuted(soundOn);
    setSoundOn(!soundOn);
  }

  return { soundOn, toggleSound };
}
