/**
 * @module components/SpokenText
 *
 * Shows a new reply word by word, as if Poseidon were speaking. A click shows the rest at once.
 * Screen readers get the whole reply straight away from a hidden copy, so it is read once and
 * not word by word.
 */
import { useEffect, useState } from 'react';
import { reducedMotion } from '../utils/reducedMotion';

/** The usual pace. Long replies go faster, so that none takes longer than `MAX_TOTAL_MS`. */
const MS_PER_WORD = 120;
const MAX_TOTAL_MS = 6000;
const TICK_MS = 40;

interface SpokenTextProps {
  /** The whole reply. */
  text: string;
  /** Called each time more words appear, so the feed can keep them in view. */
  onGrow?: () => void;
  /** Called once the whole reply is showing. */
  onDone?: () => void;
}

export default function SpokenText({ text, onGrow, onDone }: SpokenTextProps) {
  // Each word keeps the space after it, so joining them gives back the same text.
  const words = text.match(/\s*\S+\s*/g) ?? [];
  const total = words.length;
  const [shown, setShown] = useState(() => (reducedMotion() ? total : 1));
  const isDone = shown >= total;

  useEffect(() => {
    if (isDone) return undefined;
    const msPerWord = Math.min(MS_PER_WORD, MAX_TOTAL_MS / total);
    const start = performance.now();
    // Counts from the clock, so a slow or background tab catches up instead of falling behind.
    const timer = window.setInterval(() => {
      const spoken = 1 + Math.floor((performance.now() - start) / msPerWord);
      setShown((current) => Math.max(current, Math.min(spoken, total)));
    }, TICK_MS);
    return () => window.clearInterval(timer);
  }, [isDone, total]);

  useEffect(() => {
    onGrow?.();
  }, [shown, onGrow]);

  useEffect(() => {
    if (isDone) onDone?.();
  }, [isDone, onDone]);

  // Both copies stay after the last word: swapping them would make screen readers read it again.
  return (
    <p className="poseidon-node-text" onClick={() => setShown(total)}>
      <span className="visually-hidden spoken-text-full">{text}</span>
      <span aria-hidden="true">{words.slice(0, shown).join('')}</span>
    </p>
  );
}
