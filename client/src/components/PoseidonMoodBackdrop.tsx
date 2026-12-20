/**
 * @module PoseidonMoodBackdrop
 *
 * Decorative colour wash behind the chat feed that follows Poseidon's mood.
 * The wash is hidden from assistive technology, so a live region speaks the
 * mood change instead.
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
}

export function PoseidonMoodBackdrop({ mood }: PoseidonMoodBackdropProps) {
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
      <div className="poseidon-mood-backdrop" data-mood={mood} aria-hidden="true">
        <div className="poseidon-mood-wash poseidon-mood-wash-calm" />
        <div className="poseidon-mood-wash poseidon-mood-wash-agitated" />
        <div className="poseidon-mood-wash poseidon-mood-wash-furious" />
      </div>

      <span className="visually-hidden" role="status" aria-live="polite" aria-atomic="true">
        {announcement}
      </span>
    </>
  );
}
