/**
 * @module audio/useGuideVoice
 *
 * Plays the guide's recorded voice for a reply, when one exists (see
 * `GUIDE_VOICE` in `content/guide`). A line plays once when its turn arrives,
 * a new turn (or leaving the page) cuts it off, and nothing plays when the
 * visitor chose to go without sound in the intro.
 */
import { useEffect } from 'react';
import type { TurnResponse } from '@museum/shared';
import { GUIDE_VOICE } from '../content/guide';

/**
 * Speaks the current reply in the guide's voice, if it has a recording.
 *
 * @param view - The latest view from the API, or `null` before the first one.
 * @param enabled - Whether the visitor left the sound on.
 */
export function useGuideVoice(view: TurnResponse | null, enabled: boolean): void {
  const src = view ? GUIDE_VOICE[view.reply.kind] : undefined;
  // Re-renders within a turn keep the same key, so the line is not restarted.
  const turnKey = view ? `${view.sessionId}:${view.turn}` : null;

  useEffect(() => {
    if (!enabled || !src || !turnKey) return;
    const audio = new Audio(src);
    // Browsers may block playback without a user gesture; the text is still shown.
    audio.play().catch(() => undefined);
    return () => audio.pause();
  }, [enabled, src, turnKey]);
}
