// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest';
import type { ReplyVoice } from '@museum/shared';
import { act, cleanup, fireEvent, render } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { getReplyPlayer } from '../audio/replyPlayer';
import SpokenText from './SpokenText';

const TEXT = 'Speak, mortal.\nThe ocean listens.';
const LONG_TEXT = Array.from({ length: 200 }, (_, i) => `word${i}`).join(' ');

describe('SpokenText', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    cleanup();
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  const pass = (ms: number) => act(() => vi.advanceTimersByTime(ms));
  const visible = (container: HTMLElement) =>
    container.querySelector('[aria-hidden="true"]')?.textContent;

  it('shows the words one after another, then the exact text', () => {
    const { container } = render(<SpokenText text={TEXT} />);
    expect(visible(container)?.trim()).toBe('Speak,');
    pass(120);
    expect(visible(container)).toBe('Speak, mortal.\n');
    pass(1000);
    expect(visible(container)).toBe(TEXT);
  });

  it('finishes a long reply in about 6 seconds', () => {
    const { container } = render(<SpokenText text={LONG_TEXT} />);
    pass(3000);
    expect(visible(container)).not.toBe(LONG_TEXT);
    pass(3040);
    expect(visible(container)).toBe(LONG_TEXT);
  });

  it('shows the rest on a click', () => {
    const { container } = render(<SpokenText text={LONG_TEXT} />);
    fireEvent.click(container.querySelector('p') as HTMLElement);
    expect(visible(container)).toBe(LONG_TEXT);
  });

  it('says when the whole reply is showing', () => {
    const onDone = vi.fn();
    render(<SpokenText text={LONG_TEXT} onDone={onDone} />);
    pass(3000);
    expect(onDone).not.toHaveBeenCalled();
    pass(3040);
    expect(onDone).toHaveBeenCalledOnce();
  });

  it('shows everything at once with reduced motion', () => {
    vi.stubGlobal('matchMedia', () => ({ matches: true }));
    const { container } = render(<SpokenText text={LONG_TEXT} />);
    expect(visible(container)).toBe(LONG_TEXT);
  });

  it('gives screen readers the whole reply once, from the start', () => {
    const { container } = render(<SpokenText text={TEXT} />);
    const full = container.querySelector('.visually-hidden');
    expect(full?.textContent).toBe(TEXT);
    pass(2000);
    expect(container.querySelector('.visually-hidden')).toBe(full);
    expect(full?.textContent).toBe(TEXT);
  });

  describe('with a recording', () => {
    const voice: ReplyVoice = {
      src: '/voice.mp3',
      cues: [
        { text: 'Speak, mortal.', start: 0, end: 2 },
        { text: 'The ocean listens.', start: 10, end: 12 },
      ],
    };
    const VOICED = 'Speak, mortal. The ocean listens.';
    const audio = getReplyPlayer();
    const play = vi.fn();
    const pause = vi.fn();

    beforeEach(() => {
      play.mockReset().mockResolvedValue(undefined);
      pause.mockReset();
      // jsdom cannot play audio.
      Object.assign(audio, { play, pause, currentTime: 0 });
    });

    it('shows the words as he says them, not at the usual pace', () => {
      const { container } = render(<SpokenText text={VOICED} voice={voice} />);
      expect(play).toHaveBeenCalledOnce();
      audio.currentTime = 9;
      pass(5000);
      expect(visible(container)?.trim()).toBe('Speak, mortal.');
      audio.currentTime = 12;
      pass(50);
      expect(visible(container)).toBe(VOICED);
    });

    it('stops him and shows the whole reply when the voice is turned off', () => {
      const { container, rerender } = render(<SpokenText text={VOICED} voice={voice} />);
      pass(200);
      rerender(<SpokenText text={VOICED} voice={null} />);
      expect(pause).toHaveBeenCalled();
      expect(visible(container)).toBe(VOICED);
    });

    it('starts again from the first word when the voice is turned back on', () => {
      const { container, rerender } = render(<SpokenText text={VOICED} voice={voice} />);
      fireEvent.click(container.querySelector('p') as HTMLElement);
      expect(visible(container)).toBe(VOICED);
      rerender(<SpokenText text={VOICED} voice={null} />);
      rerender(<SpokenText text={VOICED} voice={voice} />);
      expect(play).toHaveBeenCalledTimes(2);
      expect(visible(container)?.trim()).toBe('Speak,');
    });

    it('falls back to the usual pace when the recording cannot be played', async () => {
      play.mockRejectedValue(new Error('blocked'));
      const { container } = render(<SpokenText text={VOICED} voice={voice} />);
      await act(async () => undefined);
      pass(2000);
      expect(visible(container)).toBe(VOICED);
    });

    it('falls back to the usual pace when the recording breaks off', () => {
      const { container } = render(<SpokenText text={VOICED} voice={voice} />);
      pass(2000);
      expect(visible(container)).not.toBe(VOICED);
      act(() => void audio.dispatchEvent(new Event('error')));
      expect(visible(container)).toBe(VOICED);
    });

    it('waits while the page is in the background', () => {
      const hidden = vi.spyOn(document, 'hidden', 'get').mockReturnValue(true);
      render(<SpokenText text={VOICED} voice={voice} />);
      expect(play).not.toHaveBeenCalled();
      hidden.mockReturnValue(false);
      act(() => void document.dispatchEvent(new Event('visibilitychange')));
      expect(play).toHaveBeenCalledOnce();
      hidden.mockRestore();
    });

    it('lets the visitor ask again before he has finished', () => {
      const onDone = vi.fn();
      render(<SpokenText text={VOICED} voice={voice} onDone={onDone} />);
      pass(1000);
      expect(onDone).toHaveBeenCalledOnce();
    });
  });

  it('does not start again when the feed is drawn again', () => {
    const { container, rerender } = render(<SpokenText text={TEXT} />);
    pass(1000);
    rerender(<SpokenText text={TEXT} onGrow={() => undefined} />);
    expect(visible(container)).toBe(TEXT);
  });
});
