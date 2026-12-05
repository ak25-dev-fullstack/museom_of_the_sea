import { act, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { IntroPage } from './IntroPage';

function renderIntro({ canContinue = true } = {}) {
  const onBegin = vi.fn();
  const onContinue = vi.fn();
  render(<IntroPage onBegin={onBegin} onContinue={canContinue ? onContinue : undefined} />);
  return { onBegin, onContinue };
}

describe('IntroPage', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('shows nothing but the gate until the visitor enters', () => {
    renderIntro();

    expect(screen.getByRole('button', { name: 'Enter the storm' })).toBeInTheDocument();
    expect(screen.queryByRole('heading')).not.toBeInTheDocument();
  });

  it('reveals the title, then the tagline, then the buttons', () => {
    renderIntro();
    fireEvent.click(screen.getByRole('button', { name: 'Enter the storm' }));

    act(() => vi.advanceTimersByTime(2600));
    expect(screen.getByRole('heading', { name: 'Museum of the Sea' })).toBeInTheDocument();
    expect(screen.queryByText(/Speak with/)).not.toBeInTheDocument();

    act(() => vi.advanceTimersByTime(2000));
    expect(screen.getByText(/Speak with/)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Begin your visit' })).not.toBeInTheDocument();

    act(() => vi.advanceTimersByTime(2200));
    expect(screen.getByRole('button', { name: 'Begin your visit' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Continue your visit' })).toBeInTheDocument();
  });

  it('skips straight to the buttons, and the timers do not undo the skip', () => {
    renderIntro();
    fireEvent.click(screen.getByRole('button', { name: 'Enter the storm' }));

    fireEvent.click(screen.getByRole('button', { name: 'Skip intro' }));
    act(() => vi.advanceTimersByTime(3000));

    expect(screen.getByRole('button', { name: 'Begin your visit' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Skip intro' })).not.toBeInTheDocument();
  });

  it('calls the right handler for each button, passing whether the sound is on', () => {
    const { onBegin, onContinue } = renderIntro();
    fireEvent.click(screen.getByRole('button', { name: 'Enter the storm' }));
    fireEvent.click(screen.getByRole('button', { name: 'Skip intro' }));

    fireEvent.click(screen.getByRole('button', { name: 'Begin your visit' }));
    fireEvent.click(screen.getByRole('button', { name: 'Continue your visit' }));

    expect(onBegin).toHaveBeenCalledExactlyOnceWith(true);
    expect(onContinue).toHaveBeenCalledExactlyOnceWith(true);
  });

  it('only offers to continue when there is a saved visit', () => {
    renderIntro({ canContinue: false });
    fireEvent.click(screen.getByRole('button', { name: 'Enter the storm' }));
    fireEvent.click(screen.getByRole('button', { name: 'Skip intro' }));

    expect(screen.getByRole('button', { name: 'Begin your visit' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Continue your visit' })).not.toBeInTheDocument();
  });

  it('toggles the sound button', () => {
    renderIntro();
    fireEvent.click(screen.getByRole('button', { name: 'Enter the storm' }));

    const sound = screen.getByRole('button', { name: 'Sound on' });
    fireEvent.click(sound);

    expect(sound).toHaveTextContent('Sound off');
    expect(sound).toHaveAttribute('aria-pressed', 'false');
  });
  describe('spoken welcome', () => {
    afterEach(() => vi.restoreAllMocks());

    /** The audio elements a media spy was called on (the storm video is media too). */
    const voices = (spy: { mock: { contexts: unknown[] } }) =>
      spy.mock.contexts.filter((el): el is HTMLAudioElement => el instanceof HTMLAudioElement);

    it('starts speaking when the title appears, not before', () => {
      const play = vi.spyOn(HTMLMediaElement.prototype, 'play');
      renderIntro();
      fireEvent.click(screen.getByRole('button', { name: 'Enter the storm' }));

      act(() => vi.advanceTimersByTime(2500));
      expect(voices(play)).toHaveLength(0);

      act(() => vi.advanceTimersByTime(100));
      expect(voices(play)).toHaveLength(1);
      expect(voices(play)[0]?.src).toContain('/audio/poseidon/intro.welcome.m4a');
    });

    it('is muted with the sound button', () => {
      const play = vi.spyOn(HTMLMediaElement.prototype, 'play');
      renderIntro();
      fireEvent.click(screen.getByRole('button', { name: 'Enter the storm' }));
      act(() => vi.advanceTimersByTime(2600));
      const [voice] = voices(play);
      if (!voice) throw new Error('the welcome did not play');

      fireEvent.click(screen.getByRole('button', { name: 'Sound on' }));
      expect(voice.muted).toBe(true);
      fireEvent.click(screen.getByRole('button', { name: 'Sound off' }));
      expect(voice.muted).toBe(false);
    });

    it('stops when the visitor leaves the intro', () => {
      const pause = vi.spyOn(HTMLMediaElement.prototype, 'pause');
      const { unmount } = render(<IntroPage onBegin={vi.fn()} />);
      fireEvent.click(screen.getByRole('button', { name: 'Enter the storm' }));

      unmount();
      expect(voices(pause)).toHaveLength(1);
    });
  });
});
