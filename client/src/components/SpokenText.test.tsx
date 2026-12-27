// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest';
import { act, cleanup, fireEvent, render } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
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

  it('does not start again when the feed is drawn again', () => {
    const { container, rerender } = render(<SpokenText text={TEXT} />);
    pass(1000);
    rerender(<SpokenText text={TEXT} onGrow={() => undefined} />);
    expect(visible(container)).toBe(TEXT);
  });
});
