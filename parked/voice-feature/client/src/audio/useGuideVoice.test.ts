import { renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { TurnResponse } from '@museum/shared';
import { makeView } from '../test/fixtures';
import { useGuideVoice } from './useGuideVoice';

/** A stand-in for `HTMLAudioElement`, which jsdom cannot play. */
const play = vi.fn(() => Promise.resolve());
const pause = vi.fn();
const AudioMock = vi.fn(function (this: { play: typeof play; pause: typeof pause }) {
  this.play = play;
  this.pause = pause;
});

function viewOf(kind: TurnResponse['reply']['kind'], turn: number): TurnResponse {
  const base = makeView();
  return { ...base, turn, reply: { ...base.reply, kind } };
}

describe('useGuideVoice', () => {
  beforeEach(() => vi.stubGlobal('Audio', AudioMock));
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.clearAllMocks();
  });

  it('plays the intro recording when sound is on', () => {
    renderHook(() => useGuideVoice(viewOf('intro', 0), true));
    expect(AudioMock).toHaveBeenCalledWith('/audio/poseidon/cs.intro.mp3');
    expect(play).toHaveBeenCalledTimes(1);
  });

  it('stays silent when the visitor turned the sound off', () => {
    renderHook(() => useGuideVoice(viewOf('intro', 0), false));
    expect(AudioMock).not.toHaveBeenCalled();
  });

  it('stays silent for replies without a recording', () => {
    renderHook(() => useGuideVoice(viewOf('answer', 1), true));
    expect(AudioMock).not.toHaveBeenCalled();
  });

  it('does not restart on a re-render, and stops when the next turn arrives', () => {
    const { rerender } = renderHook(({ view }) => useGuideVoice(view, true), {
      initialProps: { view: viewOf('intro', 0) },
    });
    rerender({ view: viewOf('intro', 0) });
    expect(play).toHaveBeenCalledTimes(1);

    rerender({ view: viewOf('answer', 1) });
    expect(pause).toHaveBeenCalledTimes(1);
    expect(play).toHaveBeenCalledTimes(1);
  });
});
