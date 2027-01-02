// @vitest-environment jsdom
// The client has no shared test setup, so this file sets up its own DOM.
import '@testing-library/jest-dom/vitest';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { StormAudio } from '../audio/stormAudio';
import { INTRO_COPY } from '../content/intro';
import { IntroPage } from './IntroPage';

// Video and canvas, which jsdom does not have.
vi.mock('../components/StormScene', () => ({ StormScene: () => null }));

const click = (name: string) => fireEvent.click(screen.getByRole('button', { name }));

describe('IntroPage', () => {
  let storm: StormAudio;
  let play: ReturnType<typeof vi.spyOn>;
  let pause: ReturnType<typeof vi.spyOn>;
  const onBegin = vi.fn();

  beforeEach(() => {
    vi.useFakeTimers();
    onBegin.mockClear();
    storm = new StormAudio();
    vi.spyOn(storm, 'start').mockImplementation(() => undefined);
    play = vi.spyOn(HTMLMediaElement.prototype, 'play').mockResolvedValue(undefined);
    pause = vi.spyOn(HTMLMediaElement.prototype, 'pause').mockImplementation(() => undefined);
  });

  afterEach(() => {
    cleanup();
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it('opens the conversation from the first screen without any sound', () => {
    render(<IntroPage storm={storm} onBegin={onBegin} />);
    click(INTRO_COPY.skipSilently);

    expect(onBegin).toHaveBeenCalledExactlyOnceWith(false);
    expect(storm.start).not.toHaveBeenCalled();
    expect(play).not.toHaveBeenCalled();
  });

  it('opens the conversation with Skip intro, before Poseidon speaks', () => {
    const { unmount } = render(<IntroPage storm={storm} onBegin={onBegin} />);
    click(INTRO_COPY.begin);
    click(INTRO_COPY.skip);
    expect(onBegin).toHaveBeenCalledExactlyOnceWith(true);

    // The app now shows the conversation in place of the intro.
    unmount();
    act(() => vi.advanceTimersByTime(20_000));
    expect(play).not.toHaveBeenCalled();
  });

  it('stops his welcome when it is skipped halfway', () => {
    const { unmount } = render(<IntroPage storm={storm} onBegin={onBegin} />);
    click(INTRO_COPY.begin);
    act(() => vi.advanceTimersByTime(3000));
    expect(play).toHaveBeenCalledOnce();

    click(INTRO_COPY.skip);
    unmount();
    expect(pause).toHaveBeenCalled();
  });

  it('keeps the sound off after Skip intro when the visitor turned it off', () => {
    render(<IntroPage storm={storm} onBegin={onBegin} />);
    click(INTRO_COPY.begin);
    click('Sound on');
    click(INTRO_COPY.skip);
    expect(onBegin).toHaveBeenCalledExactlyOnceWith(false);
  });
});
