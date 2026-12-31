/**
 * @module hooks/useSpokenWords
 *
 * Plays the recording of a reply and counts the words he has said so far, so that the text can
 * keep in step. It follows the recording's own clock, so a slow start or a pause delays both.
 */
import { useCallback, useEffect, useState } from 'react';
import type { ReplyVoice } from '@museum/shared';
import { timeWords } from '../audio/captions';
import { getReplyPlayer } from '../audio/replyPlayer';

/** How long the recording may stand still before he counts as broken off. */
const MAX_STALL_MS = 10_000;

interface Progress {
  voice: ReplyVoice;
  /** Words said so far. Null when the recording could not be played. */
  count: number | null;
}

/**
 * Plays a recording from the start. Changing it to null, or removing the component, stops it.
 *
 * @param voice - The recording, or null for silence.
 * @param onVoiceChange - Called with true when he starts, and with false when he finishes, is
 *   stopped or breaks off. Must stay the same function, or the recording starts again.
 * @returns The number of words said so far, or null when there is no voice to follow, and a
 *   function that counts every word as said while he carries on speaking.
 */
export function useSpokenWords(
  voice: ReplyVoice | null,
  onVoiceChange?: (isPlaying: boolean) => void,
) {
  const [progress, setProgress] = useState<Progress | null>(null);

  useEffect(() => {
    if (!voice) return undefined;
    const audio = getReplyPlayer();
    const words = timeWords(voice.cues).flat();
    let frame = 0;
    let isStopped = false;
    let lastTime = -1;
    let lastMoved = performance.now();

    // Never goes down, so words that are showing stay.
    const report = (count: number) =>
      setProgress((now) => (now && (now.count ?? 0) >= count ? now : { voice, count }));
    const follow = () => {
      report(words.filter((word) => word.at <= audio.currentTime).length);
      // Not every browser reports a lost connection, or a pause by the phone, as an error.
      if (audio.currentTime !== lastTime) {
        lastTime = audio.currentTime;
        lastMoved = performance.now();
      } else if (!document.hidden && performance.now() - lastMoved > MAX_STALL_MS) {
        handleFailure();
        return;
      }
      frame = requestAnimationFrame(follow);
    };
    const stop = () => {
      isStopped = true;
      cancelAnimationFrame(frame);
      audio.removeEventListener('ended', handleEnd);
      audio.removeEventListener('error', handleFailure);
      document.removeEventListener('visibilitychange', handleVisibility);
      audio.pause();
      onVoiceChange?.(false);
    };
    const handleFailure = () => {
      stop();
      setProgress({ voice, count: null });
    };
    const play = () =>
      audio.play().catch((error: unknown) => {
        // Pausing right after starting is not a failure.
        if (isStopped || (error instanceof DOMException && error.name === 'AbortError')) return;
        handleFailure();
      });
    const handleEnd = () => {
      cancelAnimationFrame(frame);
      report(words.length);
      onVoiceChange?.(false);
    };
    // Waits while the page is in the background, like the storm.
    const handleVisibility = () => {
      if (document.hidden) audio.pause();
      else if (!audio.ended) {
        lastMoved = performance.now();
        void play();
      }
    };

    audio.addEventListener('ended', handleEnd);
    audio.addEventListener('error', handleFailure);
    document.addEventListener('visibilitychange', handleVisibility);
    audio.src = voice.src;
    onVoiceChange?.(true);
    frame = requestAnimationFrame(follow);
    if (!document.hidden) void play();
    return () => {
      stop();
      setProgress(null);
    };
  }, [voice, onVoiceChange]);

  const showAll = useCallback(() => {
    if (voice) setProgress((now) => (now?.count === null ? now : { voice, count: Infinity }));
  }, [voice]);

  let spoken: number | null = null;
  if (voice) spoken = progress?.voice === voice ? progress.count : 0;
  return { spoken, showAll };
}
