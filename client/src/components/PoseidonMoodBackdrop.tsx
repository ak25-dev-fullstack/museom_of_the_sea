/**
 * @module PoseidonMoodBackdrop
 *
 * Layered amber and crimson atmosphere behind the chat feed that follows
 * Poseidon's mood and lockout. The layers are hidden from assistive
 * technology, so a live region speaks the mood change instead.
 */
import { useEffect, useRef, useState } from 'react';
import type { Mood } from '@museum/shared';
import './PoseidonMoodBackdrop.css';

const MOOD_ANNOUNCEMENTS: Record<Mood, string> = {
  calm: "Poseidon's mood calms.",
  agitated: 'Poseidon grows agitated.',
  furious: 'Poseidon grows furious.',
};

export interface PoseidonMoodBackdropProps {
  /** Poseidon's mood for this session, from the latest reply. */
  mood: Mood;
  /** True while the lockout is active, deepening the crimson glow. */
  isLocked?: boolean;
  /** True on the third and later lockouts, when wrath is at its fullest. */
  isWrathMode?: boolean;
  /** True during the five second wrath blackout. */
  isWrathBlackout?: boolean;
  /** True after a care reply: shows the calm wash, but announces nothing, as his mood is the same. */
  isCare?: boolean;
}

export function PoseidonMoodBackdrop({
  mood,
  isLocked = false,
  isWrathMode = false,
  isWrathBlackout = false,
  isCare = false,
}: PoseidonMoodBackdropProps) {
  const previousMood = useRef<Mood>(mood);
  const [announcement, setAnnouncement] = useState('');

  useEffect(() => {
    if (previousMood.current !== mood) {
      setAnnouncement(MOOD_ANNOUNCEMENTS[mood]);
      previousMood.current = mood;
    }
  }, [mood]);

  return (
    <>
      <div
        className="poseidon-mood-backdrop"
        data-mood={isCare ? 'calm' : mood}
        data-locked={isLocked ? 'true' : 'false'}
        data-wrath={isWrathMode ? 'true' : 'false'}
        data-wrath-blackout={isWrathBlackout ? 'true' : 'false'}
        aria-hidden="true"
      >
        <div className="atmosphere-warm" />
        <div className="atmosphere-wrath" />
      </div>

      <span className="visually-hidden" role="status" aria-live="polite" aria-atomic="true">
        {announcement}
      </span>
    </>
  );
}
