/**
 * @module components/SpokenText
 *
 * Shows a new reply word by word, as if Poseidon were speaking. With a recording, the words
 * appear as he says them. A click shows the rest at once.
 * Screen readers get the whole reply straight away from a hidden copy, so it is read once and
 * not word by word.
 */
import { useEffect, useState } from 'react';
import type { ReplyVoice } from '@museum/shared';
import { useSpokenWords } from '../hooks/useSpokenWords';
import { reducedMotion } from '../utils/reducedMotion';

/** The usual pace. Long replies go faster, so that none takes longer than `MAX_TOTAL_MS`. */
const MS_PER_WORD = 120;
const MAX_TOTAL_MS = 6000;
const TICK_MS = 40;

interface SpokenTextProps {
  /** The whole reply. */
  text: string;
  /** The recording to play, or null for text only. */
  voice?: ReplyVoice | null;
  /** Called each time more words appear, so the feed can keep them in view. */
  onGrow?: () => void;
  /**
   * Called once the whole reply is showing. A voice is slower, so with one this is called when the
   * text alone would be done. `onVoiceChange` says when he has finished speaking.
   */
  onDone?: () => void;
  /** Called with true when he starts to speak, and with false when he stops. Must be stable. */
  onVoiceChange?: (isPlaying: boolean) => void;
}

export default function SpokenText({
  text,
  voice = null,
  onGrow,
  onDone,
  onVoiceChange,
}: SpokenTextProps) {
  // Each word keeps the space after it, so joining them gives back the same text.
  const words = text.match(/\s*\S+\s*/g) ?? [];
  const total = words.length;
  const [timed, setTimed] = useState(() => (reducedMotion() ? total : 1));
  // When he is stopped, the rest of the text shows at once. This is not done with `setTimed`,
  // because an update from the timer that is still waiting could undo it.
  const [lastVoice, setLastVoice] = useState(voice);
  const [wasStopped, setWasStopped] = useState(false);
  if (voice !== lastVoice) {
    setLastVoice(voice);
    if (!voice) setWasStopped(true);
  }
  const shown = wasStopped ? total : timed;
  const isDone = shown >= total;
  const { spoken, showAll } = useSpokenWords(voice, onVoiceChange);
  // Without a voice, or if it can't be played, the words keep their usual pace.
  const visible = spoken === null || reducedMotion() ? shown : Math.min(total, Math.max(1, spoken));

  useEffect(() => {
    if (isDone) return undefined;
    const msPerWord = Math.min(MS_PER_WORD, MAX_TOTAL_MS / total);
    const start = performance.now();
    // Counts from the clock, so a slow or background tab catches up instead of falling behind.
    const timer = window.setInterval(() => {
      const spoken = 1 + Math.floor((performance.now() - start) / msPerWord);
      setTimed((current) => Math.max(current, Math.min(spoken, total)));
    }, TICK_MS);
    return () => window.clearInterval(timer);
  }, [isDone, total]);

  useEffect(() => {
    onGrow?.();
  }, [visible, onGrow]);

  useEffect(() => {
    if (isDone) onDone?.();
  }, [isDone, onDone]);

  function handleClick() {
    setTimed(total);
    showAll();
  }

  // Both copies stay after the last word: swapping them would make screen readers read it again.
  return (
    <p className="poseidon-node-text" onClick={handleClick}>
      <span className="visually-hidden spoken-text-full">{text}</span>
      <span aria-hidden="true">{words.slice(0, visible).join('')}</span>
    </p>
  );
}
