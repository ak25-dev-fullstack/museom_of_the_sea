// @vitest-environment jsdom
// The client has no shared test setup, so this file sets up its own DOM.
import '@testing-library/jest-dom/vitest';
import { act, cleanup, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { CaptionCue } from '../audio/captions';
import { VoiceCaption } from './VoiceCaption';

const cues: CaptionCue[] = [
  { text: 'So.', start: 0.5, end: 1 },
  { text: 'Come in.', start: 2, end: 4, newLine: true },
];

/** A stand-in for a playing audio element whose clock the test moves by hand. */
class FakeAudio extends EventTarget {
  currentTime = 0;
  paused = true;
}

function setup() {
  const audio = new FakeAudio();
  render(<VoiceCaption audio={audio as unknown as HTMLAudioElement} cues={cues} />);
  /** Moves the clock and tells the caption, as the browser does while playing. */
  const at = (seconds: number) =>
    act(() => {
      audio.currentTime = seconds;
      audio.dispatchEvent(new Event('timeupdate'));
    });
  return { audio, at };
}

/** The words currently visible, in order. */
const spoken = () =>
  Array.from(document.querySelectorAll('.voice-caption__word:not(.is-unspoken)')).map((el) =>
    el.textContent?.trim(),
  );

describe('VoiceCaption', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => {
    cleanup();
    vi.useRealTimers();
  });

  it('shows nothing before the first word is spoken', () => {
    const { at } = setup();
    at(0.2);
    expect(document.querySelector('.voice-caption')).toBeNull();
    at(0.5);
    expect(spoken()).toEqual(['So.']);
  });

  it('reveals words as they are spoken, and moves on to the next line', () => {
    const { at } = setup();
    at(2);
    expect(spoken()).toEqual(['Come']);
    at(3.5);
    expect(spoken()).toEqual(['Come', 'in.']);
  });

  it('gives screen readers the whole line at once', () => {
    const { at } = setup();
    at(2);
    expect(screen.getByText('Come in.')).toBeInTheDocument();
  });

  it('clears the caption shortly after the recording ends', () => {
    const { audio, at } = setup();
    at(3.9);
    act(() => audio.dispatchEvent(new Event('ended')));
    expect(spoken()).toEqual(['Come', 'in.']);

    act(() => vi.advanceTimersByTime(1500));
    expect(document.querySelector('.voice-caption')).toBeNull();
  });
});
