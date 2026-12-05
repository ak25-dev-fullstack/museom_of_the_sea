/**
 * @module components/VoiceCaption
 *
 * Captions for a recorded voice line, revealed word by word as the words are
 * spoken. The timing follows the audio element's own clock (`currentTime`), so
 * the captions stay in step even if playback starts late, stalls or is muted.
 * The line fades away shortly after the recording ends.
 */
import { useEffect, useMemo, useState } from 'react';
import { captionAt, timeWords, type CaptionCue } from '../audio/captions';
import './VoiceCaption.css';

/** How long the last line stays up after the recording ends (ms). */
const HIDE_AFTER_MS = 1500;

export interface VoiceCaptionProps {
  /** The playing recording, or `null` before there is one. */
  audio: HTMLAudioElement | null;
  /** Its timed phrases. */
  cues: readonly CaptionCue[];
}

/**
 * Shows the caption line being spoken, one word at a time.
 *
 * @param props - The component props.
 * @returns The caption, or nothing when no word is due.
 */
export function VoiceCaption({ audio, cues }: VoiceCaptionProps) {
  const lines = useMemo(() => timeWords(cues), [cues]);
  const [time, setTime] = useState(0);
  const [finished, setFinished] = useState(false);

  useEffect(() => {
    if (!audio) return;
    let frame = 0;
    const update = () => setTime(audio.currentTime);
    // Follow the clock every frame while playing; `timeupdate` alone is too coarse.
    const loop = () => {
      update();
      frame = requestAnimationFrame(loop);
    };
    const onPlay = () => {
      cancelAnimationFrame(frame);
      setFinished(false);
      frame = requestAnimationFrame(loop);
    };
    const onPause = () => {
      cancelAnimationFrame(frame);
      update();
    };
    const onEnded = () => {
      onPause();
      setFinished(true);
    };
    audio.addEventListener('play', onPlay);
    audio.addEventListener('pause', onPause);
    audio.addEventListener('ended', onEnded);
    audio.addEventListener('timeupdate', update);
    if (!audio.paused) frame = requestAnimationFrame(loop);
    return () => {
      cancelAnimationFrame(frame);
      audio.removeEventListener('play', onPlay);
      audio.removeEventListener('pause', onPause);
      audio.removeEventListener('ended', onEnded);
      audio.removeEventListener('timeupdate', update);
    };
  }, [audio]);

  const [hidden, setHidden] = useState(false);
  useEffect(() => {
    if (!finished) return;
    const timer = setTimeout(() => setHidden(true), HIDE_AFTER_MS);
    return () => {
      clearTimeout(timer);
      setHidden(false);
    };
  }, [finished]);

  const state = captionAt(lines, time);
  const words = state ? lines[state.line] : undefined;
  if (!state || !words || hidden) return null;

  return (
    <p className="voice-caption">
      {/* Screen readers get the whole line at once, not word by word. */}
      <span className="voice-caption__sr">{words.map((w) => w.text).join(' ')}</span>
      <span aria-hidden="true" key={state.line}>
        {words.map((word, i) => (
          <span
            key={i}
            className={i < state.shown ? 'voice-caption__word' : 'voice-caption__word is-unspoken'}
          >
            {word.text}{' '}
          </span>
        ))}
      </span>
    </p>
  );
}
